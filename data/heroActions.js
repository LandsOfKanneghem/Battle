// Hero actions are shared with the map editor so gear changes resolve the same way.
window.equipmentAttack = function(equipment) {
  const item = equipment.rightHand;
  return item?.attack ? {...item.attack, weaponType:item.weaponType} : null;
};
const expertStrikes = {
  slashing: { id: 'slashing-strike', name: 'Рубящий удар', durationBase: 2,
    description: 'Наносит 125% урона оружия и вызывает кровотечение.', effectDescription: 'Кровотечение' },
  blunt: { id: 'crushing-strike', name: 'Сокрушающий удар', durationBase: 3,
    description: 'Сначала ослабляет щит, затем нагрудник и шлем. Повторный удар обновляет срок.',
    effectDescription: '−3 AC экипировки', armorPenalty: 3 },
  spear: { id: 'piercing-strike', name: 'Пронзающий удар',
    description: 'Игнорирует половину AC цели. Сила блока сохраняется.' },
  dagger: { id: 'backstab', name: 'Удар в спину',
    description: 'Доступен со спины или против беспомощной цели. При попадании гарантирован критический удар.' }
};

window.shieldActionRequirement = function(spell, caster) {
  const skill = window.HeroSkills.BY_ID['shield-2'].name;
  const shield = caster?.Equipment?.leftHand;
  const strength = spell.isRaiseShield && shield?.equipmentType === 'shield' && shield.requiredStr;
  return strength ? `${skill}, ${strength} STR` : skill;
};

function addExpertActions(definitions, entity, equipment, weapon) {
  const branch = window.HeroSkillRules.weaponSkills[weapon?.weaponType];
  if (expertStrikes[branch] && window.HeroSkillRules.hasRank(entity, branch, 2)) {
    const strike = expertStrikes[branch];
    const icon = weapon.svg ?? `<svg viewBox="0 0 64 64"><image href="${weapon.iconPath}" width="64" height="64"/></svg>`;
    definitions.push({ ...weapon, ...strike, target: 'enemy', requiresWeapon: true, expertAction: true, equipmentAnimation: 'melee',
      maxCooldown: 3, maxUsesPerTurn: 1, apCost: weapon.apCost + 1,
      svg: icon.replace('</svg>', '<path fill="#ffdb54" stroke="#382200" d="M52 0l3 8 9 2-7 6 1 9-6-5-8 5 2-9-7-6 9-2Z"/></svg>') });
  }
  if (!window.HeroSkillRules.hasRank(entity, 'shield', 2)) return;
  const iconPath = equipment.leftHand?.equipmentType === 'shield' ? equipment.leftHand.iconPath : 'assets/equipment/shield.png';
  const shield = { requiresShield: true, expertAction: true, magicSchool: null, isShot: false,
    maxUsesPerTurn: 1, modifiable: false, isAOE: false, aoeSize: 1, iconPath, noCrit: true };
  const icon = path => `<svg viewBox="0 0 64 64"><image href="${iconPath}" width="64" height="64"/><path d="${path}" fill="none" stroke="#fdd460" stroke-width="5"/></svg>`;
  definitions.push({
    ...shield, id: 'shield-bash', name: 'Удар щитом', abilityType: 'weapon-strike',
    description: 'Урон равен текущему AC щита. Отталкивает на 1 клетку. Расходует 1 прочность щита.',
    damageBase: 0, fixedDamage: true, baseAccuracy: 100, damageType: 'physical',
    apCost: 2, maxCooldown: 3, range: 1, minRange: 1, noLOS: false,
    target: 'enemy', isShieldBash: true, equipmentAnimation: 'melee', svg: icon('M34 32H60 M48 20L60 32 48 44')
  }, {
    ...shield, id: 'raise-shield', name: 'Поднять щит', abilityType: 'ability',
    description: 'Гарантированно блокирует первое попадание, которое можно заблокировать, до начала следующего хода.',
    apCost: 1, maxCooldown: 1, range: 0, minRange: 0, noLOS: true, durationBase: 1,
    target: 'self', isRaiseShield: true, effectDescription: '1 гарантированный блок', svg: icon('M32 30V5 M20 17L32 5 44 17')
  });
}

window.equipmentSpellDefinitions = function(template, equipment, defaults, entity) {
  const weapon = window.equipmentAttack(equipment);
  const definitions = [...(template.spells ?? defaults)];
  if (weapon) definitions.push(weapon);
  addExpertActions(definitions, entity, equipment, weapon);
  if (window.HeroSkillRules.hasRank(entity, 'fencing', 2)) definitions.push({
    ...weapon,
    id: 'disarming-strike', name: 'Обезоруживание', abilityType: 'weapon-strike', magicSchool: null, isShot: weapon?.isShot ?? false, level: undefined,
    description: 'Наносит удар оружием по врагу и обезоруживает его на 1 ход.',
    damageBase: weapon?.damageBase ?? 0, damagePerStr: weapon?.damagePerStr ?? 0, damageType: weapon?.damageType ?? 'physical', baseAccuracy: weapon?.baseAccuracy ?? 0, baseCritChance: weapon?.baseCritChance ?? 0,
    stateId: 'disarmed', durationBase: 1, durationPerInt: 0, stackable: false,
    apCost: (weapon?.apCost ?? 0) + 1, maxUsesPerTurn: 1, maxCooldown: 3,
    range: weapon?.range ?? 1, minRange: weapon?.minRange ?? 1, modifiable: weapon?.modifiable ?? false, noLOS: weapon?.noLOS ?? false, isAOE: weapon?.isAOE ?? false, aoeSize: weapon?.aoeSize ?? 1,
    target: 'enemy', canCastOnAnyCell: true, requiresWeapon: true, requiresFencing: true, isDisarmingStrike: true,
    effectDescription: 'Обезоружен', equipmentAnimation: 'melee',
    iconPath: 'assets/homm2/spells/spell-disarming-strike.png',
    svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-disarming-strike.png" width="64" height="64"/></svg>'
  });
  return definitions.map(spell => {
    if (!weapon || (!spell.isMaimingStrike && !spell.isCharge)) return spell;
    const properties = Object.fromEntries(['damagePerStr','damageType','baseAccuracy','baseCritChance','isShot','bonusDamage','weaponType'].map(key => [key,weapon[key]]));
    return {...spell,...properties,damageBase:spell.isMaimingStrike ? 0 : weapon.damageBase,
      apCost:weapon.apCost+(spell.isCharge ? 1 : 0),
      ...(spell.isMaimingStrike ? {range:weapon.range,minRange:weapon.minRange,modifiable:weapon.modifiable,rangeShape:weapon.rangeShape} : {})};
  });
};
