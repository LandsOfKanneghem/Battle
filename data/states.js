// Данные состояний и справочник по их идентификаторам.
const SPEED = {
  id: 'speed', name: 'Скорость', mpBonus: 2, initiativeBonus: 3,
  description: '+2 MP, +3 инициативы', duration: 0, casterName: '', suppressed: false,
  overrides: ['slowness'], neutralizes: [], blocks: [], permanent: false, innate: false,
  icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M14 13 H25 V27 L32 29 V35 H10 V28 L14 25 Z" fill="#a97544" stroke="#e4c894"/><path d="M14 18 L2 11 L5 23 L13 26 M13 20 L4 16" fill="#d5edf6" stroke="#829ea9"/><path d="M31 22 V5 M25 11 L31 5 L37 11" fill="none" stroke="#74ef9e" stroke-width="3"/></svg>`
};
const SLOWNESS = {
  id: 'slowness', name: 'Медлительность', mpBonus: -2, initiativeBonus: -3,
  description: '−2 MP, −3 инициативы', duration: 0, casterName: '', suppressed: false,
  overrides: ['speed'], neutralizes: [], blocks: [], permanent: false, innate: false,
  icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M7 10 H21 V27 L29 30 V36 H4 V28 L7 25 Z" fill="#956637" stroke="#dfba7a"/><path d="M32 4 V23 M26 17 L32 23 L38 17" fill="none" stroke="#ff7474" stroke-width="3"/></svg>`
};
const FREEZE = {
  id: 'freeze', name: 'Заморозка', mpBonus: 0, initiativeBonus: 0,
  description: 'Пропуск хода, иммунитет к урону, запрет перемещения', duration: 2, casterName: '', suppressed: false,
  overrides: [], neutralizes: ['burning'], blocks: [], permanent: false, innate: false,
  icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><g stroke="#a4eaff" stroke-width="2.5" stroke-linecap="round" fill="none"><path d="M20 3 V37 M5 11 L35 29 M5 29 L35 11 M14 7 L20 13 L26 7 M14 33 L20 27 L26 33 M6 18 L13 16 L12 9 M28 31 L27 24 L34 22 M6 22 L13 24 L12 31 M28 9 L27 16 L34 18"/></g><circle cx="20" cy="20" r="3" fill="#effdff"/></svg>`
};
const BURNING = {
  id: 'burning', name: 'Горение', mpBonus: 0, initiativeBonus: 0, tickDamage: 1, damageType: 'fire',
  description: '1 урон огнём в начале хода', duration: 2, casterName: '', suppressed: false,
  overrides: [], neutralizes: ['freeze', 'wet', 'chill'], blocks: [], permanent: false, innate: false,
  icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 2 Q24 14 32 17 Q40 29 28 36 Q10 43 6 29 Q3 20 13 12 L12 24 Q22 19 20 2" fill="#f65a25"/><path d="M22 17 Q35 34 21 35 Q11 34 15 25 L19 28 Z" fill="#ffdc36"/></svg>`
};
const WET = {
  id: 'wet', name: 'Влага', mpBonus: 0, initiativeBonus: 0,
  description: '+1 сопротивление огню, −1 сопротивление воде', duration: 3, casterName: '', suppressed: false,
  // Общий расчёт характеристик учитывает модификаторы до поглощения урона ES.
  modifiers: { resistances: { fire: 1, water: -1 } },
  overrides: [], neutralizes: ['burning'], blocks: [], permanent: false, innate: false,
  icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3 Q5 22 8 29 Q12 39 22 37 Q35 35 32 24 Q29 16 20 3 Z" fill="#2a7fff" stroke="#a0d4ff" stroke-width="2"/><path d="M13 26 Q11 32 19 33" fill="none" stroke="#d0f4ff" stroke-width="2" stroke-linecap="round"/></svg>`
};
const HEAVY = {
  id: 'heavy', name: 'Тяжесть', mpBonus: 0, initiativeBonus: 0,
  description: 'Цель нельзя двигать, цель не может использовать любые формы прыжков, левитации и полета. При этом цель может телепортироваться и быть телепортирована, а также перемещаться под землей.', duration: 2, casterName: '', suppressed: false,
  overrides: ['light', 'levitation', 'flight', 'polymorph-bat'], neutralizes: [], blocks: [], permanent: false, innate: false,
  icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M15 14 V10 Q15 4 20 4 Q25 4 25 10 V14" fill="none" stroke="#c5c9ce" stroke-width="4"/><path d="M11 14 H29 L35 35 H5 Z" fill="#57616e" stroke="#bbc4cf" stroke-width="2"/><path d="M20 18 V29 M15 24 L20 29 L25 24" fill="none" stroke="#e5e9ef" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`
};
const LIGHT = {
  id: 'light', name: 'Невесомость', duration: 2, mpBonus: 0, initiativeBonus: 0,
  description: 'Временно снимает Тяжесть (перекрывает).', casterName: '', suppressed: false,
  overrides: ['heavy'], neutralizes: [], blocks: [], permanent: false, innate: false,
  icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 4 Q24 10 30 12 Q38 16 34 24 Q30 32 20 34 Q10 32 6 24 Q2 16 10 12 Q16 10 20 4 Z" fill="#d5edf6" stroke="#829ea9" stroke-width="2"/><path d="M14 20 Q20 16 26 20" fill="none" stroke="#fff" stroke-width="2"/></svg>`
};
const CHILL = {
  id: 'chill', name: 'Охлаждение', stackable: true, mpBonus: 0, initiativeBonus: 0,
  description: `0-1 стаков: без эффекта
2-3 стака: -1 ОД
4-5 стаков: -1 ОД, -1 ОП
6-7 стаков: -2 ОД, -1 ОП
8-9 стаков: -2 ОД, -1 ОП, +1 ОД к стоимости действий (ударов, заклинаний, маневров, использования расходников)
10 стаков: Заморозка на 2 хода, все стаки Охлаждения спадают`,
  duration: 2, casterName: '', suppressed: false,
  overrides: [], neutralizes: [], blocks: [], permanent: false, innate: false,
  icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><g fill="none" stroke="#def7ff" stroke-width="2" stroke-linecap="round"><path d="M20 5 V35 M7 12 L33 28 M7 28 L33 12 M15 8 L20 13 L25 8 M15 32 L20 27 L25 32 M9 18 L14 17 L13 11 M27 29 L26 23 L32 22 M9 22 L14 23 L13 29 M27 11 L26 17 L32 18"/></g><circle cx="20" cy="20" r="3" fill="#bfe8ff"/></svg>`
};
const ADRENALINE = {
  id: 'adrenaline', name: 'Адреналин', duration: 2, apBonus: 2, evaBonus: 10, mpBonus: 0, initiativeBonus: 0,
  description: '+2 ОД, +10% уклонения, иммунитет к Слабости и Истощению. После окончания действия на цель накладывается Адреналиновый откат на 1 ход.', casterName: '', suppressed: false,
  overrides: ['weakness', 'exhaustion'], neutralizes: [], blocks: [], permanent: false, innate: false,
  icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 36 Q0 23 4 12 Q10 1 20 10 Q30 1 36 12 Q40 23 20 36 Z" fill="#d84458" stroke="#ffb2b6" stroke-width="2"/><path d="M23 7 L13 22 H21 L17 34 L29 17 H22 Z" fill="#fff2a3"/></svg>`
};
const ADRENALINE_CRASH = {
  id: 'adrenaline-crash', name: 'Адреналиновый откат', duration: 1, apBonus: -2, accuracyBonus: -10, sfcBonus: 10, mpBonus: 0, initiativeBonus: 0,
  description: '-2 ОД, -10% к точности, +10% к провалу заклинания. Иммунитет к Адреналину.', casterName: '', suppressed: false,
  overrides: [], neutralizes: [], blocks: [], permanent: false, innate: false, unremovable: true,
  icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 36 Q0 23 4 12 Q10 1 20 10 Q30 1 36 12 Q40 23 20 36 Z" fill="#665477" stroke="#b9a9cb" stroke-width="2"/><path d="M20 10 V29 M13 22 L20 29 L27 22" fill="none" stroke="#ded3eb" stroke-width="3"/></svg>`
};
const WEAKNESS = {
  id: 'weakness', name: 'Слабость', duration: 2, accuracyBonus: -30, mpBonus: 0, initiativeBonus: 0,
  description: 'Точность уменьшается на 30%, урон от атак и умений уменьшается на 20%.', casterName: '', suppressed: false,
  overrides: [], neutralizes: [], blocks: [], permanent: false, innate: false,
  icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16" fill="#626f63" stroke="#b5c0b1" stroke-width="2"/><path d="M20 8 V31 M11 22 L20 31 L29 22" fill="none" stroke="#e5e8d7" stroke-width="3" stroke-linecap="round"/></svg>`
};
const EXHAUSTION = {
  id: 'exhaustion', name: 'Истощение', duration: 2, sfcBonus: 30, mpBonus: 0, initiativeBonus: 0,
  description: 'Шанс провала заклинания увеличивается на 30%, урон от заклинаний уменьшается на 20%.', casterName: '', suppressed: false,
  overrides: [], neutralizes: [], blocks: [], permanent: false, innate: false,
  icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="11" r="6" fill="#9ca6b4" stroke="#d5dce6"/><path d="M8 35 L11 24 Q20 16 29 24 L32 35 M12 24 L7 30 M28 24 L33 30" fill="none" stroke="#9ca6b4" stroke-width="4" stroke-linecap="round"/><path d="M16 12 H18 M22 12 H24 M17 16 H23" stroke="#455265" stroke-width="1.5" stroke-linecap="round"/></svg>`
};
const VIGOR = {
  id: 'vigor', name: 'Бодрость', duration: 2, mpBonus: 0, initiativeBonus: 0,
  description: 'Иммунитет к Слабости', casterName: '', suppressed: false,
  overrides: ['weakness'], neutralizes: [], blocks: [], permanent: false, innate: false,
  icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16" fill="#3e8768" stroke="#a5f1bd" stroke-width="2"/><path d="M20 31 V9 M11 18 L20 9 L29 18" fill="none" stroke="#e7ffce" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`
};
const BLEEDING = {
  id: 'bleeding', name: 'Кровотечение', duration: 2, mpBonus: 0, initiativeBonus: 0,
  description: '2 урона в начале хода (не блокируется)', casterName: '', suppressed: false,
  overrides: [], neutralizes: [], blocks: [], permanent: false, innate: false, stackable: true,
  icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3 Q5 22 7 29 Q10 38 20 38 Q32 38 34 28 Q35 21 20 3 Z" fill="#c93650" stroke="#ffadb6" stroke-width="2"/><path d="M12 26 Q10 32 18 33" fill="none" stroke="#ffe1e5" stroke-width="2" stroke-linecap="round"/></svg>`
};
const WATER_ENTITY = {
  id: 'water-entity', name: 'Водяная сущность',
  description: 'Иммунитет к урону водой. Иммунитет к Влаге, Охлаждению и Горению.',
  duration: 0, mpBonus: 0, initiativeBonus: 0,
  permanent: true, unremovable: true,
  overrides: [], neutralizes: [], blocks: ['wet', 'chill', 'burning'],
  casterName: '', suppressed: false,
  icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3 Q5 22 8 29 Q12 39 22 37 Q35 35 32 24 Q29 16 20 3 Z" fill="#2a7fff" stroke="#a0d4ff" stroke-width="2"/><path d="M13 26 Q11 32 19 33" fill="none" stroke="#d0f4ff" stroke-width="2" stroke-linecap="round"/></svg>`
};
const LEVITATION = {
  id: 'levitation', name: 'Левитация', duration: 0, mpBonus: 0, initiativeBonus: 0,
  description: 'Цель может преодолевать водные преграды, но не может заканчивать на них ход. Стоимость движения по водным преградам 1 ОП.',
  casterName: '', suppressed: false, overrides: [], neutralizes: [], blocks: [], permanent: false, innate: false,
  icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 6 Q22 14 26 16 Q34 20 30 28 Q26 36 20 36 Q14 36 10 28 Q6 20 14 16 Q18 14 20 6 Z" fill="#d5edf6" stroke="#829ea9" stroke-width="2"/><path d="M12 30 Q16 26 20 30 M20 30 Q24 26 28 30" fill="none" stroke="#a0d4ff" stroke-width="2"/></svg>`
};
const FLIGHT = {
  id: 'flight', name: 'Полёт', duration: 0, mpBonus: 0, initiativeBonus: 0,
  description: 'Позволяет пересекать воду за 1 ОП и пролетать над существами и объектами. Остановка возможна только на свободной клетке суши. Стены, пустота и границы карты непроходимы.',
  casterName: '', suppressed: false, overrides: [], neutralizes: [], blocks: [],
  permanent: true, unremovable: true,
  iconPath: 'assets/homm2/states/state-flight.png?v=20261207-angel-wings',
  icon: '<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/states/state-flight.png?v=20261207-angel-wings" width="64" height="64"/></svg>'
};
const POLYMORPH_BAT = {
  id: 'polymorph-bat', name: 'Полиморф - Летучая мышь', duration: 0,
  description: 'Цель в любой момент может превратиться в летучую мышь.',
  mpBonus: 0, initiativeBonus: 0, casterName: '', suppressed: false,
  overrides: [], neutralizes: [], blocks: [], permanent: true, unremovable: true,
  iconPath: 'assets/homm2/states/state-polymorph-bat.png',
  icon: '<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/states/state-polymorph-bat.png" width="64" height="64"/></svg>'
};
const OLD_AGE = {
  id: 'old-age', name: 'Старость', duration: 2, mpBonus: 0, initiativeBonus: 0,
  description: 'Понижает все базовые характеристики живого существа на 2 ед.',
  modifiers: { end: -2, str: -2, att: -2, int: -2, wis: -2, cha: -2, luc: -2 },
  casterName: '', suppressed: false, overrides: [], neutralizes: [], blocks: [], permanent: false, innate: false,
  icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M12 3 H28 V7 H12 Z M12 37 H28 V33 H12 Z" fill="#8a6f4a"/><path d="M13 7 H27 L27 14 Q27 18 20 20 Q13 18 13 14 Z M13 33 H27 L27 26 Q27 22 20 20 Q13 22 13 26 Z" fill="#d5b98a" stroke="#8a6f4a" stroke-width="1.5"/><path d="M20 20 V26 M20 20 V14" stroke="#8a6f4a" stroke-width="1.5"/></svg>`
};
const SHARP_SHELL = {
  id: 'sharp-shell', name: 'Острый панцирь', duration: 0, mpBonus: 0, initiativeBonus: 0,
  description: 'При попадании оружием ближнего боя владелец отражает 3 единицы физического урона, даже если защита полностью поглотила урон удара.',
  casterName: '', suppressed: false, overrides: [], neutralizes: [], blocks: [],
  permanent: true, unremovable: true, innate: false,
  icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M5 31 Q5 14 20 14 Q35 14 35 31 Z" fill="#9c562b" stroke="#3b261c" stroke-width="2"/><path d="M9 21 L8 10 L16 18 M17 16 L20 3 L24 17 M27 19 L33 9 L32 25" fill="#ffe4a4" stroke="#ad7633" stroke-width="1.5"/></svg>`
};
const INVISIBILITY = {
  id: 'invisibility', name: 'Невидимость', duration: 2, mpBonus: 0, initiativeBonus: 0,
  description: 'Цель становится невидимой для своих врагов. Использование умений и заклинаний не снимает невидимость.',
  casterName: '', suppressed: false, overrides: [], neutralizes: [], blocks: [],
  permanent: false, innate: false,
  icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" fill="#101020"/><path d="M16 6 H24 V14 H28 V23 H25 V34 H21 V26 H19 V34 H15 V23 H12 V14 H16 Z" fill="#343951" stroke="#9ba7d5" stroke-width="1.5" stroke-dasharray="3 3"/><path d="M18 10 H20 M22 10 H24" stroke="#c8d9ff" stroke-width="2"/></svg>`
};
const SHADOW_INVISIBILITY = {
  ...INVISIBILITY,
  id: 'shadow-invisibility', name: 'Теневая невидимость', duration: Infinity,
  description: 'Цель невидима для врагов при яркости клетки ниже 100%. При яркости 100% и выше становится видимой, сохраняя состояние. Умения и заклинания не снимают невидимость. Длительность не ограничена.',
  iconPath: 'assets/homm2/spells/spell-turn-invisible.png'
};
const PHOTOPHOBIA = {
  id: 'photophobia', name: 'Светобоязнь', duration: 0, mpBonus: 0, initiativeBonus: 0,
  description: 'Существо получает в 1,5 раза больше урона от Света.',
  casterName: '', suppressed: false, overrides: [], neutralizes: [], blocks: [],
  permanent: true, unremovable: true, innate: false,
  iconPath: 'assets/homm2/spells/spell-light-flash.png',
  icon: '<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-light-flash.png" width="64" height="64"/></svg>'
};
const WEAK_POISON = {
  id: 'weak-poison', name: 'Слабый яд', duration: 3, stackable: false,
  tickDamage: 2, damageType: 'poison', mpBonus: 0, initiativeBonus: 0,
  description: '2 урона ядом в начале хода. Любое лечение снимает яд.',
  casterName: '', suppressed: false, overrides: [], neutralizes: [], blocks: [], permanent: false, innate: false,
  icon: '<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/states/state-weak-poison.png" width="64" height="64"/></svg>'
};
const DISARMED = {
  id: 'disarmed', name: 'Обезоружен', duration: 1, stackable: false, mpBonus: 0, initiativeBonus: 0,
  iconPath: 'assets/homm2/spells/spell-disarming-strike.png',
  description: 'Цель не может использовать надетое оружие и приёмы от него. Не влияет на врождённые атаки.',
  casterName: '', suppressed: false, overrides: [], neutralizes: [], blocks: [], permanent: false, innate: false,
  icon: '<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-disarming-strike.png" width="64" height="64"/></svg>'
};
const MAIMED = {
  id: 'maimed', name: 'Увечье', duration: 2, stackable: false, mpBonus: -2, initiativeBonus: 0,
  description: '-2 MP', casterName: '', suppressed: false,
  overrides: [], neutralizes: [], blocks: [], permanent: false, innate: false,
  icon: '<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/states/state-maimed.png" width="64" height="64"/></svg>'
};
const FEAR = {
  id: 'fear', name: 'Страх', description: 'Цель тратит ОП, чтобы максимально удалиться от источника Страха, и пропускает остальные действия. После окончания восстанавливает 40% + CHA% максимальных ОВ.',
  duration: 1, tickOnTargetTurn: true, stackable: false, mpBonus: 0, initiativeBonus: 0,
  casterName: '', suppressed: false, overrides: [], neutralizes: [], blocks: [], permanent: false, innate: false,
  icon: '<svg viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" fill="#000"/><path d="M10 10Q20 1 30 10L32 25Q29 36 20 37Q11 36 8 25Z" fill="#6d617e"/><ellipse cx="14" cy="16" rx="4" ry="5" fill="#fff"/><ellipse cx="26" cy="16" rx="4" ry="5" fill="#fff"/><ellipse cx="20" cy="28" rx="5" ry="7" fill="#150c22"/></svg>'
};
const stateTypes = new Map([[POLYMORPH_BAT.id, POLYMORPH_BAT], [FEAR.id, FEAR], [PHOTOPHOBIA.id, PHOTOPHOBIA], [SHADOW_INVISIBILITY.id, SHADOW_INVISIBILITY], [FLIGHT.id, FLIGHT], [DISARMED.id, DISARMED], [MAIMED.id, MAIMED], [WEAK_POISON.id, WEAK_POISON], [INVISIBILITY.id, INVISIBILITY], [SHARP_SHELL.id, SHARP_SHELL], [OLD_AGE.id, OLD_AGE], [LEVITATION.id, LEVITATION], [WATER_ENTITY.id, WATER_ENTITY], [SPEED.id, SPEED], [SLOWNESS.id, SLOWNESS], [FREEZE.id, FREEZE], [BURNING.id, BURNING], [WET.id, WET], [HEAVY.id, HEAVY], [LIGHT.id, LIGHT], [CHILL.id, CHILL], [ADRENALINE.id, ADRENALINE], [ADRENALINE_CRASH.id, ADRENALINE_CRASH], [WEAKNESS.id, WEAKNESS], [EXHAUSTION.id, EXHAUSTION], [VIGOR.id, VIGOR], [BLEEDING.id, BLEEDING]]);

