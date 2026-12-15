window.EQUIPMENT_ITEMS = {};
window.STARTER_BACKPACK_IDS = ["patched-cap", "apprentice-hood", "padded-coif", "leather-cap", "iron-kettle-helm", "worn-shoes", "ankle-boots", "adventurer-boots", "wrapped-shoes", "fur-boots", "fingerless-gloves", "cloth-gloves", "work-gloves", "padded-mitts", "reinforced-gloves", "worn-belt", "rope-belt", "broad-belt", "utility-belt", "hunter-belt", "patched-tunic", "quilted-gambeson", "leather-vest", "apprentice-robe", "short-chainmail", "iron-dagger", "worn-shortsword", "woodcutter-axe", "simple-sling", "shortbow", "wood-buckler", "wicker-shield", "plank-shield", "hide-shield", "iron-rim-shield", "copper-ring", "wood-beads", "green-stone-ring", "bone-pendant", "cloth-charm", "patched-cloak", "copper-brooch", "green-cape", "brass-medallion", "blue-pebble-ring"];
window.STARTER_BACKPACK_IDS.push("sun-amulet", "wind-ring", "potion-holder", "toxic-dagger", "ember-sword", "frost-bow", "earth-sling", "healing-potion", "healing-potion", "healing-potion", "healing-potion", "healing-potion");
window.STARTER_BACKPACK_IDS.push("dawn-crown","star-robe","dragon-scale-armor","windwalker-boots","scarlet-grasp","noon-blade","moon-hunter-bow","lion-shield","ancient-root-ring","moon-seal","antidote","antidote","antidote","antidote","antidote","bandages","bandages","bandages","bandages","bandages","volatile-mixture","volatile-mixture","volatile-mixture","volatile-mixture","volatile-mixture");
window.STARTER_BACKPACK_IDS.push('wooden-club','thunder-club','iron-greatsword','dawn-greatsword','iron-greataxe','ember-greataxe','iron-spear','frost-spear','throwing-darts','venom-darts');
window.STARTER_BACKPACK_IDS.push('torch','torch','torch','torch','torch');
// Экипировка копируется на каждый бой; предмет брони и источник AC — один объект.
window.EQUIPMENT_SLOTS = Object.freeze({head:'Голова',boots:'Обувь',gloves:'Перчатки',belt:'Пояс',chest:'Нагрудник',rightHand:'Правая рука',leftHand:'Левая рука',other1:'Прочее 1',other2:'Прочее 2'});
window.createEquipment = function(definition = {}) {
  return Object.fromEntries(Object.keys(window.EQUIPMENT_SLOTS).map(slot => {
    const source = definition?.[slot];
    if (!source) return [slot,null];
    const item = {...source};
    if (item.attack) item.attack = {...item.attack, ...(item.attack.bonusDamage ? {bonusDamage:item.attack.bonusDamage.map(part=>({...part}))} : {})};
    if (item.consumable) item.consumable={...item.consumable};
    if (item.modifiers) item.modifiers = {...item.modifiers};
    if (item.allowedSlots) item.allowedSlots = [...item.allowedSlots];
    if (item.ac !== undefined) {
      item.maxDurability = Math.max(0,Math.floor(item.maxDurability ?? 10));
      item.durability = item.maxDurability;
    }
    return [slot,item];
  }));
};
window.equippedArmorSources = gear => [gear?.leftHand, gear?.chest, gear?.head]
  .filter(source => source?.ac !== undefined);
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

