// Bounded, target-by-target turn search. Only snapshots and probabilities: no UI, RNG or live mutations.
(() => {
  const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  const active = (unit, id) => window.hasActiveState(unit, id);
  function clone(unit) {
    const Equipment = Object.fromEntries(Object.entries(unit.Equipment ?? {}).map(
      ([slot, item]) => [slot, item ? { ...item } : null]));
    return { ...unit, Equipment, armorSources: window.equippedArmorSources(Equipment), position: { ...unit.position }, attributes: { ...unit.attributes },
      states: (unit.states ?? []).map(s => ({ ...s })),
      ...Object.fromEntries(['appliedEffects', 'elementalShields', 'esBonuses', 'evaBonuses'].map(key =>
        [key, (unit[key] ?? []).map(value => ({ ...value }))])),
      availableSpells: (unit.availableSpells ?? []).map(s => ({ ...s })), baseES: unit.baseES ?? 0 };
  }
  const copy = world => ({ ...world, actor: clone(world.actor), target: clone(world.target) });
  const usable = (actor, spell) => spell && window.Mind?.canCast(actor, spell) !== false && !window.isWeaponActionBlocked(spell, actor) && !window.isJumpBlocked(spell, actor) && spell.apCost > 0 && actor.ap >= window.coldActionCost(actor, spell.apCost, spell) && !(spell.cooldown > 0)
    && (spell.usesThisTurn ?? 0) < (spell.maxUsesPerTurn ?? Infinity)
    && (spell.usesTotal ?? 0) < (spell.maxUsesPerBattle ?? Infinity);
  const occupants = world => [world.actor, world.target, ...world.others].filter(unit => unit.hp > 0);
  const free = (point, world) => point.x >= 0 && point.x < world.map.SIZE && point.y >= 0 && point.y < world.map.HEIGHT
    && Number.isFinite(world.map.entryCost(point, world.actor)) && !world.map.obstacles.has(world.map.keyOf(point))
    && !occupants(world).some(unit => unit !== world.actor && distance(unit.position, point) === 0);
  const los = (from, to, world) => window.checkLOS(from, to, world.actor.id, occupants(world));
  const land = (point, world) => !world.map.isWater(world.map.terrain.get(world.map.keyOf(point)));
  const landing = (point, world) => land(point, world) && free(point, world);
  const traversable = (point, world) => free(point, world) || (world.map.isFlying(world.actor)
    && point.x >= 0 && point.x < world.map.SIZE && point.y >= 0 && point.y < world.map.HEIGHT
    && Number.isFinite(world.map.entryCost(point, world.actor)));
  const runeAt = (point, world, actor = world.actor) =>
    window.BlazingRunes?.preview(point, actor, exit => landing(exit, world));
  function canAttack(world, spell) {
    const range = window.effectiveSpellRange(spell, world.actor);
    const d = window.spellDistance(spell, world.actor.position, world.target.position);
    const charge = spell.isCharge ? window.getChargeRoute(world.actor, world.target.position, occupants(world)) : null;
    if (spell.isCharge && (!charge || charge.blocked || charge.path.some(p => runeAt(p, world)))) return false;
    if (spell.id === 'backstab' && !window.isExposedAttack(spell, world.actor, world.target)) return false;
    return world.actor.hp > 0 && world.target.hp > 0 && usable(world.actor, spell)
      && spell.target !== 'none' && spell.target !== 'ally' && window.getSpellDamage(spell, world.actor) > 0
      && !(spell.fearWPThreshold !== undefined && (active(world.target, 'fear') || window.isDamageImmune(world.target, 'mind')))
      && d >= (spell.minRange ?? 1) && d <= range && landing(world.actor.position, world)
      && !window.Fog?.obscures(world.actor.position, world.target.position)
      && (spell.noLOS || los(world.actor.position, world.target.position, world));
  }
  function spend(actor, spell) {
    actor.ap -= window.coldActionCost(actor, spell.apCost, spell);
    spell.usesThisTurn = (spell.usesThisTurn ?? 0) + 1;
    spell.usesTotal = (spell.usesTotal ?? 0) + 1; spell.cooldown = spell.maxCooldown ?? 0;
    const magical = spell.abilityType === 'spell';
    const count = magical ? 'spellCastCount' : 'hitCount', limit = magical ? 'maxSpellCasts' : 'maxHitCount';
    actor[count] = Math.min(actor[limit] ?? Infinity, (actor[count] ?? 0) + 1);
    const id = magical ? 'exhaustion' : 'weakness';
    if (actor[count] >= actor[limit] && !window.blocksState(actor, id, actor.id) && !active(actor, id) && !active(actor, 'adrenaline') && !active(actor, 'second-wind')
      && (magical || !active(actor, 'vigor'))) {
      actor.states.push({ id, duration: 0, permanent: true, accuracyBonus: magical ? 0 : -30, sfcBonus: magical ? 30 : 0 });
    }
  }
  // Dijkstra over walking + at most one displacement ability. Retain separate AP/MP alternatives.
  function mobility(world) {
    const actor = world.actor;
    const jumps = actor.availableSpells.filter(s => s.isTeleport && s.target === 'none' && usable(actor, s));
    const first = { point: actor.position, cost: 0, water: 0, jump: null, commands: [] };
    const nodes = new Map(), open = [first], results = [];
    const key = n => `${n.point.x},${n.point.y}:${n.jump?.id ?? ''}:${n.water}`
      + (n.snapshot ? `:${n.snapshot.hp}:${window.getCurrentES(n.snapshot)}` : '');
    nodes.set(key(first), first);
    function add(n) {
      const poisoned = window.Surfaces?.previewPoison(n.snapshot ?? actor, n.point);
      if (poisoned?.hp <= 0) return;
      if (poisoned) n.snapshot = poisoned;
      const after = runeAt(n.point, world, n.snapshot ?? actor);
      if (after) {
        if (after.hp <= 0) return;
        n.snapshot = after.position === n.point ? after : window.Surfaces?.previewPoison(after, after.position) ?? after;
        n.point = after.position;
        if (n.snapshot.hp <= 0) return;
        n.water = 0;
      }
      if (n.cost >= (nodes.get(key(n))?.cost ?? Infinity)) return;
      nodes.set(key(n), n); open.push(n);
    }
    while (open.length) {
      open.sort((a, b) => a.cost - b.cost);
      const node = open.shift();
      if (nodes.get(key(node)) !== node) continue;
      if (landing(node.point, world)) results.push(node);
      if (window.isRooted(actor) || window.Webs?.has(node.point, actor)) continue;
      for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        const point = { x: node.point.x + dx, y: node.point.y + dy };
        if (!traversable(point, world)) continue;
        const step = world.map.stepCost(node.point, point, actor, occupants(world), node.facing), water = !landing(point, world);
        if (node.cost + step > actor.mp) continue;
        let slide = window.Surfaces?.slide(actor, node.point, point, p => landing(p, world));
        if (slide && runeAt(point, world, node.snapshot ?? actor)) slide = null;
        const steps = slide ? [point, slide] : [point];
        const commands = node.commands.slice(), last = commands.at(-1);
        if (last?.kind === 'move') commands[commands.length - 1] = { kind: 'move', path: [...last.path, ...steps] };
        else commands.push({ kind: 'move', path: steps });
        add({ ...node, point: slide || point, facing: window.directionTo(node.point, point), cost: node.cost + step, water: water ? node.water + step : 0, commands });
      }
      if (node.jump || !landing(node.point, world)) continue;
      for (const jump of jumps) {
        const range = window.effectiveSpellRange(jump, actor, node.point);
        for (let y = Math.max(0, node.point.y - range); y <= Math.min(world.map.HEIGHT - 1, node.point.y + range); y++) {
          for (let x = Math.max(0, node.point.x - range); x <= Math.min(world.map.SIZE - 1, node.point.x + range); x++) {
            const point = { x, y }, d = distance(point, node.point);
            if (d < (jump.minRange ?? 1) || d > range || !free(point, world) || !land(point, world)
              || (!jump.noLOS && !los(node.point, point, world))) continue;
            add({ point, facing: window.directionTo(node.point, point), cost: node.cost, water: 0, jump, snapshot: node.snapshot,
              commands: [...node.commands, { kind: 'jump', spellId: jump.id, point }] });
          }
        }
      }
    }
    return results;
  }
  function relocate(world, commands) {
    const next = copy(world);
    function arrive(point) {
      next.actor.facing = window.directionTo(next.actor.position, point, next.actor.facing);
      next.actor = window.Surfaces?.previewPoison(next.actor, point) ?? next.actor;
      const after = runeAt(point, next);
      if (after) next.actor = after.position === point ? after : window.Surfaces?.previewPoison(after, after.position) ?? after;
      else next.actor.position = { x: point.x, y: point.y };
      return next.actor.hp > 0;
    }
    for (const command of commands) {
      if (command.kind === 'move') {
        for (const point of command.path) {
          const cost = next.map.stepCost(next.actor.position, point, next.actor, occupants(next));
          if (distance(next.actor.position, point) !== 1 || !traversable(point, next) || next.actor.mp < cost) return null;
          next.actor.mp -= cost;
          if (!arrive(point)) return null;
        }
      } else {
        const spell = next.actor.availableSpells.find(s => s.id === command.spellId);
        const d = distance(next.actor.position, command.point);
        if (!usable(next.actor, spell) || !free(command.point, next) || !land(command.point, next)
          || d < (spell.minRange ?? 1) || d > window.effectiveSpellRange(spell, next.actor)
          || (!spell.noLOS && !los(next.actor.position, command.point, next))) return null;
        spend(next.actor, spell);
        if (!arrive(command.point)) return null;
      }
    }
    return landing(next.actor.position, next) ? next : null;
  }
  function hurt(spell, target, attacker = null, blocked = false, firstLayer) {
    const damage = window.damageBreakdown(spell, target, attacker, false, blocked);
    window.consumeES(target, damage.absorbed);
    const hpBefore = target.hp;
    target.hp = Math.max(0, hpBefore - damage.hpDamage);
    if (spell.lifeSteal && attacker) attacker.hp += window.lifeStealAmount(spell, attacker, target, hpBefore - target.hp);
    if (damage.wpDamage) target.wp = Math.max(0, target.wp - damage.wpDamage);
    window.wearArmor(target, damage.wear, firstLayer);
    return damage.absorbed + damage.hpDamage;
  }
  function attack(world, spellId) {
    const spell = world.actor.availableSpells.find(s => s.id === spellId);
    if (!canAttack(world, spell)) return [world];
    const charge = spell.isCharge ? window.getChargeRoute(world.actor, world.target.position, occupants(world)) : null;
    if (charge?.path.length) world.actor.position = { ...charge.path.at(-1) };
    spend(world.actor, spell);
    const success = spell.abilityType === 'spell' ? 1 - Math.max(0, Math.min(100,
      window.getEffectiveStat(world.actor, 'sfc'))) / 100 : 1;
    const outcomes = [];
    // SFC failure never reaches the target and does not spend its guaranteed dodge.
    if (success < 1) outcomes.push({ ...copy(world), probability: world.probability * (1 - success) });
    if (success <= 0) return outcomes;
    const attempt = copy(world);
    attempt.probability *= success;
    const bashDamage = spell.isShieldBash ? window.getSpellDamage(spell, attempt.actor) : undefined;
    if (spell.isShieldBash) window.wearArmor(attempt.actor, [attempt.actor.Equipment.leftHand]);
    const discharge = window.consumeStaticCharge(spell, attempt.target, attempt.actor);
    if (discharge) hurt(discharge, attempt.actor, attempt.target);
    if (window.consumeGuaranteedEvasion(spell, attempt.actor, attempt.target)) {
      outcomes.push(attempt);
      return outcomes;
    }
    world = attempt;
    const probability = spell.isShot || spell.abilityType === 'weapon-strike'
      ? window.getHitChance(spell, world.actor, world.target, occupants(world)) / 100 : 1;
    if (probability < 1) outcomes.push({ ...copy(world), probability: world.probability * (1 - probability) });
    if (probability > 0) {
      const blockChance = window.getBlockChance(spell, world.actor, world.target) / 100;
      for (const blocked of [false, true]) {
        const blockProbability = blocked ? blockChance : 1 - blockChance;
        if (blockProbability <= 0) continue;
        const hit = copy(world), actor = hit.actor, target = hit.target;
        if (blocked) window.consumeGuaranteedBlock(spell, actor, target);
        if (spell.isTonguePull) target.position = window.getTonguePullDestination(actor, target, occupants(hit));
        const debuffed = active(actor, spell.abilityType === 'spell' ? 'exhaustion' : 'weakness');
        const damageMultiplier = !spell.fixedDamage && debuffed ? 0.8 : 1, movementCells = charge?.path.length ?? 0;
        const amount = bashDamage ?? Math.floor(window.getSpellDamage(spell, actor, movementCells) * damageMultiplier);
        const firstLayer = window.armorBreakTarget(spell, target);
        const damage = hurt({ ...spell, damage: amount, damageMultiplier, movementCells }, target, actor, blocked, firstLayer);
        if (target.hp > 0 && spell.abilityType === 'weapon-strike' && !spell.isShot
            && active(target, 'corrosive-gel') && !window.isFrozen(target) && actor.maxAP > 1) {
          actor.maxAP--;
          actor.ap--;
        }
        if (spell.fearWPThreshold !== undefined && !window.blocksState(target, 'fear', actor.id) && window.Mind.susceptible(actor, target, spell.fearWPThreshold)) {
          target.states.push({ id: 'fear', duration: window.getSpellDuration(spell, actor) });
        }
        if (spell.id === 'crushing-strike' && !window.isFrozen(target)) {
          target.appliedEffects = target.appliedEffects.filter(effect => effect.id !== spell.id);
          target.appliedEffects.push({id: spell.id, armorPenalty: spell.armorPenalty, duration: spell.durationBase});
        }
        if (spell.isShieldBash && target.hp > 0) target.position = window.getShieldBashDestination(actor, target, occupants(hit));
        if (damage > 0 && spell.abilityType === 'weapon-strike' && !spell.isShot && active(target, 'sharp-shell')) {
          hurt({ damage: 3, damageType: 'physical' }, actor);
        }
        if (spell.stateId === 'weak-poison' && target.hp > 0 && !window.blocksState(target, 'weak-poison', actor.id) && !active(target, 'weak-poison')) {
          target.states.push({ id: 'weak-poison', duration: window.getSpellDuration(spell, actor) });
        }
        hit.probability *= probability * blockProbability;
        if (firstLayer && target.hp > 0 && !window.isArmorBroken(firstLayer)) {
          // Следующий удар оцениваем отдельно для целой и сломанной брони.
          const intact = copy(hit);
          hit.probability *= spell.armorBreakChance / 100;
          intact.probability -= hit.probability;
          outcomes.push(intact);
          window.breakArmor(target, firstLayer);
        }
        outcomes.push(hit);
      }
    }
    return outcomes;
  }
  function value(node, initial) {
    return node.outcomes.reduce((sum, w) => {
      const dealt = Math.min(initial.target.hp, initial.target.hp - w.target.hp);
      const newPoison = !active(initial.target, 'weak-poison') && active(w.target, 'weak-poison') && w.target.hp > 0;
      // Only half of one future poison tick: healing/expiry can prevent it. Never credit duplicate poison.
      const poison = newPoison ? Math.min(w.target.hp,
        window.spellDamage({ damage: 2, damageType: 'poison' }, w.target)) * 0.5 : 0;
      return sum + w.probability * (300 * Number(w.target.hp <= 0)
        + 100 * (dealt + poison) / (initial.target.maxHP || initial.target.hp)
        - 300 * Number(w.actor.hp <= 0)
        - 100 * (initial.actor.hp - w.actor.hp) / (initial.actor.maxHP || initial.actor.hp));
    }, 0);
  }
  function compare(a, b) {
    if (a.specterPriority !== undefined) {
      const priority = a.specterPriority - b.specterPriority;
      if (priority) return priority;
      if (a.specterPriority === 0 && a.killProbability !== b.killProbability) return b.killProbability - a.killProbability;
      if (a.specterPriority === 1 && a.fearProbability !== b.fearProbability) return b.fearProbability - a.fearProbability;
      if ((a.specterPriority === 1 || a.specterPriority === 2) && a.targetWP !== b.targetWP) return a.targetWP - b.targetWP;
      if (a.specterPriority === 3 && a.targetHP !== b.targetHP) return a.targetHP - b.targetHP;
    }
    return (a.shadowPriority ?? 0) - (b.shadowPriority ?? 0)
      || b.score - a.score || b.defensesSpent - a.defensesSpent || b.resources - a.resources || a.order - b.order;
  }
  window.planAIAction = function(actor) {
    const map = window.gameState;
    // Hidden opponents do not participate in targets, LOS, collision or pull simulation.
    const visible = map.entities.filter(unit => unit.hp > 0 && !map.isHiddenFrom(unit, actor));
    const targets = visible.filter(unit => map.isAlly(unit) !== map.isAlly(actor)).sort((a, b) => a.id.localeCompare(b.id));
    const isShadow = actor.type === 'shadow';
    const shadeKeys = new Set();
    if (isShadow) for (let y = 0; y < map.HEIGHT; y++) for (let x = 0; x < map.SIZE; x++) {
      if (!map.isFullyLit({ x, y })) shadeKeys.add(map.keyOf({ x, y }));
    }
    let best = null, order = 0;
    for (const target of targets) {
      const initial = { actor: clone(actor), target: clone(target), map,
        others: visible.filter(unit => unit !== actor && unit !== target), probability: 1 };
      const shadeCache = new Map();
      const canRetreatToShade = world => {
        if (shadeKeys.has(map.keyOf(world.actor.position))) return true;
        if (!shadeKeys.size) return false;
        const key = `${map.keyOf(world.actor.position)}:${world.actor.mp}:${world.target.hp > 0}`;
        if (!shadeCache.has(key)) shadeCache.set(key,
          mobility(world).some(node => shadeKeys.has(map.keyOf(node.point))));
        return shadeCache.get(key);
      };
      let beam = [{ outcomes: [initial], first: null }];
      const minCost = Math.min(...actor.availableSpells.filter(s => s.target !== 'none'
        && window.getSpellDamage(s, actor) > 0 && s.apCost > 0).map(s => s.apCost));
      const depth = Math.min(6, Math.floor(actor.ap / minCost));
      for (let step = 0; step < depth && beam.length; step++) {
        const candidates = [];
        for (const node of beam) {
          const sample = node.outcomes.filter(w => w.actor.hp > 0 && w.target.hp > 0)
            .sort((a, b) => b.probability - a.probability)[0];
          if (!sample) continue;
          for (const position of mobility(sample)) {
            const moved = relocate(sample, position.commands);
            if (!moved) continue;
            for (const spell of moved.actor.availableSpells) {
              if (!canAttack(moved, spell)) continue;
              const outcomes = node.outcomes.flatMap(w => {
                if (w.actor.hp <= 0 || w.target.hp <= 0) return [w];
                const relocated = relocate(w, position.commands);
                return relocated ? attack(relocated, spell.id) : [w];
              });
              const next = { outcomes, firstAttackId: node.firstAttackId ?? spell.id, first: node.first ?? position.commands[0]
                ?? { kind: 'cast', spellId: spell.id, targetId: target.id }, order: order++ };
              if (actor.type === 'specter') {
                next.killProbability = outcomes.reduce((sum, w) => sum + w.probability * Number(w.target.hp <= 0), 0);
                next.fearProbability = outcomes.reduce((sum, w) => sum + w.probability * Number(active(w.target, 'fear') && !active(initial.target, 'fear')), 0);
                const firstAttack = moved.actor.availableSpells.find(s => s.id === next.firstAttackId);
                next.specterPriority = next.killProbability > 0 ? 0 : next.fearProbability > 0 ? 1
                  : firstAttack.fearWPThreshold !== undefined ? 2 : 3;
                next.targetWP = initial.target.wp; next.targetHP = initial.target.hp;
              }
              if (isShadow) {
                next.attackedInLight = node.attackedInLight || map.isFullyLit(moved.actor.position);
                // Every category contains attacks: shade changes their ranking,
                // never whether an otherwise useful attack is allowed at all.
                next.shadowPriority = outcomes.some(w => w.actor.hp > 0 && !canRetreatToShade(w))
                  ? 2 : next.attackedInLight ? 1 : 0;
              }
              next.score = value(next, initial);
              // A slow attacker may have only one attempt per turn. Removing a
              // guaranteed dodge/block is useful even when this turn deals no HP damage.
              next.defensesSpent = outcomes.reduce((sum, w) => sum + w.probability * (
                (w.target.guaranteedEvasionsUsed ?? 0) - (initial.target.guaranteedEvasionsUsed ?? 0)
                + (w.target.guaranteedBlocksUsed ?? 0) - (initial.target.guaranteedBlocksUsed ?? 0)), 0);
              next.resources = outcomes.reduce((sum, w) => sum + w.probability * (w.actor.ap * 10 + w.actor.mp), 0);
              candidates.push(next);
              // Even a zero-HP-damage attack is a valid fallback (armor wear,
              // absorbed hits or an otherwise fully protected target). Positive
              // plans still win; spending defenses remains the next tie-breaker.
              if (next.score >= 0 && (!best || compare(next, best) < 0)) best = next;
            }
          }
        }
        // Identical states can arise from attack order and walking/jumping permutations.
        candidates.sort(compare);
        const seen = new Set();
        beam = candidates.filter(n => {
          const key = JSON.stringify(n.outcomes.map(w => [w.probability, w.actor.position, w.actor.ap, w.actor.mp,
            w.actor.hp, w.actor.states, w.actor.appliedEffects.map(effect => effect.id), w.target.position, w.target.hp, w.target.wp, w.target.baseES, w.target.esBonuses,
            w.target.states, w.target.armorSources, w.target.appliedEffects.map(effect => effect.id),
            w.actor.Equipment.leftHand?.durability, w.target.guaranteedEvasionsUsed, w.target.guaranteedBlocksUsed,
            w.actor.availableSpells.map(s => [s.usesThisTurn, s.cooldown]) ]).concat([n.attackedInLight]));
          if (seen.has(key)) return false;
          seen.add(key); return true;
        }).slice(0, 8);
      }
    }
    return best?.first ?? null;
  };
})();