stateTypes.set('amorphous', {
  id: 'amorphous', name: 'Бесформенная сущность', description: 'Существо не получает физический урон от атак оружием. Стихийный урон по-прежнему действует.',
  permanent: true, innate: true, unremovable: true, duration: 0, mpBonus: 0, initiativeBonus: 0,
  overrides: [], neutralizes: [], blocks: [],
  icon: '<svg viewBox="0 0 64 64"><image href="assets/homm2/states/state-amorphous.png" width="64" height="64"/></svg>'
});

stateTypes.set('fire-entity', {
  id: 'fire-entity', name: 'Огненная сущность', description: 'Иммунитет к урону огнём.',
  permanent: true, innate: true, unremovable: true, duration: 0, mpBonus: 0, initiativeBonus: 0,
  overrides: [], neutralizes: [], blocks: [],
  icon: '<svg viewBox="0 0 64 64"><image href="assets/homm2/portraits/portrait-ifrit.png" width="64" height="64"/></svg>'
});
stateTypes.set('corrosive-gel', {
  id: 'corrosive-gel', name: 'Липкий гель', permanent: true, innate: true, unremovable: true,
  description: 'При попадании по кубу оружием ближнего боя враг теряет 1 ОД на 2 хода. Эффект складывается и снимается при гибели куба.',
  duration: 0, mpBonus: 0, initiativeBonus: 0, overrides: [], neutralizes: [], blocks: [],
  icon: '<svg viewBox="0 0 64 64"><image href="assets/homm2/states/state-sticky-gel.png" width="64" height="64"/></svg>'
});
stateTypes.set('corrosion', {
  id: 'corrosion', name: 'Налипание', stackable: true, tickOnTargetTurn: true,
  description: '−1 ОД до окончания эффекта или гибели куба.',
  duration: 2, apBonus: -1, mpBonus: 0, initiativeBonus: 0, overrides: [], neutralizes: [], blocks: [],
  icon: '<svg viewBox="0 0 64 64"><image href="assets/homm2/states/state-sticky-gel.png" width="64" height="64"/></svg>'
});
stateTypes.set('disease', {
  description: 'Цель восстанавливает лишь 25% ОЗ от лечения.',
  id: 'disease', name: 'Болезнь', stackable: false, mpBonus: 0, initiativeBonus: 0,
  overrides: [], neutralizes: [], blocks: [],
  icon: '<svg viewBox="0 0 64 64"><image href="assets/homm2/states/state-disease.png" width="64" height="64"/></svg>'
});
stateTypes.set('icebound', {
  id: 'icebound', name: 'Примерзание', blocksMovement: true,
  description: 'Цель не может тратить ОП, перемещаться или быть перемещённой, пока стоит на Ледяной поверхности.',
  duration: 1, mpBonus: 0, initiativeBonus: 0, suppressed: false, overrides: [], neutralizes: [], blocks: [],
  icon: '<svg viewBox="0 0 64 64"><image href="assets/homm2/spells/spell-frozen-ground.png" width="64" height="64"/></svg>'
});