window.createEquipmentItem = function(source) {
  return window.createEquipment({rightHand:source}).rightHand;
};
window.getEquipmentBonus = function(entity, stat) {
  return Object.values(entity?.Equipment ?? {}).reduce((sum,item) => {
    const value=window.HeroSkillRules.equipmentModifierActive(entity,item,stat) ? item?.modifiers?.[stat] ?? 0 : 0;
    // Casting restrictions remain while broken armor is still worn.
    const failure = stat === 'sfc' ? window.HeroSkillRules.equipmentSpellFailure(item,entity) : 0;
    return sum + failure + (item?.ac !== undefined && window.isArmorBroken?.(item) ? Math.floor(value*.25) : value);
  },0);
};
window.resetSharedBackpack = function() {
  window.gameState.backpack=window.STARTER_BACKPACK_IDS.map(id=>window.createEquipmentItem(window.EQUIPMENT_ITEMS[id]));
  window.gameState.selectedBackpackIndex=null;window.gameState.pendingConsumable=null;
};
window.rebuildEquipmentSpells = function(entity) {
  const template=window.CREATURE_TEMPLATES[entity.type];
  if(!template.spellPages)return;
  const old=new Map((entity.availableSpells??[]).map(spell=>[spell.id,spell]));
  // Swapping weapons must not reset cooldowns of the temporarily hidden strikes.
  entity.expertCooldowns ??= {};
  for (const action of old.values()) if (action.expertAction) entity.expertCooldowns[action.id] = action.cooldown;
  const previousWeapon=(entity.availableSpells??[]).find(spell=>spell.fromEquipment)??entity._weaponSpellState;
  const weapon=window.equipmentAttack(entity.Equipment);
  const definitions=window.equipmentSpellDefinitions(template,entity.Equipment,[...SPELL_DEFINITIONS,...MONK_SPELLS],entity);
  const pages=template.spellPages.map(page=>[...page]);
  if(weapon&&!pages.some(page=>page.includes('weapon-attack'))){
    let page=pages.find(page=>page.includes(null));
    if(!page){page=Array(20).fill(null);pages.push(page);}
    page[page.indexOf(null)]='weapon-attack';
  }
  const resolved=new Map();
  for (const {id: skillId} of definitions.filter(s => s.expertAction || s.isDisarmingStrike)) {
    if (pages.some(page => page.includes(skillId))) continue;
    let page=pages.find(page=>page.includes(null));
    if(!page){page=Array(20).fill(null);pages.push(page);}
    page[page.indexOf(null)]=skillId;
  }
  entity.spellPages=pages.map(page=>page.map(id=>{
    if(id===null)return null;
    if(!resolved.has(id)){
      const definition=window.getSpellDefinitionForCaster(id==='weapon-attack'?weapon:definitions.find(spell=>spell.id===id),entity);
      const previous=id==='weapon-attack'?previousWeapon:old.get(id);
      const spell=definition?{...definition,cooldown:previous?.cooldown??entity.expertCooldowns[id]??0,usesThisTurn:previous?.usesThisTurn??0,usesTotal:previous?.usesTotal??0,
        ...(id==='weapon-attack'?{fromEquipment:true}:{}),
        ...((definition.isMaimingStrike||definition.isCharge)?{requiresWeapon:true}: {})}:null;
      resolved.set(id,spell);
    }
    return resolved.get(id);
  }));
  entity.availableSpells=entity.spellPages.flat().filter(Boolean);
  entity._weaponSpellState=entity.availableSpells.find(spell=>spell.fromEquipment)??previousWeapon;
};
window.canAccessEquipment = entity => !!entity && entity.hp>0 && !!window.CREATURE_TEMPLATES[entity.type]?.Equipment
  && window.gameState.isAlly(entity) && !window.gameState.isCasting && !window.gameState.isMoving && !window.gameState.isSkippingTurn;
window.canManageEquipment = entity => window.canAccessEquipment(entity)
  && entity.id === window.gameState.activeEntityId && entity.tactics?.mode === 'gear';
window.changeEquipment = function(entity, index, slot) {
  const state=window.gameState;
  if(!window.canManageEquipment(entity)||!Object.hasOwn(window.EQUIPMENT_SLOTS,slot))return false;
  const bag=state.backpack, item=index===null?null:bag?.[index];
  if(index!==null&&(!item||!item.allowedSlots?.includes(slot)))return false;
  if(item&&!window.HeroSkillRules.canEquip(entity,item))return false;
  if(index===null&&slot==='leftHand'&&entity.Equipment.rightHand?.hands===2)slot='rightHand';
  const old=entity.Equipment[slot];
  if(!item&&!old)return false;
  const store=value=>{if(!value)return;let free=bag.indexOf(null);if(free<0)free=bag.length;bag[free]=value;};
  if(item){bag[index]=old??null;entity.Equipment[slot]=item;}
  else {entity.Equipment[slot]=null;store(old);}
  if(item?.hands===2&&slot==='rightHand'){store(entity.Equipment.leftHand);entity.Equipment.leftHand=null;}
  if(item&&slot==='leftHand'&&entity.Equipment.rightHand?.hands===2){store(entity.Equipment.rightHand);entity.Equipment.rightHand=null;}
  window.normalizeConsumableSlots(entity);
  entity.armorSources=window.equippedArmorSources(entity.Equipment);
  window.rebuildEquipmentSpells(entity);
  window.recalculateStateStats(entity);
  entity.ap = entity.mp = 0;
  state.preparedSpellId=null;state.selectedBackpackIndex=null;
  window.clearHighlight?.();window.renderSpellPanel?.(false);window.updatePanel?.();
  return true;
};

