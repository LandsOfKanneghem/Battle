// Экипировка персонажа и общий рюкзак. Предметы перемещаются без копирования прочности.
(() => {
  const slots=document.getElementById('equipment-slots');
  const dialog=document.getElementById('backpack-dialog');
  const order=['gloves','head','boots','rightHand','chest','leftHand','belt','other1','other2'];
  const allowed={head:'шлем, шляпа',boots:'ботинки, сапоги',gloves:'перчатки',belt:'пояс',chest:'нагрудная броня, кольчуга, мантия',rightHand:'одноручное оружие, двуручное оружие',leftHand:'щит, двуручное оружие',other1:'кольцо, амулет, плащ',other2:'кольцо, амулет, плащ',consumables:'зелье, противоядие, бинты, гремучая смесь, факел'};
  const outlines={head:'head',boots:'boots',gloves:'gloves',belt:'belt',chest:'chest',rightHand:'sword',leftHand:'shield',other1:'ring',other2:'ring'};
  let shown=null, tooltip=null, contextMenu=null;
  const consumableSlots=document.getElementById('consumable-slots');
  const closeContext=()=>{contextMenu?.remove();contextMenu=null;};
  const bagSlots=document.getElementById('backpack-slots');
  const backpackSize=80;
  let backpackPage=0;
  const filter=document.getElementById('backpack-filter');
  const matchesFilter=(item,type)=>{
    if(type==='all')return true;
    if(!item)return false;
    if(type==='melee'||type==='ranged')return !!item.attack && !!item.attack.isShot===(type==='ranged');
    if(type==='other')return item.allowedSlots?.some(slot=>slot==='other1'||slot==='other2');
    return item.allowedSlots?.includes(type);
  };
  const modifierNames={maxHP:'ОЗ',maxWP:'WP',mp:'ОП',maxMP:'ОП',maxAP:'ОД',consumableSlots:'Слот расходников',vit:'VIT',str:'STR',att:'ATT',int:'INT',wis:'WIS',cha:'CHA',luc:'LUC',eva:'Уклонение (%)',guaranteedEvasions:'Гарантированное уклонение',guaranteedBlocks:'Гарантированный блок',physical:'Физическая защита',fire:'Защита от огня',water:'Защита от воды',earth:'Защита от земли',air:'Защита от воздуха',poison:'Защита от яда',mind:'Защита разума',dark:'Защита от тьмы',light:'Защита от света',cri:'Крит (%)',blo:'Блок (%)'};
  const hide=()=>{tooltip?.remove();tooltip=null;};
  function show(anchor,item,slot,entity){
    hide();
    tooltip=document.createElement('div');tooltip.className='spell-tooltip equipment-tooltip';tooltip.setAttribute('role','tooltip');
    const heading=document.createElement('h3');heading.className='spell-title';heading.textContent=item?.name??window.EQUIPMENT_SLOTS[slot]??'Расходник';tooltip.append(heading);
    const line=(label,value,color)=>{const p=document.createElement('p');p.textContent=`${label}: ${value}`;if(color)p.style.color=color;tooltip.append(p);};
    if(!item)line('Слот для',allowed[slot]);
    else if(item.attack){
      const a=item.attack;
      const training=window.HeroSkillRules.proficiency(entity,item.weaponType);
      const types={dagger:'Кинжал',sword:item.hands===2?'Двуручный меч':'Одноручный меч',axe:item.hands===2?'Двуручный топор':'Одноручный топор',club:'Дубина',spear:item.hands===2?'Двуручное копьё':'Копьё',dart:'Дротики',bow:'Лук',crossbow:'Арбалет',sling:'Праща',staff:'Посох',wand:'Жезл',orb:'Магическая сфера'};
      line('Оружие',types[item.weaponType]??item.weaponType??(item.hands===2?'Двуручное':'Одноручное'));line('ОД',a.apCost);
      line('Урон',`${a.damageBase} + ${training.strength?a.damagePerStr??0:0} × STR (физический)`);
      line('Точность',`${Math.max(0,a.baseAccuracy+training.accuracy)}%`);line('Крит шанс',`${Math.max(0,(a.baseCritChance??0)+training.crit)}%`);
      const penalty=window.HeroSkillRules.proficiencyDescription(entity,item.weaponType);if(penalty)line('Без навыка',penalty);
      line('Дальность',`${a.minRange===a.range||a.minRange===undefined?a.range:`${a.minRange}–${a.range}`}${a.modifiable?' [изменяемая]':' [неизменяемая]'}${a.rangeShape==='square'?' [включая диагональ]':''}`);
    }else if(item.ac!==undefined){
      line('AC',window.getArmorSourceAC(item,entity));line('Прочность',item.indestructible?'Несокрушимый':`${item.durability} / ${item.maxDurability}`);
      if(window.isArmorBroken(item))line('Состояние','Сломано');
    }
    const damageNames={physical:'физический',poison:'яд',fire:'огонь',water:'вода',earth:'земля',air:'воздух',light:'свет',dark:'тьма'};
    for(const part of item?.attack?.bonusDamage??[])line('Дополнительный урон',`+${part.damage} ${damageNames[part.damageType]??part.damageType}`);
    if(item?.consumable){
      const use=item.consumable;
      if(use.heal)line('Лечение',`+${use.heal} ОЗ`);
      if(use.cleansePoison)line('Эффект','Снимает яд');
      if(use.removeBleedingStacks)line('Эффект','Снимает 1 стак Кровотечения');
      if(use.torchDuration){line('Эффект','Освещает область в радиусе 2 клеток вокруг владельца');line('Длительность',`${use.torchDuration} хода`);}
      if(use.spell){line('Урон','6 огонь');line('Дальность','1–5 [неизменяемая]');line('АОЕ','Квадрат 3×3');line('LOS','Требует');line('Эффект','Горение на 2 хода');}
      line('Применение',`${window.HeroSkillRules.consumableCost(entity,item)} ОД`);
    }
    if(item?.consumableSlots!==undefined)line('Слоты расходников',item.consumableSlots);
    const requiredSkill=window.HeroSkillRules.equipmentSkill(item);
    if(requiredSkill)line(window.HeroSkillRules.requiresEquipmentSkill(item)?'Требуется':'Навык',window.HeroSkills.BY_ID[requiredSkill].name);
    if(item?.requiredStr){
      const enough=window.HeroSkillRules.meetsStrength(entity,item);
      line('Требуется STR',item.requiredStr,enough?undefined:'#ff6868');
      line('SFC при нехватке STR',`+${item.spellFailure}%${enough?'':' (активно)'}`);
      if(item.equipmentType==='shield')line('Поглощение при блоке',2*window.getArmorSourceAC(item,entity));
    }
    for(const [key,value] of Object.entries(item?.modifiers??{})) {
      const brokenBlock=window.HeroSkillRules.isShieldBroken(item)&&['blo','guaranteedBlocks'].includes(key);
      const effective=brokenBlock?0:item.ac!==undefined&&window.isArmorBroken(item)?Math.floor(value*.25):value;
      const amount=`${effective>=0?'+':''}${effective}`;
      if(['maxHP','maxWP','maxAP','maxMP','mp'].includes(key)){
        const p=document.createElement('p');p.textContent=`${amount} ${modifierNames[key]}`;tooltip.append(p);
      }else {
        const active=window.HeroSkillRules.equipmentModifierActive(entity,item,key);
        line(modifierNames[key]??key,`${amount}${active?'':' (неактивно)'}`,active?undefined:'#999999');
      }
    }
    (anchor.closest('dialog[open]')??document.body).append(tooltip);
    const r=anchor.getBoundingClientRect();tooltip.style.left=`${Math.max(8,Math.min(r.left,innerWidth-tooltip.offsetWidth-8))}px`;tooltip.style.top=`${Math.max(8,Math.min(r.bottom+8,innerHeight-tooltip.offsetHeight-8))}px`;
  }
  window.renderEquipment=function(entity){
    window.renderHeroSkills?.(entity);
    if(shown?.id!==entity?.id)closeContext();
    shown=entity;
    document.getElementById('backpack-notice').textContent = window.canManageEquipment(entity)
      ? 'Смена экипировки. Закройте рюкзак, чтобы завершить ход.'
      : 'Для перемещения предметов нужен манёвр «Смена экипировки».';
    renderConsumables(entity);
    renderBackpack(entity);
    const equipment=entity?.Equipment??{};
    const key=JSON.stringify([entity?.id,entity?.skills,equipment,dialog.open,gameState.selectedBackpackIndex,window.canManageEquipment(entity)]);
    if(slots.dataset.key===key)return;
    slots.dataset.key=key;hide();slots.replaceChildren();
    for(const slot of order){
      const label=window.EQUIPMENT_SLOTS[slot];
      const item=slot==='leftHand'&&equipment.rightHand?.hands===2 ? equipment.rightHand : equipment[slot];
      const cell=document.createElement('button');cell.type='button';cell.className=`equipment-slot${item?' filled':''}`;cell.dataset.slot=slot;
      cell.setAttribute('aria-label',`${label}: ${item?.name??'Пусто'}`);
      const art=document.createElement('div');art.className='equipment-art';
      if(item?.iconPath){
        const image=document.createElement('img');image.src=item.iconPath;image.alt='';image.draggable=false;art.append(image);
      }else if(!item){
        const image=document.createElement('img');image.src=`assets/equipment/empty-${outlines[slot]}.png`;
        image.className='equipment-outline';image.alt='';image.draggable=false;art.append(image);
      }
      const selected=gameState.backpack?.[gameState.selectedBackpackIndex];
      cell.setAttribute('aria-disabled',String(!dialog.open||!window.canManageEquipment(entity)));
      cell.classList.toggle('equipment-compatible',dialog.open&&!!selected?.allowedSlots?.includes(slot)&&window.canManageEquipment(entity)&&window.HeroSkillRules.canEquip(entity,selected));
      cell.append(art);
      cell.addEventListener('click',()=>{ if(dialog.open&&window.changeEquipment(shown,gameState.selectedBackpackIndex??null,slot))hide(); });
      cell.addEventListener('mouseenter',()=>show(cell,item,slot,shown));cell.addEventListener('focus',()=>show(cell,item,slot,shown));
      cell.addEventListener('mouseleave',hide);cell.addEventListener('blur',hide);slots.append(cell);
    }
  };
  function renderBackpack(entity){
    if(!gameState.backpack)window.resetSharedBackpack();
    const bag=gameState.backpack;
    for(const cell of bagSlots.children)cell.setAttribute('aria-pressed',String(gameState.selectedBackpackIndex===Number(cell.dataset.index)));
    const entries=bag.map((item,index)=>({item,index})).filter(entry=>matchesFilter(entry.item,filter.value));
    while(entries.length&&!entries.at(-1).item)entries.pop();
    const pages=Math.max(1,Math.ceil(entries.length/backpackSize));
    backpackPage=Math.max(0,Math.min(backpackPage,pages-1));
    document.getElementById('backpack-prev').disabled=backpackPage===0;
    document.getElementById('backpack-next').disabled=backpackPage===pages-1;
    const key=JSON.stringify([entity?.id,entity?.skills,bag,filter.value,backpackPage,window.canManageEquipment(entity)]);
    if(bagSlots.dataset.key===key)return;
    bagSlots.dataset.key=key;bagSlots.replaceChildren();
    for(let position=0;position<backpackSize;position++){
      const {item,index}=entries[backpackPage*backpackSize+position]??{item:null,index:-1};
      const cell=document.createElement('button');cell.type='button';cell.className='equipment-slot backpack-slot';cell.dataset.index=index;
      cell.setAttribute('aria-label',item?.name??'Свободная ячейка');cell.setAttribute('aria-pressed',String(gameState.selectedBackpackIndex===index));
      if(item){
        const eligible=window.HeroSkillRules.canEquip(entity,item);
        const editable=window.canManageEquipment(entity);
        cell.classList.toggle('equipment-unavailable',!eligible);cell.setAttribute('aria-disabled',String(!eligible || !editable));
        const image=document.createElement('img');image.src=item.iconPath;image.alt='';image.draggable=false;cell.append(image);
        cell.addEventListener('mouseenter',()=>show(cell,item,null,shown));cell.addEventListener('focus',()=>show(cell,item,null,shown));
        cell.addEventListener('mouseleave',hide);cell.addEventListener('blur',hide);
        cell.addEventListener('click',()=>{if(!eligible || !editable)return;gameState.selectedBackpackIndex=gameState.selectedBackpackIndex===index?null:index;renderEquipment(shown);});
        cell.addEventListener('dblclick',()=>{
          if(!eligible || !editable)return;
          if(item.consumable){
            const count=window.getConsumableSlotCount(shown);if(!count)return;
            let slot=shown.consumables.findIndex((value,index)=>!value&&index<count);if(slot<0)slot=0;
            window.changeConsumable(shown,index,slot);return;
          }
          const destination=item.allowedSlots.find(slot=>!shown?.Equipment?.[slot])??item.allowedSlots[0];
          window.changeEquipment(shown,index,destination);
        });
      }
      bagSlots.append(cell);
    }
  }
  function renderConsumables(entity){
    const capacity=window.getConsumableSlotCount(entity),items=entity?.consumables??[];
    const key=JSON.stringify([entity?.id,capacity,items,entity?.ap,gameState.activeEntityId,dialog.open,gameState.selectedBackpackIndex,window.canManageEquipment(entity)]);
    if(consumableSlots.dataset.key===key)return;
    consumableSlots.dataset.key=key;consumableSlots.replaceChildren();
    for(let slot=0;slot<6;slot++){
      const item=items[slot],locked=slot>=capacity,cell=document.createElement('button');
      cell.type='button';cell.className=`equipment-slot consumable-slot${locked?' locked':''}`;cell.dataset.consumableSlot=slot;
      cell.setAttribute('aria-label',locked?'Недоступный слот расходника':item?.name??'Свободный слот расходника');
      cell.setAttribute('aria-disabled',String(locked));
      if(item){const image=document.createElement('img');image.src=item.iconPath;image.alt='';cell.append(image);}
      cell.classList.toggle('equipment-compatible',dialog.open&&window.canManageEquipment(entity)&&!locked&&!!gameState.backpack?.[gameState.selectedBackpackIndex]?.consumable);
      cell.addEventListener('click',()=>{if(dialog.open&&!locked)window.changeConsumable(shown,gameState.selectedBackpackIndex??null,slot);});
      cell.addEventListener('mouseenter',()=>{if(!locked)show(cell,item,'consumables',shown);});cell.addEventListener('mouseleave',hide);
      cell.addEventListener('contextmenu',event=>{
        event.preventDefault();closeContext();hide();if(locked||!item)return;
        const owner=shown;contextMenu=document.createElement('div');contextMenu.className='consumable-menu';contextMenu.setAttribute('role','menu');
        const use=document.createElement('button');use.type='button';use.textContent='Применить';use.setAttribute('role','menuitem');use.disabled=!window.canUseConsumable(owner,slot);
        use.addEventListener('click',()=>{if(window.useConsumable(owner,slot)&&item.consumable.spell){hide();dialog.close();}closeContext();});contextMenu.append(use);document.body.append(contextMenu);
        contextMenu.style.left=`${Math.max(0,Math.min(event.clientX,innerWidth-contextMenu.offsetWidth-8))}px`;
        contextMenu.style.top=`${Math.max(0,Math.min(event.clientY,innerHeight-contextMenu.offsetHeight-8))}px`;
      });
      consumableSlots.append(cell);
    }
  }
  document.addEventListener('pointerdown',event=>{if(!event.target.closest('.consumable-menu'))closeContext();});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'){closeContext();if(dialog.open&&!document.querySelector('dialog:modal')){dialog.close();event.preventDefault();event.stopPropagation();}}},true);
  filter.addEventListener('change',()=>{backpackPage=0;hide();gameState.selectedBackpackIndex=null;renderEquipment(shown);});
  for(const [id,delta] of [['backpack-prev',-1],['backpack-next',1]])document.getElementById(id).addEventListener('click',()=>{hide();backpackPage+=delta;renderBackpack(shown);});
  const toolbar=document.querySelector('.battle-toolbar'), battlefield=document.getElementById('battlefield');
  const positionBackpack=()=>{
    if(!dialog.open)return;
    const field=battlefield.getBoundingClientRect();
    const minTop=Math.max(8,toolbar.getBoundingClientRect().bottom+8);
    dialog.style.setProperty('--backpack-top',`${minTop}px`);
    const width=dialog.offsetWidth,height=dialog.offsetHeight;
    dialog.style.left=`${Math.max(8,Math.min(field.left+(field.width-width)/2,innerWidth-width-8))}px`;
    dialog.style.top=`${Math.max(minTop,Math.min(field.top+(field.height-height)/2,innerHeight-height-8))}px`;
  };
  const observer=new ResizeObserver(positionBackpack);observer.observe(toolbar);observer.observe(battlefield);
  window.addEventListener('resize',positionBackpack);
  window.addEventListener('scroll',positionBackpack,{capture:true,passive:true});
  document.getElementById('open-backpack').addEventListener('click',()=>{hide();renderBackpack(shown);if(!dialog.open)dialog.show();window.renderEquipment(shown);positionBackpack();});
  document.getElementById('close-backpack').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>{
    if (gameState.activeEntity()?.tactics?.mode === 'gear') window.endTurn();
    hide();closeContext();gameState.selectedBackpackIndex=null;window.renderEquipment(shown);});
  const entity=gameState.entities.find(e=>e.id===(gameState.selectedEntityId??gameState.hoveredEntityId??gameState.activeEntityId));
  window.renderEquipment(entity);
})();
