// Map loadouts contain only catalog IDs, never executable item data or combat durability.
((root) => {
  'use strict';
  const SkillRules = typeof module !== 'undefined' && module.exports ? require('./data/heroSkillRules.js') : root.HeroSkillRules;
  const SLOTS = Object.freeze(['head', 'boots', 'gloves', 'belt', 'chest', 'rightHand', 'leftHand', 'other1', 'other2']);
  const HEROES = Object.freeze(['wizard', 'monk', 'warrior', 'archer', 'halfling', 'druid']);
  const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const empty = () => Object.fromEntries(SLOTS.map(slot => [slot, null]));
  // Act I. Only the key travels with the equipped weapon in map data.
  const enchantments = Object.freeze({
    water: 'Оружие наносит дополнительно 2 урона Водой',
    air: 'Оружие наносит дополнительно 2 урона Воздухом',
    earth: 'Оружие наносит дополнительно 2 урона Землей',
    fire: 'Оружие наносит дополнительно 2 урона Огнем',
    poison: 'Оружие наносит дополнительно 2 урона Ядом',
    spirit: 'Оружие наносит урон по Духам',
    undead: 'Оружие наносит дополнительно 3 чистого урона по Нежити',
    strength: 'Снижает требование STR на 2',
    accuracy: 'Увеличивает точность попадания оружием на 10%'
  });
  function available(item, key) {
    return !!item?.attack && !item.enchantment && typeof key === 'string'
      && Object.hasOwn(enchantments, key) && (key !== 'strength' || item.requiredStr > 0);
  }
  function enchanted(item, key) {
    if (!available(item, key)) return item;
    const attack = { ...item.attack, enchantment: key };
    if (key === 'accuracy') attack.baseAccuracy += 10;
    return { ...item, attack, enchantment: key,
      ...(key === 'strength' ? { requiredStr: Math.max(0, item.requiredStr - 2) } : {}) };
  }
  function capacity(equipment, items) {
    return Math.max(0, Math.min(6, (items[equipment.belt]?.consumableSlots ?? 0) +
      SLOTS.reduce((sum, slot) => sum + (items[equipment[slot]]?.modifiers?.consumableSlots ?? 0), 0)));
  }
  function read(mob, items) {
    if (mob.equipment === undefined && mob.consumables === undefined) return {};
    const invalid = () => { throw new Error('Неверная экипировка героя.'); };
    if (!HEROES.includes(mob.type) || mob.team !== 'ally' || !isRecord(mob.equipment)) invalid();
    const equipment = empty();
    if (Object.keys(mob.equipment).some(slot => !SLOTS.includes(slot))) invalid();
    for (const slot of SLOTS) {
      const id = mob.equipment[slot];
      if (id === undefined || id === null) continue;
      if (typeof id !== 'string' || !Object.hasOwn(items, id)) throw new Error('Недостаточно данных для загрузки карты');
      if (items[id].consumable || !items[id].allowedSlots?.includes(slot)) invalid();
      equipment[slot] = id;
    }
    if (items[equipment.rightHand]?.hands === 2 && equipment.leftHand !== null) invalid();
    for (const slot of SLOTS) if (!SkillRules.canEquip(mob, items[equipment[slot]])) equipment[slot] = null;
    const saved = mob.consumables ?? Array(6).fill(null);
    if (!Array.isArray(saved) || saved.length !== 6) invalid();
    const count = capacity(equipment, items);
    const consumables = saved.map((id, slot) => {
      if (id === null) return null;
      if (typeof id !== 'string' || !Object.hasOwn(items, id)) throw new Error('Недостаточно данных для загрузки карты');
      if (!items[id].consumable || slot >= count) invalid();
      return id;
    });
    const key = mob.weaponEnchantment;
    if (key === undefined) return { equipment, consumables };
    if (!available(items[equipment.rightHand], key)) invalid();
    return { equipment, consumables, weaponEnchantment: key };
  }
  const api = Object.freeze({ SLOTS, HEROES, empty, capacity, read, enchantments, available, enchanted });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MapEquipment = api;
})(typeof window === 'undefined' ? globalThis : window);
