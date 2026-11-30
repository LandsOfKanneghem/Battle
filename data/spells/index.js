// Единый каталог и прежние подборки для книг и анимаций.
// Порядок и содержимое книг задаются spellPages в data/allies/*.js.
const SPELL_DEFINITIONS = Object.values(SPELL_SCHOOLS).flat();
// Усиление школы меняет параметры экземпляра, но не уровень заклинания и не общий каталог.
// Мастер и Грандмастер пока используют последнюю описанную версию — Эксперта.
window.getSpellDefinitionForCaster = function(spell, caster) {
  if (!spell?.expert || spell.abilityType !== 'spell' || spell.level === undefined
    || !window.HeroSkillRules.isHero(caster)
    || !window.HeroSkillRules.hasRank(caster, `${spell.magicSchool}-magic`, 2)) return spell;
  return { ...spell, ...spell.expert };
};
const ELEMENTAL_SHIELD_SPELLS = ['fire-shield', 'water-shield', 'earth-shield', 'air-shield'].map(id => SPELL_DEFINITIONS.find(spell => spell.id === id));
const HIDDEN_SPELLS = ['fire-cube', 'armageddon', 'deep-freeze'].map(id => SPELL_DEFINITIONS.find(spell => spell.id === id));
const WIZARD_SPELLS = ['fire-shot', 'torch', 'fire-shield', 'water-shield', 'earth-shield', 'air-shield', 'stone-skin', 'haste', 'slow', 'liquid-membrane', 'rain', 'wind-rose', 'dead-weight', 'burning-hands', 'ice-arrow', 'sparks', 'sky-shot', 'reckless', 'lake-spirit'].map(id => SPELL_DEFINITIONS.find(spell => spell.id === id));
// Сохраняем отдельные экземпляры прежних общих записей монаха.
const MONK_SPELLS = ['fire-cube', 'heal-harm', 'light-flash', 'haste', 'weakness-vigor', 'sprint'].map(id => {
  const spell = SPELL_DEFINITIONS.find(spell => spell.id === id);
  return ['fire-cube', 'haste'].includes(id) ? { ...spell } : spell;
});