stateTypes.set('rooted', {
  id: 'rooted', name: 'Путы', permanent: true, unremovable: true, blocksMovement: true,
  description: 'Цель не может тратить ОП, перемещаться или быть перемещённой.',
  duration: 0, mpBonus: 0, initiativeBonus: 0, suppressed: false, overrides: [], neutralizes: [], blocks: [],
  icon: '<svg viewBox="0 0 64 64"><image href="assets/homm2/states/state-rooted.png" width="64" height="64"/></svg>'
});

stateTypes.set('undead', {
  id: 'undead', name: 'Нежить', permanent: true, innate: true, unremovable: true, duration: 0,
  description: 'Заклинания лечения не восстанавливают ОЗ. Иммунитет к яду. Иммунитет к: Слабости, Бодрости, Истощению, Адреналину, Кровотечению, Болезни, Старости.',
  mpBonus: 0, initiativeBonus: 0, overrides: [], neutralizes: [],
  damageImmunities: ['poison'],
  blocks: ['weakness', 'vigor', 'exhaustion', 'adrenaline', 'bleeding', 'disease', 'old-age'],
  iconPath: 'assets/homm2/portraits/portrait-skeleton.png',
  icon: '<svg viewBox="0 0 64 64"><image href="assets/homm2/portraits/portrait-skeleton.png" width="64" height="64"/></svg>'
});

