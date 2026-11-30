// Свет.
SPELL_SCHOOLS.light = [{
  id: 'power-hour', name: 'Час силы', abilityType: 'spell', level: 2, magicSchool: 'light',
  description: 'Все союзные существа в области вокруг заклинателя временно получают основные параметры.',
  durationBase: 2, durationPerInt: 0.025, stackable: false,
  apCost: 4, maxUsesPerTurn: 1, maxCooldown: 5,
  range: 0, minRange: 0, modifiable: false, noLOS: false, isAOE: true, aoeSize: 7,
  target: 'ally', isDiamond: true, isPowerHour: true,
  effectDescription: '+3 ALL STATS',
  svg: `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="9" fill="#ffdc36" stroke="#fff9c4" stroke-width="2"/><path d="M20 2 V7 M20 33 V38 M2 20 H7 M33 20 H38 M7 7 L11 11 M29 29 L33 33 M7 33 L11 29 M29 11 L33 7" fill="none" stroke="#fff9c4" stroke-width="3" stroke-linecap="round"/><path d="M20 12 L17 21 H22 L20 28" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>`
}, {
  id: 'light-flash', name: 'Вспышка света', abilityType: 'spell', level: 1, magicSchool: 'light',
  damageBase: 2, damagePerInt: 1, damageType: 'light',
  stackable: false,
  apCost: 3, maxUsesPerTurn: 2, maxCooldown: 0,
  range: 6, minRange: 1, modifiable: false, noLOS: true, isAOE: true, aoeSize: 1,
  target: 'enemy', canCastOnAnyCell: true,
  svg: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 1 L24 13 L35 5 L28 17 L39 20 L28 24 L35 35 L24 28 L20 39 L16 28 L5 35 L12 24 L1 20 L12 16 L5 5 L16 12 Z" fill="#ffdb62"/><path d="M20 9 L23 17 L31 20 L23 23 L20 31 L17 23 L9 20 L17 17 Z" fill="#fffbe2"/></svg>`
}];
