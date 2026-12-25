// Pure skill effects shared with MapEditor. Creature abilities are not skill-gated.
((root) => {
  'use strict';
  const HEROES = ['wizard', 'monk', 'warrior', 'archer', 'halfling', 'druid'];
  const schools = { fire: ['fire-magic', 'Магия огня'], water: ['water-magic', 'Магия воды'],
    earth: ['earth-magic', 'Магия земли'], air: ['air-magic', 'Магия воздуха'], light: ['light-magic', 'Магия света'],
    dark: ['dark-magic', 'Магия тьмы'], order: ['order-magic', 'Магия порядка'], chaos: ['chaos-magic', 'Магия хаоса'],
    nature: ['nature-magic', 'Магия природы'], body: ['body-magic', 'Магия тела'], mind: ['mind-magic', 'Магия разума'], war: ['warfare', 'Военное дело'] };
  const ranks = ['Ученик', 'Эксперт', 'Мастер', 'Грандмастер'];
  const isHero = entity => HEROES.includes(entity?.type);
  const has = (entity, id) => Array.isArray(entity?.skills) && entity.skills.includes(id);
  const hasRank = (entity, branch, rank) => (Array.isArray(entity?.skills) ? entity.skills : []).some(id =>
    typeof id === 'string' && id.startsWith(`${branch}-`) && Number(id.slice(branch.length + 1)) >= rank);
  const isDisarmed = entity => (entity?.states ?? []).some(state => state.id === 'disarmed' && !state.suppressed
    && (state.duration > 0 || state.permanent || state.innate));
  function fencingRank(entity) {
    const weapon = entity?.Equipment?.rightHand;
    if (!isHero(entity) || isDisarmed(entity) || !weapon?.attack || weapon.attack.abilityType !== 'weapon-strike'
      || weapon.attack.isShot || (weapon.hands ?? 1) !== 1 || entity.Equipment.leftHand) return 0;
    for (let rank = 4; rank >= 1; rank--) if (hasRank(entity, 'fencing', rank)) return rank;
    return 0;
  }
  const weaponSkills = { sword: 'slashing', axe: 'slashing', spear: 'spear', club: 'blunt', dagger: 'dagger',
    bow: 'shooting', crossbow: 'shooting', sling: 'throwing', dart: 'throwing' };
  function proficiency(entity, weaponType) {
    const branch = weaponSkills[weaponType];
    const trained = !isHero(entity) || !branch || hasRank(entity, branch, 1);
    const accuracy = trained || weaponType === 'club' ? 0 : ['dagger','bow','crossbow','sling','dart'].includes(weaponType) ? -30 : -25;
    const crit = trained ? 0 : weaponType === 'dagger' ? -20 : ['bow','crossbow'].includes(weaponType) ? -10 : 0;
    return { trained, strength: trained, accuracy, crit };
  }
  function proficiencyDescription(entity, weaponType) {
    const result = proficiency(entity, weaponType);
    if (result.trained) return '';
    const penalties = ['Нет бонуса к урону от STR'];
    if (result.accuracy) penalties.push(`${result.accuracy}% точность`);
    if (result.crit) penalties.push(`${result.crit}% крит шанс`);
    return penalties.join(', ');
  }
  function isScroll(item) {
    return item?.equipmentType === 'scroll' || item?.itemType === 'Свиток' || item?.consumable?.isScroll === true;
  }
  function canUseScroll(entity, spell) {
    return !isHero(entity) || hasRank(entity, 'magic-items', 1) && Number.isInteger(spell?.level) && spell.level >= 1 && spell.level <= 2;
  }
  function spellRequirement(spell) {
    if (spell?.scrollCast) return { id: 'magic-items-1', name: 'Магические предметы [Ученик]' };
    if (spell?.level === undefined || !schools[spell.magicSchool]) return null;
    const [branch, name] = schools[spell.magicSchool];
    return { id: `${branch}-${spell.level}`, name: `${name} [${ranks[spell.level - 1] ?? spell.level}]` };
  }
  function canUseSpell(entity, spell) {
    if (spell?.scrollCast) return canUseScroll(entity, spell);
    const requirement = spellRequirement(spell);
    return !isHero(entity) || !requirement || hasRank(entity, schools[spell.magicSchool][0], spell.level);
  }
  function spellName(spell) {
    return spell.level === undefined ? spell.name : `${spell.name} [${['I', 'II', 'III', 'IV'][spell.level - 1] ?? spell.level} ур.]`;
  }
  function equipmentSkill(item) {
    if (!item) return null;
    const weapons = { ...weaponSkills,
      staff: 'magic-items', wand: 'magic-items', orb: 'magic-items', 'magic-orb': 'magic-items', 'magic-sphere': 'magic-items' };
    const branch = weapons[item.weaponType] ?? (item.equipmentType === 'shield' ? 'shield' : item.armorType === 'medium' ? 'medium-armor' : null);
    return branch ? `${branch}-1` : null;
  }
  function canEquip(entity, item) {
    const required = equipmentSkill(item);
    return !isHero(entity) || !requiresEquipmentSkill(item) || !required || hasRank(entity, required.slice(0, -2), 1);
  }
  function requiresEquipmentSkill(item) {
    return !!equipmentSkill(item) && !Object.hasOwn(weaponSkills, item?.weaponType);
  }
  const isShieldBroken = item => item?.equipmentType === 'shield' && !item.indestructible && item.durability <= 0;
  function meetsStrength(entity, item) {
    if (!item?.requiredStr) return true;
    const strength = root.getEffectiveStat && entity?.states
      ? root.getEffectiveStat(entity, 'str') : entity?.attributes?.str ?? 0;
    return strength >= item.requiredStr;
  }
  function canShieldBash(entity, item = entity?.Equipment?.leftHand) {
    return item?.equipmentType === 'shield' && hasRank(entity, 'shield', 2)
      && !isShieldBroken(item) && (root.getArmorSourceAC?.(item, entity) ?? item.ac) > 0;
  }
  function canBlock(entity, item = entity?.Equipment?.leftHand) {
    return canShieldBash(entity, item) && meetsStrength(entity, item);
  }
  function equipmentModifierActive(entity, item, stat) {
    return item?.equipmentType !== 'shield' || !['blo', 'guaranteedBlocks'].includes(stat)
      || canBlock(entity, item);
  }
  function equipmentSpellFailure(item, entity) {
    return meetsStrength(entity, item) ? 0 : item.spellFailure ?? 0;
  }
  function consumableCost(entity, item) {
    return Math.max(0, (item?.consumable?.apCost ?? 2) - (has(entity, 'quick-hands') ? 1 : 0));
  }
  const api = Object.freeze({ weaponSkills: Object.freeze(weaponSkills), isHero, has, isDisarmed, fencingRank, hasRank, proficiency, proficiencyDescription, isScroll, canUseScroll, spellRequirement, canUseSpell, spellName,
    meetsStrength, equipmentSkill, requiresEquipmentSkill, canEquip, isShieldBroken, equipmentModifierActive, canShieldBash, canBlock, equipmentSpellFailure, consumableCost });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.HeroSkillRules = api;
})(typeof window === 'undefined' ? globalThis : window);