stateTypes.set('spirit', {
  id: 'spirit', name: 'Дух', permanent: true, innate: true, unremovable: true, duration: 0,
  description: 'Существо не имеет Очков Воли. Заклинания, отнимающие Очки Воли, отнимают у Духов эквивалентное количество Очков Здоровья. Иммунитет к любым источникам урона, кроме Света, Тьмы и Разума. Иммунитет к любым состояниям (искл.: состояния, источником которых является сам Дух).',
  mpBonus: 0, initiativeBonus: 0, overrides: [], neutralizes: [], blocks: [],
  iconPath: 'assets/homm2/states/state-spirit.png',
  icon: '<svg viewBox="0 0 64 64"><image href="assets/homm2/states/state-spirit.png" width="64" height="64"/></svg>'
});

stateTypes.set('surrounded', {
  id: 'surrounded', name: 'Окружен', positional: true, evaBonus: -20,
  description: '−20% к уклонению, если перед целью и за её спиной стоит по врагу. Штраф за шаг в сторону составляет 2 ОП.',
  overrides: [], neutralizes: [], blocks: [],
  icon: '<svg viewBox="0 0 64 64"><image href="assets/homm2/states/state-surrounded.png" width="64" height="64"/></svg>'
});

stateTypes.set('all-around-vision', {
  id: 'all-around-vision', name: 'Круговой обзор', permanent: true, innate: true, duration: 0,
  description: 'Защищает от атак со спины и затрудняет обход со всех четырёх сторон. Не действует при беспомощности. Иммунитет к Окружению.',
  mpBonus: 0, initiativeBonus: 0, overrides: [], neutralizes: [], blocks: ['surrounded'],
  iconPath: 'assets/homm2/states/state-all-around-vision.png?v=2',
  icon: '<svg viewBox="0 0 64 64"><image href="assets/homm2/states/state-all-around-vision.png?v=2" width="64" height="64"/></svg>'
});

