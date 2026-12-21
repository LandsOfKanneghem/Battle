// Per-creature battle resources. References to other creatures are stored as ids.
(() => {
  'use strict';
  const state = window.gameState;
  const catalog = window.ManeuverCatalog;
  const weapon = e => e.availableSpells.find(s => s.fromEquipment);
  const isBow = w => w?.isShot && ['bow','crossbow'].includes(w.weaponType);
  const distance = (a,b) => Math.abs(a.x-b.x) + Math.abs(a.y-b.y);
  const at = p => state.entities.find(e => e.hp > 0 && state.keyOf(e.position) === state.keyOf(p));
  const stance = id => ['precise','careful','guard','sniper'].includes(id);
  const preparations = {
    focus: s => s.abilityType === 'spell',
    perfect: s => s.abilityType === 'spell',
    reach: s => s.abilityType === 'spell' && s.modifiable,
    far: isBow,
    aim: s => s.abilityType === 'weapon-strike' && s.isShot,
    strike: s => s.abilityType === 'weapon-strike' && !s.isShot,
    stable: s => !s.consumableCast,
    push: s => !s.consumableCast && s.apCost > 0
  };
  function initialize(e, loadout) {
    const ids = catalog.ids({...loadout,type:e.type});
    e.maneuvers = ids.map(id => catalog.byId.get(id));
    e.maneuverPoints = Math.max(0, 3 + Math.floor(window.getEffectiveStat(e,'int')));
    e.tactics = { pending:[], used:null, mode:null, reaction:null, spentAP:false, spentMP:false };
  }
  function begin(e) {
    const t = e.tactics;
    if (!t) return;
    // A one-turn cooldown expires on the owner's next activation, like spells.
    t.used = t.mode = t.reaction = null;
    for (const other of state.entities) {
      const r = other.tactics?.reaction;
      if (r?.id === 'counter' && r.round !== state.roundNumber) other.tactics.reaction = null;
    }
    t.spentAP = t.spentMP = false;
  }
  function cost(e,m) {
    if (m.ap === 'all') return e.ap;
    if (m.ap === 'weapon') {
      const w = weapon(e);
      return w && window.coldActionCost(e, w.apCost, w);
    }
    return window.coldActionCost(e, m.ap);
  }
  // Swapping is forced movement, independent of remaining movement points.
  function canSwap(e) {
    return !window.mustSkipTurn(e) && !e.states.some(s => !s.suppressed
      && (s.duration > 0 || s.permanent || s.innate)
      && (s.blocksMovement || s.id === 'heavy' || s.id === 'rooted'));
  }
  function reason(e,m) {
    if (!e?.maneuvers?.includes(m) || e !== window.activeMover() || state.isCasting || state.isMoving)
      return 'Сейчас недоступно';
    const t = e.tactics, w = weapon(e);
    if (m.once && t.limitUsed) return 'Уже использовано в этом бою';
    if (m.id === 'focus' && t.pending.includes('perfect')) return 'Уже подготовлена сверхконцентрация';
    if (t.pending.includes(m.id)) return 'Уже подготовлено';
    if (e.maneuverPoints < m.om) return 'Недостаточно очков манёвров';
    if (m.ap === 'all' && (t.spentAP || e.ap <= 0)) return 'Нужны все ОД';
    if (e.ap < cost(e,m)) return 'Недостаточно ОД';
    if (window.isRooted(e) && (m.id === 'leap' || m.id === 'swap')) return 'Путы не дают перемещаться';
    if (e.mp > 0 && window.isRooted(e) && (stance(m.id) || m.id === 'gear')) return 'Путы не дают тратить ОП';
    if (stance(m.id) && t.spentMP) return 'В этом ходу уже потрачены ОП';
    if (m.id === 'leap' && window.hasActiveState(e,'heavy')) return 'Нельзя прыгать';
    if (m.id === 'swap' && !canSwap(e)) return 'Перемещение невозможно';
    if (m.id === 'guard' && e.Equipment?.leftHand?.equipmentType !== 'shield') return 'Нужен щит';
    if (['far','sniper'].includes(m.id) && !isBow(w)) return 'Нужен лук или арбалет';
    if (m.id === 'watch' && !w?.isShot) return 'Нужно стрелковое оружие';
    if (['strike','counter'].includes(m.id) && (!w || w.isShot)) return 'Нужно оружие ближнего боя';
    if (m.id === 'economy' && !['sword','axe','club'].includes(w?.weaponType)) return 'Нужен меч, топор или дробящее оружие';
    if (['far','sniper','watch','strike','counter','economy'].includes(m.id) && window.HeroSkillRules.isDisarmed(e))
      return 'Герой обезоружен';
    if (m.ap === 'weapon' && !window.canPrepareSpell(w)) return 'Атака оружием недоступна';
    if (m.id === 'push' && ['weakness','exhaustion'].some(id => window.hasActiveState(e,id)))
      return 'Мешает слабость или истощение';
    if ((m.id === 'push' && t.pending.includes('stable')) || (m.id === 'stable' && t.pending.includes('push')))
      return 'Уже подготовлен другой расход усталости';
    return '';
  }
  function canTarget(e,m,p) {
    if (!e || p.x < 0 || p.y < 0 || p.x >= state.SIZE || p.y >= state.HEIGHT) return false;
    const d = distance(e.position,p), unit = at(p);
    if (m.id === 'leap') {
      if (window.isRooted(e) || d < m.minRange || d > m.range || !state.canStop(p,e,true)) return false;
      if (d === 1) return true;
      return intermediate(e.position,p).some(q => state.isFree(q,e,true));
    }
    if (m.id === 'watch') return window.inSpellReach(p,weapon(e));
    if (!unit || state.isHiddenFrom(unit,e) || unit === e) return false;
    if (m.id === 'counter') return d >= m.minRange && d <= m.range && !state.isAlly(unit);
    if (d !== 1 || !state.isAlly(unit)) return false;
    if (m.id === 'wake') return window.hasActiveState(unit,'sleep');
    if (m.id === 'aid') return unit.hp < unit.maxHP || window.hasActiveState(unit,'weak-poison');
    if (m.id === 'swap') return canSwap(e) && canSwap(unit) && !state.isWater(state.terrain.get(state.keyOf(p)))
      && !state.isWater(state.terrain.get(state.keyOf(e.position)));
    return m.id === 'cover';
  }
  // Range preview only. A cast still requires a valid unit via canTarget.
  function emptyInRange(e,m,p) {
    if (!e || !['ally','enemy'].includes(m.target)) return false;
    const d = distance(e.position,p);
    return d >= m.minRange && d <= m.range && state.canStop(p,e,true);
  }
  function intermediate(a,b) {
    return [{x:a.x+1,y:a.y},{x:a.x-1,y:a.y},{x:a.x,y:a.y+1},{x:a.x,y:a.y-1}]
      .filter(q => distance(q,b) === 1);
  }
  function recover(e,magic) {
    const key = magic ? 'spellCastCount' : 'hitCount';
    const id = magic ? 'exhaustion' : 'weakness';
    e[key] = Math.max(0,e[key]-8);
    if (e[key] < (magic ? e.maxSpellCasts : e.maxHitCount)) {
      e.states = e.states.filter(s => !(s.id === id && s.permanent && s.casterId === e.id && !s.innate));
      window.resolveStateSuppression(e);
      window.recalculateStateStats(e);
    }
  }
  const available = (e,m) => !!e && !e.tactics?.used && !reason(e,m);
  function select(m) {
    const e = state.activeEntity();
    if (state.selectedEntityId !== null || !available(e,m)) return;
    window.cancelSpell();
    window.hideSpellTooltip();
    if (m.target === 'self') return use(m,e.position);
    state.preparedSpellId = m.id;
    window.highlightSpellRange();
    window.updatePanel();
  }
  function use(m,p) {
    const e = state.activeEntity();
    if (!available(e,m) || (m.target !== 'self' && !canTarget(e,m,p))) return false;
    const t = e.tactics, target = at(p), w = weapon(e);
    const price = cost(e,m);
    state.preparedSpellId = null;
    window.clearHighlight();
    e.ap -= price;
    // Контратаку и выстрел по готовности оплачивают при подготовке.
    if (m.ap === 'weapon') window.consumeIcing(e, w);
    e.maneuverPoints -= m.om;
    t.spentAP ||= price > 0;
    t.used = m.id;
    window.battleLog.cast(e,m,m.target === 'cell' || target === e ? null : target);
    if (preparations[m.id]) {
      if (m.id === 'perfect') t.pending = t.pending.filter(id => id !== 'focus');
      t.pending.push(m.id);
    }
    if (stance(m.id) || ['limit','economy','gear','withdraw'].includes(m.id)) t.mode = m.id;
    if (stance(m.id)) e.mp = 0;
    switch (m.id) {
      case 'step': e.mp++; break;
      case 'withdraw': e.mp += 3; break;
      case 'leap':
        // Do not disclose invisible occupants while highlighting possible destinations.
        if (!state.canStop(p,e) || distance(e.position,p) === 2 && !intermediate(e.position,p).some(q => state.isFree(q,e)))
          window.battleLog.blocked();
        else { e.position = {...p}; window.Webs?.sync(e); window.enterSpellTile(e); window.renderPosition(); }
        break;
      case 'swap':
        [e.position,target.position] = [target.position,e.position];
        window.enterSpellTile(e);
        window.enterSpellTile(target);
        window.renderPosition();
        break;
      case 'watch': case 'counter':
        w.usesThisTurn++;
        if (w.maxUsesPerBattle !== undefined) w.usesTotal++;
        w.cooldown = w.maxCooldown;
        t.reaction = {id:m.id, round:state.roundNumber, key:state.keyOf(p), targetId:target?.id};
        break;
      case 'cover': t.reaction = {id:'cover',targetId:target.id}; break;
      case 'aid': window.healEntity(target,4,e); break;
      case 'wake':
        target.appliedEffects = target.appliedEffects.filter(effect => effect.stateId !== 'sleep');
        window.removeState(target,'sleep');
        break;
      case 'limit': t.limitUsed = true; break;
      case 'save': t.saved = true; break;
      case 'gear': e.mp = 0; break;
      case 'rest': case 'meditate':
        recover(e,m.id === 'meditate');
        window.endTurn();
        return true;
    }
    if (e.hp <= 0 || target?.hp <= 0) window.removeDefeatedEntities();
    window.openActionBook(false);
    if (m.id === 'gear') document.getElementById('open-backpack').click();
    return true;
  }
  function stat(e,key) {
    const mode = e.tactics?.mode;
    if (mode === 'guard' && key === 'ac') return 3;
    if (key === 'eva' || key === 'accuracyBonus') {
      const bonus = mode === 'precise' ? 15 : mode === 'careful' ? -15 : 0;
      return key === 'eva' ? -bonus : bonus;
    }
    if (key === 'sfc' && e.tactics?.pending.includes('focus')) return -15;
    return 0;
  }
  const prepared = (e,s,id) => e?.tactics?.pending.includes(id) && preparations[id](s);
  const sniper = (e,s) => e?.tactics?.mode === 'sniper' && isBow(s);
  function range(e,s) {
    return (prepared(e,s,'reach') || prepared(e,s,'far') ? 1 : 0) + (sniper(e,s) ? 1 : 0);
  }
  function accuracy(e,s) {
    return (prepared(e,s,'aim') || prepared(e,s,'strike') ? 15 : 0) + (sniper(e,s) ? 10 : 0);
  }
  function actionCost(e,s) {
    return window.coldActionCost(e, s.apCost - (prepared(e,s,'push') ? 1 : 0), s);
  }
  function fatigue(e,s) {
    if (prepared(e,s,'stable') || e.tactics?.mode === 'economy' && s.abilityType === 'weapon-strike') return 0;
    return (prepared(e,s,'push') ? 3 : 1) * (e.tactics?.mode === 'limit' ? 3 : 1);
  }
  // Snapshot accuracy before the animation. Attempts consume preparations even on a miss.
  function spend(e,s) {
    if (!e.tactics) return s;
    const bonus = accuracy(e,s);
    e.tactics.pending = e.tactics.pending.filter(id => !preparations[id](s));
    return bonus ? {...s, maneuverAccuracy:bonus} : s;
  }
  window.Maneuvers = {initialize, begin, available, reason, canTarget, emptyInRange, select, use, stance, weapon, stat, range, accuracy, cost, actionCost, fatigue, spend};
})();