window.getConsumableSlotCount = entity => Math.max(0,Math.min(6,
  (entity?.Equipment?.belt?.consumableSlots??0)+window.getEquipmentBonus(entity,'consumableSlots')));
window.normalizeConsumableSlots = function(entity){
  entity.consumables??=Array(6).fill(null);
  const capacity=window.getConsumableSlotCount(entity),bag=window.gameState.backpack;
  for(let slot=capacity;slot<6;slot++)if(entity.consumables[slot]){
    let free=bag.indexOf(null);if(free<0)free=bag.length;
    bag[free]=entity.consumables[slot];entity.consumables[slot]=null;
  }
};
window.changeConsumable = function(entity,index,slot){
  if(!window.canManageEquipment(entity)||!Number.isInteger(slot)||slot<0||slot>=window.getConsumableSlotCount(entity))return false;
  entity.consumables??=Array(6).fill(null);
  const bag=window.gameState.backpack,item=index===null?null:bag[index],old=entity.consumables[slot];
  if(index!==null&&!item?.consumable)return false;
  if(!item&&!old)return false;
  if(item){bag[index]=old??null;entity.consumables[slot]=item;}
  else {let free=bag.indexOf(null);if(free<0)free=bag.length;bag[free]=old;entity.consumables[slot]=null;}
  window.gameState.selectedBackpackIndex=null;window.updatePanel?.();return true;
};
window.canUseConsumable = (entity,slot) => window.canAccessEquipment(entity)
  && !['gear','withdraw'].includes(entity.tactics?.mode)
  && entity.id===window.gameState.activeEntityId && entity.ap>=window.HeroSkillRules.consumableCost(entity,entity.consumables?.[slot]) && !window.isFrozen(entity) && !window.isFeared?.(entity)
  && (!window.HeroSkillRules.isScroll(entity.consumables?.[slot]) || window.HeroSkillRules.canUseScroll(entity,entity.consumables[slot].consumable?.spell))
  && slot>=0 && slot<window.getConsumableSlotCount(entity) && !!entity.consumables?.[slot]?.consumable;
window.useConsumable = function(entity,slot){
  if(!window.canUseConsumable(entity,slot))return false;
  const item=entity.consumables[slot];
  if(item.consumable.spell){
    window.cancelSpell?.();
    const spell={...item.consumable.spell,apCost:window.HeroSkillRules.consumableCost(entity,item),scrollCast:window.HeroSkillRules.isScroll(item),consumableCast:true,cooldown:0,usesThisTurn:0,usesTotal:0};
    window.gameState.pendingConsumable={ownerId:entity.id,slot,item,spell};
    window.gameState.preparedSpellId=spell.id;
    window.highlightSpellRange?.();window.updatePanel?.();return true;
  }
  const cost = window.HeroSkillRules.consumableCost(entity,item);
  if (cost && entity.tactics) entity.tactics.spentAP = true;
  entity.ap-=cost;entity.consumables[slot]=null;
  window.battleLog?.cast(entity,{name:item.name,target:'ally'},entity);
  if(item.consumable.torchDuration)window.applyTorchLight(entity,item.consumable.torchDuration);
  if(item.consumable.heal)window.healEntity(entity,item.consumable.heal,entity);
  if(item.consumable.cleansePoison){
    for(const state of [...entity.states].filter(state=>state.damageType==='poison'||state.id.includes('poison')))window.removeState(entity,state.id);
  }
  for(let i=0;i<(item.consumable.removeBleedingStacks??0);i++)window.removeState(entity,'bleeding');
  window.updatePanel?.();return true;
};

window.getPreparedSpell = function(caster=window.gameState.activeEntity()){
  const state=window.gameState,pending=state.pendingConsumable;
  if(pending?.ownerId===caster?.id&&pending.spell.id===state.preparedSpellId
    &&caster.consumables?.[pending.slot]===pending.item)return pending.spell;
  if (state.maneuverBook) return caster?.maneuvers?.find(m => m.id === state.preparedSpellId);
  return caster?.availableSpells.find(spell=>spell.id===state.preparedSpellId);
};