stateTypes.set('petrification', {
  id: 'petrification', name: 'Окаменение', description: 'Пропускает ход. Снимается заклинанием «Камень в плоть».',
  duration: 1, mpBonus: 0, initiativeBonus: 0, overrides: [], neutralizes: [], blocks: [],
  icon: '<svg viewBox="0 0 32 32"><path fill="#aca6ab" stroke="#483f48" d="M11 3L20 2L23 10L20 15L27 19L28 29H4L5 19L12 15L9 10Z"/><path stroke="#514b57" fill="none" d="M18 3L14 9L18 11L13 16M19 18L15 22L20 25L17 29"/></svg>'
});

// Сон отсчитывается по личным ходам цели.
stateTypes.set('sleep', {
  id:'sleep', name:'Сон', tickOnTargetTurn:true, description:'Пропускает ход. Потеря ОЗ или помощь союзника пробуждает цель. При пробуждении восстанавливает 30% + CHA% максимальных ОВ.',
  duration:1, mpBonus:0, initiativeBonus:0, overrides:[], neutralizes:[], blocks:[],
  icon:'<svg viewBox="0 0 32 32"><path fill="#d9daff" d="M21 3A14 14 0 1 0 29 23 14 14 0 0 1 21 3Z"/></svg>'
});

// Дополнительные связи, заданные специальными правилами боя, а не массивами overrides/blocks.
const STATE_INTERACTION_NOTES = {
  rooted: ['Путы действуют, пока цель в Паутине или поглощена кубом. Огонь уничтожает Паутину.'],
  disarmed: ['Запрещает атаки надетым оружием, Рывок, Калечащий удар и Обезоруживание. Смена оружия не снимает запрет.',
    'Приостанавливает эффекты Фехтования. Не блокирует врождённые атаки и заклинания.'],
  adrenaline: [
    'Не позволяет накладывать временные Слабость и Истощение. При наложении снимает их временные варианты, а перманентные — только подавляет.',
    'После окончания создаёт Адреналиновый откат на 1 ход.',
    'Нельзя наложить при активном Адреналиновом откате.'
  ],
  'adrenaline-crash': [
    'Возникает после окончания Адреналина.',
    'Не позволяет наложить Адреналин.'
  ],
  vigor: [
    'Не позволяет накладывать временную Слабость. При наложении снимает временную Слабость, а перманентную — только подавляет.'
  ],
  weakness: ['Адреналин и Бодрость снимают временную Слабость, но только подавляют перманентную. Пока бафф активен, временная Слабость не накладывается.'],
  exhaustion: ['Адреналин снимает временное Истощение, но только подавляет перманентное. Пока Адреналин активен, временное Истощение не накладывается.'],
  freeze: ['Защищает от урона Горения, Кровотечения, Слабого яда и отражения Острого панциря.',
    'При нейтрализации Заморозка защищает от урона текущего удара.'],
  burning: ['Заморозка защищает от тиков урона.'],
  heavy: ['Подавляет Левитацию, Полёт и Полиморф - Летучая мышь, но не снимает их. После снятия Тяжести они возобновляются, если ещё действуют.',
    'Блокирует притягивание языком и отталкивание, но не телепортацию.'],
  'polymorph-bat': ['Перманентное неснимаемое состояние. Под Тяжестью временно не действует; после её снятия полёт возобновляется.',
    'Позволяет пролетать над водой, существами и объектами. Остановка — только на свободной суше. Стены и границы карты непроходимы.',
    'Под Тяжестью превращение и облик мыши сохраняются; запрещён только перелёт препятствий и воды.'],
  flight: ['Постоянное неснимаемое состояние. Под Тяжестью временно не действует, как Левитация.'],
  levitation: ['Под Тяжестью не действует, но её длительность продолжает отсчитываться.',
    'Если Невесомость перекрыла Тяжесть, Левитация снова действует.'],
  light: ['Нельзя наложить, если Тяжесть неснимаемая.', 'Перекрывая Тяжесть, позволяет снова использовать Прыжок и Левитацию.'],
  bleeding: ['Заморозка защищает от тиков урона.', 'Исцелить/ранить снимает один последний наложенный стак Кровотечения с союзника.'],
  'weak-poison': ['Заморозка защищает от тиков урона.', 'Любое лечение снимает Слабый яд, даже при полном здоровье.'],
  'sharp-shell': ['Под Заморозкой не отражает урон: входящий урон полностью блокируется.', 'Заморозка атакующего защищает его от отражённого урона.'],
  invisibility: ['Горение, Кровотечение и Слабый яд продолжают наносить урон, не снимая Невидимость.'],
  'shadow-invisibility': ['Свет факелов, в том числе магического Факела, делает цель видимой без снятия состояния. В темноте невидимость восстанавливается.',
    'Горение, Кровотечение и Слабый яд продолжают наносить урон, не снимая состояние.'],
  photophobia: ['Перманентное неснимаемое состояние.',
    'Уязвимость к Свету действует при любом освещении: урон после сопротивления усиливается в 1,5 раза с округлением вниз, затем поглощается ES.'],
  maimed: ['Штраф ОП складывается со штрафом Медлительности.'],
  slowness: ['Штраф ОП складывается со штрафом Увечья.']
};

