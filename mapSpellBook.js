// A map stores slot IDs only. Battle resolves them against the hero's current gear and skills.
((root) => {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const equipment = node ? require('./mapEquipment.js') : root.MapEquipment;
  const pageSize = 20;
  const blank = () => Array(pageSize).fill(null);
  const actions = ['weapon-attack', 'shield-bash', 'raise-shield', 'disarming-strike',
    'slashing-strike', 'crushing-strike', 'piercing-strike', 'backstab'];

  function read(mob, spells) {
    if (mob.spellPages === undefined) return {};
    const invalid = () => { throw new Error('Неверные данные книги заклинаний героя.'); };
    if (mob.team !== 'ally' || !equipment.HEROES.includes(mob.type)
      || !Array.isArray(mob.spellPages) || !mob.spellPages.length) invalid();
    const allowed = new Set([...actions, ...spells.map(spell => spell.id)]);
    const used = new Set();
    const spellPages = mob.spellPages.map(page => {
      if (!Array.isArray(page) || page.length !== pageSize) invalid();
      for (const id of page) {
        if (id === null) continue;
        if (!allowed.has(id) || used.has(id)) invalid();
        used.add(id);
      }
      return [...page];
    });
    return {spellPages};
  }

  // Automatic slots belong only to the original, unedited book.
  function defaults(templatePages, definitions, weapon) {
    const pages = templatePages.map(page => [...page]);
    function add(id) {
      if (pages.some(page => page.includes(id))) return;
      let page = pages.find(page => page.includes(null));
      if (!page) { page = blank(); pages.push(page); }
      page[page.indexOf(null)] = id;
    }
    if (weapon) add('weapon-attack');
    for (const action of definitions) if (action.expertAction || action.isDisarmingStrike) add(action.id);
    return pages;
  }

  function available(hero, spell) {
    const rules = root.HeroSkillRules;
    if (!rules.canUseSpell(hero, spell)) return false;
    if (spell.requiresShield) return hero.Equipment.leftHand?.equipmentType === 'shield';
    if (spell.requiresFencing) return rules.fencingRank(hero) >= 2;
    if (spell.isMaimingStrike || spell.isCharge) return !!hero.Equipment.rightHand?.attack;
    return true;
  }
  const limits = [8, 6, 4, 0];
  const schoolLimits = [2, 2, 2, 1];

  function schoolSlots(hero, magicSchool) {
    return schoolLimits.map((capacity, i) => ({
      used: 0,
      capacity: root.HeroSkillRules.canUseSpell(hero, {magicSchool, level: i + 1}) ? capacity : 0
    }));
  }

  // Slot ownership is derived from the entire book, never stored on a page.
  function allocate(hero, pages, byId) {
    const shared = limits.map(capacity => ({used: 0, capacity}));
    const schools = new Map();
    const overflow = new Set();
    const prepared = pages.map(page => page.map(id => {
      const spell = byId.get(id);
      // Warfare strikes count by school, even though their action type is weapon-strike.
      if (!spell?.magicSchool || !spell.level || spell.scrollCast) return id;
      if (!root.HeroSkillRules.canUseSpell(hero, spell)) return null;
      if (spell.placeholder) return id;
      const {magicSchool, level} = spell;
      if (!schools.has(magicSchool)) schools.set(magicSchool, schoolSlots(hero, magicSchool));
      const local = schools.get(magicSchool)[level - 1];
      const slot = local && local.used < local.capacity ? local : shared[level - 1];
      if (!slot || slot.used >= slot.capacity) {
        overflow.add(id);
        return null;
      }
      slot.used++;
      return id;
    }));
    return {prepared, shared, schools, overflow};
  }

  const api = Object.freeze({ allocate, schoolSlots, read, defaults, available, blank, pageSize });
  if (node) module.exports = api;
  else root.MapSpellBook = api;
})(typeof window === 'undefined' ? globalThis : window);
