const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),root=path.join(__dirname,'..');
function setup(beforeCatalog=()=>{}){
  const ctx={document:{createElementNS:()=>({style:{},setAttribute(){}})}};ctx.window=ctx;vm.createContext(ctx);
  const scripts=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/src="(data\/[^\"?]+\.js)(?:\?[^\"]*)?"/g)].map(m=>m[1]);
  for(const file of scripts){
    if(file==='data/spells/index.js')beforeCatalog(ctx);
    vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx,{filename:file});
  }
  return {ctx,scripts,all:vm.runInContext('SPELL_DEFINITIONS',ctx)};
}

test('all eleven school files load once and register unique matching spell IDs, including empty schools',()=>{
  const {ctx,scripts,all}=setup();
  assert.deepEqual(Object.keys(ctx.SPELL_SCHOOLS),['fire','water','air','earth','nature','body','light','dark','chaos','order','war']);
  const ids=new Set();
  for(const [school,spells] of Object.entries(ctx.SPELL_SCHOOLS)){
    const file=`data/spells/${school==='war'?'warfare':school}.js`;
    assert.equal(scripts.filter(s=>s===file).length,1,file);
    for(const spell of spells){assert.equal(spell.magicSchool,school);assert(!ids.has(spell.id),spell.id);ids.add(spell.id);assert(all.includes(spell));}
  }
  assert.equal(all.length,ids.size);
  for(const id of ['maiming-strike','charge'])assert(ctx.SPELL_SCHOOLS.war.some(s=>s.id===id));
  for(const type of ['wolf','black-wolf','bear'])assert(ctx.SPELL_SCHOOLS.nature.some(s=>s.summonType===type));
});

test('a definition added to a formerly empty school joins the catalog without changing its builder',()=>{
  const {all}=setup(ctx=>ctx.SPELL_SCHOOLS.chaos.push({id:'test-chaos',magicSchool:'chaos',abilityType:'spell',level:1}));
  assert.equal(all.filter(s=>s.id==='test-chaos').length,1);
});

test('hero books resolve every page ID and runtime counters never mutate a school definition',()=>{
  const {ctx}=setup();
  for(const type of ['wizard','monk','warrior','archer','halfling','druid']){
    const template=ctx.CREATURE_TEMPLATES[type];
    const hero=ctx.createCreature(type,{x:1,y:1});
    template.spellPages.forEach((page,p)=>page.forEach((id,s)=>{
      if(id&&id!=='weapon-attack')assert.equal(hero.spellPages[p][s]?.id,id,`${type}: ${id}`);
    }));
    for(const spell of hero.availableSpells){
      const definition=ctx.SPELL_SCHOOLS[spell.magicSchool]?.find(s=>s.id===spell.id);
      if(!definition)continue;
      assert.notEqual(spell,definition);spell.cooldown=5;spell.usesThisTurn=1;
      assert.equal(definition.cooldown,undefined);assert.equal(definition.usesThisTurn,undefined);
    }
  }
  assert.equal(ctx.CREATURE_TEMPLATES.warrior.spells,ctx.SPELL_SCHOOLS.war);
  assert.equal(ctx.CREATURE_TEMPLATES.druid.spells,ctx.SPELL_SCHOOLS.nature);
  assert(!ctx.SPELL_SCHOOLS.dark.some(s=>s.id==='spectral-strike'),'creature abilities remain local');
});