window.getStateInteractionNotes = function(id) {
  const state = stateTypes.get(id);
  if (!state) return [];
  const notes = [], names = ids => ids.map(key => `«${stateTypes.get(key)?.name ?? key}»`).join(', ');
  const reverse = field => [...stateTypes.values()].filter(other => other.id !== id && (other[field] ?? []).includes(id)).map(other => other.id);
  const mutual = (state.overrides ?? []).filter(key => stateTypes.get(key)?.overrides.includes(id));
  if (mutual.length) notes.push(`Взаимное перекрытие с ${names(mutual)}: действует последнее успешно наложенное состояние.`);
  const overrides = (state.overrides ?? []).filter(key => !mutual.includes(key));
  if (overrides.length) notes.push(`Перекрывает: ${names(overrides)}.`);
  const overriddenBy = reverse('overrides').filter(key => !mutual.includes(key));
  if (overriddenBy.length) notes.push(`Перекрывается: ${names(overriddenBy)}.`);
  const neutralizes = (state.neutralizes ?? []).filter(key => !stateTypes.get(key)?.stackable);
  for (const key of state.neutralizes ?? []) {
    if (stateTypes.get(key)?.stackable) notes.push(`Снимает один последний стак состояния ${names([key])}. Само при этом не появляется.`);
  }
  if (neutralizes.length) notes.push(`При наложении снимает ${names(neutralizes)}; само при этом не появляется.`);
  const removedBy = reverse('neutralizes');
  if (removedBy.length && state.stackable) notes.push(`При наложении ${names(removedBy)} снимается только последний стак. Новое состояние не появляется.`);
  else if (removedBy.length) notes.push(`Снимается при наложении ${names(removedBy)}; новое состояние при этом не появляется.`);
  if (state.blocks?.length) notes.push(`Не позволяет наложить: ${names(state.blocks)}.`);
  const blockedBy = reverse('blocks');
  if (blockedBy.length) notes.push(`Нельзя наложить, пока активно: ${names(blockedBy)}.`);
  notes.push(...(STATE_INTERACTION_NOTES[id] ?? []));
  return [...new Set(notes.length ? notes : ['Особых взаимодействий с другими состояниями нет.'])];
};

for (const [id, name, description, art] of [
  ['feeblemind', 'Слабоумие', '−3 INT.', 'feeblemind'],
  ['silence-mark', 'Метка Молчания', 'После двух заклинаний наступает Молчание на 2 хода.', 'silence-mark'],
  ['silence', 'Молчание', 'Нельзя использовать заклинания.', 'silence-mark'],
  ['second-wind', 'Второе дыхание', 'Штрафы Слабости и Истощения временно не действуют.', 'second-wind']
]) {
  const iconPath = 'assets/homm2/spells/spell-' + art + '.png';
  stateTypes.set(id, { id, name, description, iconPath, duration: 0, mpBonus: 0, initiativeBonus: 0,
    overrides: id === 'second-wind' ? ['weakness', 'exhaustion'] : [], neutralizes: [], blocks: [],
    icon: `<svg viewBox="0 0 64 64"><image href="${iconPath}" width="64" height="64"/></svg>` });
}
