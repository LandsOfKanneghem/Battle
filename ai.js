// Общий боевой ИИ: выбор пары способность/цель, сближение и завершение хода.
(() => {
  const state = () => window.gameState;
  const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  const current = (entity, version) => state().turnVersion === version
    && state().activeEntityId === entity.id && entity.hp > 0 && state().entities.includes(entity);
  const enemies = () => state().entities.filter(target => target.hp > 0 && state().isAlly(target) !== state().isAlly(state().activeEntity())
    && !state().isHiddenFrom(target, state().activeEntity()));
  const failureChance = entity => Math.max(0, Math.min(100, window.getEffectiveStat(entity, 'sfc'))) / 100;

  // One observation per player unit, shared by the whole opposing team.
  // A visible unit needs no coordinates. On loss of sight, snapshot the entry
  // tile once, including when fog was cast directly on a stationary unit.
  const teamSight = new WeakMap();
  const visible = Symbol('visible');
  window.syncAISight = function() {
    const map = state();
    const observers = map.entities.filter(unit => unit.hp > 0 && !map.isAlly(unit));
    for (const target of map.entities) {
      if (target.hp <= 0 || !map.isAlly(target)) continue;
      if (observers.some(unit => !map.isHiddenFrom(target, unit))) {
        teamSight.set(target, visible);
      } else if (teamSight.get(target) === visible) {
        teamSight.set(target, { ...target.position });
      }
    }
  };

  function teamPositions() {
    const points = [];
    for (const target of state().entities) {
      if (target.hp <= 0 || !state().isAlly(target)) continue;
      const observation = teamSight.get(target);
      // Another creature can report a location, but cannot grant sight for attacks.
      if (observation) points.push(observation === visible ? target.position : observation);
    }
    return points;
  }

  window.runAI = function(entity) {
    if (!entity.ai) return;
    state().isSkippingTurn = true; // Управление игрока заблокировано до конца хода ИИ.
    window.updatePanel();
    runCombatAI(entity, state().turnVersion, { start: { ...entity.position } });
  };

  function finishAITurn(entity, version) {
    setTimeout(() => {
      if (!current(entity, version)) return;
      window.endTurn();
    }, 100);
  }

  function usableSpells(entity) {
    return entity.availableSpells.filter(spell => window.Mind?.canCast(entity, spell) !== false && (!spell.requiresWeapon || !!entity.Equipment?.rightHand?.attack) && !window.isWeaponActionBlocked(spell, entity) && !window.isJumpBlocked(spell, entity) && entity.ap >= window.coldActionCost(entity, spell.apCost, spell) && spell.cooldown <= 0
      && (spell.maxUsesPerTurn === undefined || spell.usesThisTurn < spell.maxUsesPerTurn)
      && (spell.maxUsesPerBattle === undefined || (spell.usesTotal ?? 0) < spell.maxUsesPerBattle));
  }

  function canAttackFrom(entity, spell, target, from) {
    if (spell.id === 'backstab' && !window.isExposedAttack(spell, {...entity, position: from}, target)) return false;
    if (spell.target === 'none' || spell.fearWPThreshold !== undefined && window.hasActiveState(target, 'fear')) return false;
    if (spell.isCharge) {
      const route = window.getChargeRoute({ ...entity, position: from }, target.position,
        state().entities.filter(unit => !state().isHiddenFrom(unit, entity)));
      if (!route || route.blocked || route.path.some(p =>
        window.BlazingRunes?.preview(p, entity, exit => state().canStop(exit, entity, true)))) return false;
    }
    const distance = window.spellDistance(spell, from, target.position);
    const range = window.effectiveSpellRange(spell, entity, from);
    return distance >= (spell.minRange ?? 1) && distance <= range
      && !window.Fog?.obscures(from, target.position)
      && (spell.noLOS || window.checkLOS(from, target.position, entity.id));
  }

  function availablePairs(entity) {
    const pairs = [];
    for (const spell of usableSpells(entity)) {
      const sfc = spell.abilityType === 'spell' ? failureChance(entity) : 0;
      for (const target of enemies()) {
        if (!canAttackFrom(entity, spell, target, entity.position)) continue;
        const factDamage = window.spellDamage({ ...spell, damage: window.getSpellDamage(spell, entity) }, target, entity);
        const hitChance = (spell.isShot || spell.abilityType === 'weapon-strike') ? window.getHitChance(spell, entity, target) / 100 : 1;
        pairs.push({ spell, target, factDamage,
          pKill: factDamage >= target.hp ? (1 - sfc) * hitChance : 0 });
      }
    }
    return pairs;
  }

  // Prefer a route without rune damage when both cost the same MP.
  const routeOrder = (a, b) => a.cost - b.cost || a.runes - b.runes;

  // Evaluate the impact square, not just the creature occupying its center.
  function runDwarfMage(mage, version, turn) {
    const map = state();
    const spells = usableSpells(mage);
    const clay = spells.find(s => s.id === 'clay-ball');
    const skin = spells.find(s => s.id === 'stone-skin');
    const slow = spells.find(s => s.id === 'slow');
    const foes = enemies();
    const friends = map.entities.filter(u => u.hp > 0 && map.isAlly(u) === map.isAlly(mage));
    const known = [...foes, ...friends];
    const memories = teamPositions().filter(p => !foes.some(u => manhattan(u.position, p) === 0));
    const points = [...foes.map(u => u.position), ...memories];
    const resume = () => runCombatAI(mage, version, turn);
    const canMove = mage.mp > 0 && !window.isRooted(mage);
    const here = {point: mage.position, cost: 0, runes: 0};
    const nodes = canMove && points.length && (clay || slow)
      ? reachablePositions(mage, turn.blocked, mage.mp) : [here];
    let best;
    function consider(node, spell, target, value) {
      const score = value - node.cost * 0.6 - node.runes * 3;
      if (score > 0 && (!best || score > best.score)) best = {node, spell, target, score};
    }

    if (clay) {
      const radius = Math.floor(clay.aoeSize / 2);
      const centers = new Map();
      for (const point of points) {
        for (let x = point.x - radius; x <= point.x + radius; x++) {
          for (let y = point.y - radius; y <= point.y + radius; y++) {
            if (x < 0 || y < 0 || x >= map.SIZE || y >= map.HEIGHT) continue;
            const key = map.keyOf({x,y});
            if (!map.obstacles.has(key) && map.terrain.get(key) !== 'void') centers.set(key, {x,y});
          }
        }
      }
      const damage = {...clay, damage: window.getSpellDamage(clay, mage)};
      for (const center of centers.values()) {
        const area = window.affectedCells(center, clay, mage, known, map.obstacles, map.terrain,
          map.keyOf, map.SIZE, map.HEIGHT);
        const keys = new Set(area.map(map.keyOf));
        const covers = p => keys.has(map.keyOf(p));
        if (friends.some(u => u !== mage && covers(u.position))) continue;
        let value = 0;
        for (const foe of foes) {
          if (!covers(foe.position)) continue;
          const {hpDamage, absorbed} = window.damageBreakdown(damage, foe, mage);
          if (hpDamage + absorbed > 0) value += 18 + Math.min(foe.hp, hpDamage) + (hpDamage >= foe.hp ? 35 : 0);
        }
        // No access to hidden HP or current positions. Prefer covering more of the cloud.
        const remembered = memories.filter(covers);
        if (remembered.length) value += 12 * remembered.length + area.filter(p => window.Fog?.has(p)).length;
        if (!value) continue;
        for (const node of nodes) {
          const distance = window.spellDistance(clay, node.point, center);
          if (covers(node.point) || distance < clay.minRange
            || distance > window.effectiveSpellRange(clay, mage, node.point)
            || !window.checkLOS(node.point, center, mage.id, known)) continue;
          consider(node, clay, {position: center}, value);
        }
      }
    }
    if (slow) {
      for (const foe of foes) {
        if (window.hasActiveState(foe, 'slowness') || window.hasActiveState(foe, 'spirit')
          || window.isFrozen(foe) || window.isRooted(foe) || !foe.maxMP) continue;
        for (const node of nodes) {
          if (canAttackFrom(mage, slow, foe, node.point)) {
            consider(node, slow, foe, 10 + Math.min(foe.maxMP, 6));
          }
        }
      }
    }
    if (skin) {
      for (const friend of friends) {
        if (window.elementalShieldEffects(friend).some(e => e.sourceId === skin.id)
          || !canAttackFrom(mage, skin, friend, mage.position)) continue;
        const distance = Math.min(...points.map(p => manhattan(p, friend.position)));
        if (distance <= 7) consider(here, skin, friend, 16 - distance + (friend.hp < friend.maxHP / 2 ? 3 : 0));
      }
    }
    if (best?.node.parent) {
      advanceTowards(mage, best.node, version, turn, {stopForAttack: false, pursuit: turn});
    } else if (best) {
      aiCast(mage, best.spell, best.target, version, resume);
    } else if (canMove && !points.length && window.Fog?.has(mage.position)) {
      const exit = reachablePositions(mage, turn.blocked).filter(n => !window.Fog.has(n.point)).sort(routeOrder)[0];
      if (exit) advanceTowards(mage, exit, version, turn, {stopForAttack: false, pursuit: turn});
      else finishAITurn(mage, version);
    } else if (canMove && points.length && (clay || slow) && !turn.approached) {
      turn.approached = true;
      pursueLastSight(mage, points, version, turn);
    } else finishAITurn(mage, version);
  }

  function runCombatAI(entity, version, turn) {
    if (!current(entity, version)) return;
    window.syncAISight();
    if (window.isFrozen(entity) || window.isFeared?.(entity)) { finishAITurn(entity, version); return; }
    const phantom = window.Mind?.lure(entity);
    if (phantom && pursuePhantom(entity, phantom, version, turn)) return;
    if (entity.type === 'dwarf-mage') return runDwarfMage(entity, version, turn);
    const invisibility = usableSpells(entity).find(spell => spell.id === 'turn-invisible'
      && !window.hasActiveState(entity, spell.stateId));
    if (invisibility) {
      aiCast(entity, invisibility, entity, version, () => runCombatAI(entity, version, turn));
      return;
    }
    const engulf = usableSpells(entity).find(spell => spell.isEngulf);
    const victim = engulf && enemies().find(target => canAttackFrom(entity, engulf, target, entity.position));
    if (victim) {
      aiCast(entity, engulf, victim, version, () => finishAITurn(entity, version));
      return;
    }
    const action = entity.type === 'gelatinous-cube' ? null : window.planAIAction(entity);
    if (action?.kind === 'move') {
      aiMove(entity, action.path, version, () => runCombatAI(entity, version, turn), { stopForAttack: false });
      return;
    }
    if (action) {
      const spell = entity.availableSpells.find(s => s.id === action.spellId);
      const target = action.kind === 'jump' ? { position: action.point }
        : state().entities.find(unit => unit.id === action.targetId);
      aiCast(entity, spell, target, version, () => runCombatAI(entity, version, turn));
      return;
    }
    if (entity.mp > 0 && !window.isRooted(entity) && !enemies().length) {
      const points = teamPositions();
      if (points.length) {
        pursueLastSight(entity, points, version, turn);
        return;
      }
      if (window.Fog?.has(entity.position)) {
        const exit = reachablePositions(entity).filter(node => !window.Fog.has(node.point)).sort(routeOrder)[0];
        if (exit) { advanceTowards(entity, exit, version, turn); return; }
      }
    }
    if (['shadow', 'specter'].includes(entity.type)) {
      positionSpectralCaster(entity, version, turn);
      return;
    }
    if (entity.mp <= 0 || window.isRooted(entity)) { finishAITurn(entity, version); return; }
    const sorted = enemies().sort((a, b) => manhattan(entity.position, a.position) - manhattan(entity.position, b.position));
    // Планируем по всей доступной области, даже если обход займёт несколько ходов.
    const reachable = reachablePositions(entity);
    const spells = usableSpells(entity);
    for (const target of sorted) {
      const firingPosition = reachable.filter(node => spells.some(spell => canAttackFrom(entity, spell, target, node.point)))
        .sort((a, b) => routeOrder(a, b) || manhattan(a.point, target.position) - manhattan(b.point, target.position))[0];
      if (firingPosition) { advanceTowards(entity, firingPosition, version, turn); return; }
    }
    // Если атаки сейчас потрачены, продолжаем обычное сближение до соседней клетки.
    for (const target of sorted) {
      const adjacent = reachable.filter(node => manhattan(node.point, target.position) === 1)
        .sort(routeOrder)[0];
      if (adjacent) { advanceTowards(entity, adjacent, version, turn); return; }
    }
    // Цель может быть на отдельном острове: выбираем ближайший берег во ВСЕЙ области.
    let best = null;
    for (const target of sorted) {
      for (const node of reachable) {
        const distance = manhattan(node.point, target.position);
        if (!best || distance < best.distance || (distance === best.distance && routeOrder(node, best.node) < 0)) {
          best = { node, distance };
        }
      }
    }
    if (best) advanceTowards(entity, best.node, version, turn);
    else finishAITurn(entity, version);
  }

  function positionSpectralCaster(entity, version, turn) {
    const strike = entity.availableSpells.find(spell => spell.id === 'spectral-strike');
    const targets = enemies().sort((a, b) => manhattan(entity.position, a.position) - manhattan(entity.position, b.position)
      || a.id.localeCompare(b.id));
    if (entity.mp <= 0 || window.isRooted(entity)) { finishAITurn(entity, version); return; }
    // Позицию для следующей атаки выбираем и после исчерпания ОД/лимита кастов.
    const reachable = reachablePositions(entity);
    const shade = reachable.filter(node => node.cost <= entity.mp && !state().isFullyLit(node.point));
    if (shade.length) {
      // After attacks, seek shade even without LOS or visible enemies.
      // Among shaded options keep the existing ranged positioning preference.
      const firing = strike ? shade.filter(node => targets.some(target => canAttackFrom(entity, strike, target, node.point))) : [];
      // If attacks remain but no firing square is reachable this turn, pursue
      // the enemy instead of waiting forever in a safe, out-of-range square.
      const needsApproach = targets.length && usableSpells(entity).includes(strike) && !firing.length;
      if (!needsApproach) {
        const choices = firing.length ? firing : shade;
        const range = node => targets.length ? Math.min(...targets.map(t => manhattan(node.point, t.position))) : 0;
        choices.sort((a, b) => (firing.length ? range(b) - range(a) : range(a) - range(b))
          || a.cost - b.cost || a.point.y - b.point.y || a.point.x - b.point.x);
        const destination = choices[0];
        if (destination.cost > 0) advanceTowards(entity, destination, version, turn);
        else finishAITurn(entity, version);
        return;
      }
    }
    if (!strike || !targets.length) { finishAITurn(entity, version); return; }
    const startKey = state().keyOf(turn.start);
    const candidates = [];
    for (const node of reachable) for (const target of targets) {
      if (canAttackFrom(entity, strike, target, node.point)) candidates.push({ node, target });
    }
    const affordable = candidates.filter(candidate => candidate.node.cost <= entity.mp);
    let destination;
    if (affordable.length) {
      // Сначала сохраняем дистанцию атаки и LOS, затем меняем стартовую клетку,
      // если это возможно; среди таких клеток предпочитаем дальность 4.
      const changed = affordable.filter(candidate => state().keyOf(candidate.node.point) !== startKey);
      const choices = changed.length ? changed : affordable;
      choices.sort((a, b) => manhattan(b.node.point, b.target.position) - manhattan(a.node.point, a.target.position)
        || a.node.cost - b.node.cost || a.node.point.y - b.node.point.y || a.node.point.x - b.node.point.x
        || a.target.id.localeCompare(b.target.id));
      destination = choices[0].node;
    } else if (candidates.length) {
      // Если стрельба пока недоступна, обходим препятствия к ближайшей огневой позиции.
      candidates.sort((a, b) => a.node.cost - b.node.cost
        || manhattan(b.node.point, b.target.position) - manhattan(a.node.point, a.target.position));
      destination = candidates[0].node;
    } else {
      // Отдельный остров или закрытая комната: приблизиться, не искать милишную клетку.
      const affordableNodes = reachable.filter(node => node.cost <= entity.mp);
      const changed = affordableNodes.filter(node => state().keyOf(node.point) !== startKey);
      const choices = changed.length ? changed : affordableNodes;
      const distance = node => Math.min(...targets.map(target => manhattan(node.point, target.position)));
      choices.sort((a, b) => distance(a) - distance(b) || a.cost - b.cost);
      destination = choices[0];
    }
    if (destination && destination.cost > 0) advanceTowards(entity, destination, version, turn);
    else finishAITurn(entity, version);
  }

  function pursueLastSight(entity, points, version, turn) {
    const reachable = reachablePositions(entity, turn.blocked);
    let best;
    for (const point of points) {
      for (const node of reachable) {
        const distance = manhattan(node.point, point);
        // If the entry itself is blocked, try to look at it from inside the fog.
        const canInspect = distance === 1 && window.Fog?.has(point) && window.Fog.has(node.point);
        const rank = distance === 0 ? 0 : canInspect ? 1 : distance + 1;
        if (!best || rank < best.rank || (rank === best.rank && routeOrder(node, best.node) < 0)) {
          best = { node, rank };
        }
      }
    }
    if (!best?.node.parent) { finishAITurn(entity, version); return; }
    advanceTowards(entity, best.node, version, turn, { pursuit: turn });
  }

  function reachablePositions(entity, blocked, limit = Infinity, ignoreHidden = true) {
    // Дейкстра учитывает цену песка/болота, препятствия, существ и Левитацию.
    const start = { point: { ...entity.position }, cost: 0, waterCost: 0, runes: 0, parent: null };
    const keyOfNode = node => `${state().keyOf(node.point)}:${node.waterCost}`;
    const nodes = new Map([[keyOfNode(start), start]]);
    const open = [start];
    while (open.length) {
      open.sort(routeOrder);
      const node = open.shift();
      if (nodes.get(keyOfNode(node)) !== node || window.Webs?.has(node.point, entity)) continue;
      for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        const point = { x: node.point.x + dx, y: node.point.y + dy };
        if (blocked?.has(state().keyOf(point)) || !state().canTraverse(point, entity, ignoreHidden)) continue;
        const facing = node.parent ? window.directionTo(node.parent.point, node.entry) : entity.facing;
        const stepCost = state().stepCost(node.point, point, entity, undefined, facing);
        const cost = node.cost + stepCost;
        if (cost > limit) continue;
        const water = !state().canStop(point, entity, ignoreHidden);
        const crossingCost = node.waterCost + stepCost;
        // Шаг или переправа должны помещаться в один ход; на воде ждать нельзя.
        const turnCost = water || node.waterCost > 0 ? crossingCost : stepCost;
        if (turnCost > (entity.maxMP ?? entity.mp) && cost > entity.mp) continue;
        // Pay for the entry tile, but expand the search from the actual exit.
        const slide = window.Surfaces?.slide(entity, node.point, point, p => state().canStop(p, entity, ignoreHidden));
        const entryRune = slide && window.BlazingRunes?.preview(point, node.snapshot ?? entity,
          exit => state().canStop(exit, entity, ignoreHidden));
        const landing = entryRune ? point : (slide ?? point);
        const poisoned = window.Surfaces?.previewPoison(node.snapshot ?? entity, landing);
        if (poisoned?.hp <= 0) continue;
        const after = entryRune || window.BlazingRunes?.preview(landing, poisoned ?? node.snapshot ?? entity,
          exit => state().canStop(exit, entity, ignoreHidden));
        if (after && after.hp <= 0) continue;
        const snapshot = after && after.position !== landing
          ? window.Surfaces?.previewPoison(after, after.position) ?? after
          : after ?? poisoned ?? node.snapshot;
        if (snapshot?.hp <= 0) continue;
        const next = { point: after?.position ?? landing, entry: point, slide: entryRune ? null : slide, snapshot,
          cost, runes: node.runes + Number(!!after || !!poisoned), waterCost: water && !after ? crossingCost : 0, parent: node };
        const key = keyOfNode(next);
        if (nodes.has(key) && routeOrder(next, nodes.get(key)) >= 0) continue;
        nodes.set(key, next);
        open.push(next);
      }
    }
    return [...nodes.values()].filter(node => state().canStop(node.point, entity, ignoreHidden));
  }

  function pursuePhantom(entity, phantom, version, turn) {
    const attacks = usableSpells(entity).filter(s => s.damageBase !== undefined && !s.isCharge
      && !s.requiresEmptyCell && s.target !== 'ally' && !s.isJump);
    const attackAt = point => attacks.find(s => canAttackFrom(entity, s, phantom, point));
    const attack = attackAt(entity.position);
    if (attack) {
      aiCast(entity, attack, phantom, version, () => runCombatAI(entity, version, turn));
      return true;
    }
    if (!attacks.length || !entity.mp || window.isRooted(entity)) return false;
    const goal = reachablePositions(entity, turn.blocked).filter(n => n.parent && attackAt(n.point))
      .sort(routeOrder)[0];
    if (!goal) return false;
    advanceTowards(entity, goal, version, turn, { stopForAttack: false, pursuit: turn });
    return true;
  }

  window.fleeFrom = function(entity, source, version) {
    if (!current(entity, version)) return;
    const distance = node => manhattan(node.point, source.position);
    const goal = reachablePositions(entity, null, entity.mp, false)
      .sort((a,b) => distance(b) - distance(a) || routeOrder(a,b))[0];
    const finish = () => {
      entity.mp = 0;
      window.updatePanel();
      finishAITurn(entity, version);
    };
    if (!goal?.parent || window.isRooted(entity)) return finish();
    const path = routeTo(goal);
    const before = entity.mp;
    aiMove(entity, path, version, () => {
      // A rune can interrupt a route before the planned destination.
      if (entity.mp < before && entity.mp > 0 && manhattan(entity.position, goal.point)) {
        window.fleeFrom(entity, source, version);
      } else finish();
    }, { stopForAttack: false });
  };

  function routeTo(destination) {
    const path = [];
    // Execution replans on teleport. Send only adjacent steps up to the first portal.
    for (let node = destination; node.parent; node = node.parent) {
      if ((node.slide || node.entry) !== node.point) path.length = 0;
      if (node.slide) path.push(node.slide);
      path.push(node.entry);
    }
    return path.reverse();
  }

  function advanceTowards(entity, destination, version, turn, options) {
    const path = routeTo(destination);
    let cost = 0, steps = 0;
    for (let i = 0; i < path.length; i++) {
      cost += state().pathStepCost(path, i, entity);
      if (cost > entity.mp) break;
      // Даже с Левитацией промежуточная остановка должна быть на суше.
      if (state().canStop(path[i], entity, true)) steps = i + 1;
    }
    if (steps) aiMove(entity, path.slice(0, steps), version, () => runCombatAI(entity, version, turn), options);
    else finishAITurn(entity, version);
  }

  function aiMove(entity, path, version, onDone, { stopForAttack = true, pursuit } = {}) {
    let index = 0;
    function finishMove(callback) {
      const done = () => { if (current(entity, version)) callback(); };
      if (!window.playCreatureTravelEnd?.(entity, done)) done();
    }
    function step() {
      if (!current(entity, version)) return;
      if (window.isFrozen(entity) || window.isFeared?.(entity)) { finishMove(() => finishAITurn(entity, version)); return; }
      const next = path[index];
      const cost = state().stepCost(entity.position, next, entity);
      const passable = state().canTraverse(next, entity);
      // Only a real collision reveals a blocked step. Never plan around an unseen unit.
      if (pursuit && cost <= entity.mp && !passable) {
        const blocked = (pursuit.blocked ??= new Set());
        const key = state().keyOf(next);
        if (!blocked.has(key)) {
          blocked.add(key);
          finishMove(onDone);
          return;
        }
      }
      if (!passable || cost > entity.mp || (state().isFlying(entity)
          && !state().canFinishCrossing(path.slice(index), entity))) { finishMove(() => finishAITurn(entity, version)); return; }
      if (window.playCreatureTravelStart?.(entity, next, step)) return;
      const previous = { ...entity.position };
      if (!window.CREATURE_TEMPLATES[entity.type]?.appearance?.animations) window.facePoint(entity, next);
      entity.position = { x: next.x, y: next.y };
      entity.mp -= cost;
      window.Webs?.sync(entity);
      index++;
      window.renderPosition();
      window.updatePanel();
      function finishStep(animated) {
        if (!current(entity, version)) return;
        const transported = window.ManeuverReactions?.entered(entity);
        if (state().entities.some(e => e.hp <= 0)) window.removeDefeatedEntities();
        if (!current(entity,version)) return;
        // Дальнобойное существо останавливается, как только появляется доступная атака.
        if (!transported) window.Surfaces?.checkSlide(entity, previous, next, path, index);
        const onLand = state().canStop(next, entity);
        if (transported || window.isRooted(entity) || index >= path.length
            || (stopForAttack && !path[index]?.freeSlide && onLand
              && (pursuit ? enemies().length : availablePairs(entity).length))) finishMove(onDone);
        else if (animated) step();
        else setTimeout(step, state().STEP_MS);
      }
      if (window.Fog?.hidden(entity) || window.Fog?.hidden(entity, previous)
          || !window.playCreatureWalk?.(entity, previous, () => finishStep(true))) finishStep(false);
    }
    setTimeout(step, state().STEP_MS);
  }

  function aiCast(caster, spell, target, version, onDone) {
    caster.ap -= window.coldActionCost(caster, spell.apCost, spell);
    window.facePoint(caster, target.position);
    window.battleLog?.cast(caster, spell, target);
    spell.usesThisTurn++;
    if (spell.maxUsesPerBattle !== undefined) spell.usesTotal++;
    spell.cooldown = spell.maxCooldown;
    window.recordSpellAttempt?.(spell, caster, window.spellDeps);
    window.recordHitAttempt(spell, caster, window.spellDeps);
    const cell = state().cells[target.position.y * state().SIZE + target.position.x];
    const blockedLanding = spell.requiresEmptyCell && !state().isFree(target.position, caster);
    window.updatePanel();
    let effectApplied = false;
    function applyEffect() {
      if (!current(caster, version) || effectApplied) return;
      effectApplied = true;
      if (target.illusion && spell.isAOE && !spell.isShot) {
        // A real area attack can also hit occupants and affect the surface.
        window.applySpellEffect(spell, target.position, caster, window.spellDeps);
        window.removeDefeatedEntities();
      } else if (target.illusion) {
        window.Mind.onCast(caster, spell);
        const roll = spell.isShot || spell.abilityType === 'weapon-strike';
        if (!roll || Math.random() * 100 < window.getHitChance(spell, caster, null)) window.Mind.vanish(target);
        else window.playMissAnimation(cell);
      } else if (spell.id === 'clay-ball' || (!spell.requiresEmptyCell && state().entities.includes(target) && target.hp > 0)
        || (spell.requiresEmptyCell && !blockedLanding)) {
        window.applySpellEffect(spell, target.position, caster, window.spellDeps);
        window.removeDefeatedEntities();
      }
      if (!current(caster, version)) return;
      window.updatePanel();
    }
    function finish() {
      if (!current(caster, version)) return;
      applyEffect();
      if (!current(caster, version)) return;
      onDone();
    }
    const sfc = spell.abilityType === 'spell' ? failureChance(caster) : 0;
    if (blockedLanding || (sfc > 0 && Math.random() < sfc)) {
      window.battleLog?.failure(caster, spell);
      if (!window.Fog?.hidden(caster)) window.playFailureAnimation(cell);
      setTimeout(() => { if (current(caster, version)) onDone(); }, 0);
    } else if (window.Fog?.hidden(caster)) {
      // Do not trace a projectile or a movement animation back to a concealed unit.
      setTimeout(finish, 100);
    } else if (target.illusion) {
      if (!window.playCreatureAttack?.(caster, target.position, finish)) setTimeout(finish, 250);
    } else if (caster.type === 'dwarf-mage') {
      const release = () => {
        if (!current(caster, version)) return;
        if (spell.id === 'clay-ball') {
          window.playElementalCast({caster, spell, target: target.position, finishCast: finish});
        } else {
          if (spell.isElementalShield) window.playElementalShieldAnimation(cell, spell);
          else window.playStateAnimation(cell, spell.stateId);
          finish();
        }
      };
      if (!window.playCreatureAttack?.(caster, target.position, release)) release();
    } else if (spell.id === 'dwarf-hammer' || spell.id === 'ooze-strike') {
      if (!window.playCreatureAttack?.(caster, target.position, finish)) finish();
    } else if (spell.id === 'burning-hands') {
      window.playBurningHandsAnimation(state().cells[caster.position.y * state().SIZE + caster.position.x], {
        x: target.position.x - caster.position.x, y: target.position.y - caster.position.y
      });
      setTimeout(finish, 500);
    } else if (spell.isEngulf) {
      window.GelatinousCube.roll(caster, caster.position, target.position, finish);
    } else if (spell.fearWPThreshold !== undefined) {
      setTimeout(() => { if (current(caster, version)) applyEffect(); }, 480);
      if (!window.playCreatureAttack?.(caster, target.position, finish, 'gaze')) setTimeout(finish, 960);
    } else if (spell.id === 'ghostly-grasp') {
      setTimeout(() => { if (current(caster, version)) applyEffect(); }, 400);
      if (!window.playCreatureAttack?.(caster, target.position, finish)) setTimeout(finish, 800);
    } else if (spell.id === 'vampire-bite') {
      setTimeout(() => {
        if (current(caster, version)) { window.playBiteAnimation(cell); applyEffect(); }
      }, 400);
      if (!window.playCreatureAttack?.(caster, target.position, finish)) setTimeout(finish, 800);
    } else if (spell.id === 'assassin-crossbow-shot' && window.playCreatureCrossbowShot?.(caster, target.position, applyEffect, finish, spell)) {
      // One physical impact with poison, then finish the crossbow recovery.
    } else if (['bite', 'zombie-bite', 'poison-bite', 'boulder-smash', 'daggers-strike', 'axe-strike', 'skeleton-sword-strike', 'thorvald-hammer', 'assassin-dagger-strike'].includes(spell.id) && window.playCreatureAttack?.(caster, target.position, () => {
      window.playBiteAnimation(cell); finish();
    })) {
      // The animated creature owns the bite timing; static creatures use the old branch below.
    } else if (spell.id === 'axe-throw' && window.playCreatureAxeThrow?.(caster, target.position, applyEffect, finish)) {
      // Apply one impact on arrival; resume AI only after the rear-belt reload.
    } else if (spell.id === 'boulder-throw' && window.playCreatureAttack?.(caster, target.position, () => {
      window.playProjectileAnimation(state().cells[caster.position.y * state().SIZE + caster.position.x], cell,
        'rock', () => setTimeout(finish, 0), spell);
    }, 'throw')) {
      // The projectile launches after the wind-up, with one damage application on arrival.
    } else if (spell.id === 'turn-invisible' && window.playCreatureDisappear?.(caster, finish)) {
      // The disappearing sprite completes the cast and applies invisibility once.
    } else if (spell.id === 'spectral-strike' && window.playCreatureProjectileCast?.(caster, target.position, finish)) {
      // The orb cast owns wind-up, release, travel and exactly one impact.
    } else if (['turn-invisible', 'spectral-strike'].includes(spell.id) && window.playCreatureAttack?.(caster, target.position, () => {
      if (spell.id === 'turn-invisible') window.playStateAnimation(cell, spell.stateId);
      else window.playSpectralStrikeAnimation(cell, spell);
      setTimeout(finish, 500);
    }, 'cast')) {
      // Only animated casters opt into a wind-up before the original target effect.
    } else if (spell.isCharge) {
      const route = window.getChargeRoute(caster, target.position);
      const point = route?.path.at(-1) ?? caster.position;
      window.playChargeAnimation?.(caster,
        state().cells[caster.position.y * state().SIZE + caster.position.x], state().cells[point.y * state().SIZE + point.x]);
      setTimeout(() => { if (route && !route.blocked) window.playBiteAnimation(cell); finish(); }, 300);
    } else if (spell.id === 'jump') {
      if (!window.playCreatureJump?.(caster, target.position, finish)) {
        window.playJumpAnimation?.(caster,
          state().cells[caster.position.y * state().SIZE + caster.position.x], cell);
        setTimeout(finish, 350);
      }
    } else if (spell.id === 'turn-invisible') {
      window.playStateAnimation(cell, spell.stateId);
      setTimeout(finish, 500);
    } else if (spell.id === 'spectral-strike') {
      window.playSpectralStrikeAnimation(cell, spell);
      setTimeout(finish, 500);
    } else if (spell.isTonguePull) {
      const animated = window.playCreatureAttack?.(caster, target.position, finish, 'tongue');
      window.playTonguePullAnimation(state().cells[caster.position.y * state().SIZE + caster.position.x], cell,
        animated ? { caster, duration: window.CREATURE_TEMPLATES[caster.type].appearance.animations.tongueDuration } : undefined);
      if (!animated) setTimeout(finish, 500);
    } else if (spell.isShot) {
      const type = spell.projectileType ?? (spell.id === 'sling-shot' ? 'sling-stone' : spell.id === 'bow-shot' ? 'arrow' : ['boulder-throw', 'axe-throw'].includes(spell.id) ? 'rock' : spell.damageType === 'water' ? 'water' : 'fire');
      window.playProjectileAnimation(state().cells[caster.position.y * state().SIZE + caster.position.x], cell,
        type, () => setTimeout(finish, 0), spell);
      // Для камня используем SVG самой способности.
      if (type === 'rock') {
        const projectile = [...document.querySelectorAll('.spell-projectile[data-type="rock"]')].at(-1);
        if (projectile) projectile.innerHTML = spell.svg;
      }
    } else {
      window.playBiteAnimation(cell);
      setTimeout(finish, 500);
    }
  }
})();
