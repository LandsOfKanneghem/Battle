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
  const custom = entity.bookLayout;
  const definitions = window.equipmentSpellDefinitions(custom ? {} : template, entity.Equipment,
    SPELL_DEFINITIONS, entity);
  const pages = custom ?? window.MapSpellBook.defaults(template.spellPages, definitions, weapon);
  const byId = new Map(definitions.map(action => [action.id, action]));
  const resolved = new Map();
  function resolveSlot(id) {
    if (id === null) return null;
    if(!resolved.has(id)){
      const source = id === 'weapon-attack' ? weapon : byId.get(id);
      if (custom && (!source || !window.MapSpellBook.available(entity, source))) return null;
      const definition = window.getSpellDefinitionForCaster(source, entity);
      const previous=id==='weapon-attack'?previousWeapon:old.get(id);
      const spell=definition?{...definition,cooldown:previous?.cooldown??entity.expertCooldowns[id]??0,usesThisTurn:previous?.usesThisTurn??0,usesTotal:previous?.usesTotal??0,
        ...(id==='weapon-attack'?{fromEquipment:true}:{}),
        ...((definition.isMaimingStrike||definition.isCharge)?{requiresWeapon:true}: {})}:null;
      resolved.set(id,spell);
    }
    return resolved.get(id);
  }
  const hero = window.HeroSkillRules.isHero(entity);
  const prepared = hero ? window.MapSpellBook.allocate(entity, pages, byId).prepared : pages;
  entity.spellPages = prepared.map(page => page.map(resolveSlot));
  if (hero && !custom) {
    while (entity.spellPages.length > 1 && !entity.spellPages.at(-1).some(Boolean)) entity.spellPages.pop();
  }
  // Maneuvers still use the equipped attack even if the player removed its shortcut.
  if (custom && weapon) resolveSlot('weapon-attack');
  entity.availableSpells = [...resolved.values()].filter(Boolean);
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
  const previousWeapon = entity.Equipment.rightHand;
  const store=value=>{if(!value)return;let free=bag.indexOf(null);if(free<0)free=bag.length;bag[free]=value;};
  if(item){bag[index]=old??null;entity.Equipment[slot]=item;}
  else {entity.Equipment[slot]=null;store(old);}
  if(item?.hands===2&&slot==='rightHand'){store(entity.Equipment.leftHand);entity.Equipment.leftHand=null;}
  if(item&&slot==='leftHand'&&entity.Equipment.rightHand?.hands===2){store(entity.Equipment.rightHand);entity.Equipment.rightHand=null;}
  // The equipped effect ticks with the wearer. In the bag it travels with the item.
  const weapon = entity.Equipment.rightHand;
  if (previousWeapon !== weapon) {
    const effect = entity.appliedEffects.find(window.isWeaponEnchantment);
    if (previousWeapon && effect) {
      previousWeapon.temporaryEnchantment = effect;
      entity.appliedEffects = entity.appliedEffects.filter(entry => entry !== effect);
    }
    if (weapon?.temporaryEnchantment) {
      entity.appliedEffects.push(weapon.temporaryEnchantment);
      delete weapon.temporaryEnchantment;
    }
  }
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
window.beltActionCost = (entity, item) => window.coldActionCost(entity, window.HeroSkillRules.consumableCost(entity, item));
window.canUseConsumable = (entity,slot) => window.canAccessEquipment(entity)
  && !['gear','withdraw'].includes(entity.tactics?.mode)
  && entity.id===window.gameState.activeEntityId && entity.ap>=window.beltActionCost(entity,entity.consumables?.[slot]) && !window.isFrozen(entity) && !window.isFeared?.(entity)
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
  const cost = window.beltActionCost(entity,item);
  if (cost && entity.tactics) entity.tactics.spentAP = true;
  entity.ap-=cost;entity.consumables[slot]=null;
  window.battleLog?.cast(entity,{name:item.name,target:'ally'},entity);
  if(item.consumable.torchDuration)window.applyTorchLight(entity,item.consumable.torchDuration);
  if(item.consumable.heal)window.healEntity(entity,window.treatmentAmount(entity,item.consumable.heal),entity);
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
