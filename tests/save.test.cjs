const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../game.html'),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
new vm.Script(script); // Also syntax-check the full production script.
function game(initial={}){
 const values=new Map(Object.entries(initial)), elements=new Map();
 let fail=false;
 const element=()=>({style:{},classList:{add(){},remove(){}},append(){},appendChild(){},addEventListener(){},textContent:'',focus(){}});
 const context=vm.createContext({console, localStorage:{
  getItem(k){return values.get(k)||null;},setItem(k,v){if(fail)throw Error('quota');values.set(k,String(v));},removeItem(k){values.delete(k);}},
  document:{getElementById(id){if(!elements.has(id))elements.set(id,element());return elements.get(id);},addEventListener(){},createElement:element,createTextNode:t=>t},
  window:{},setTimeout(){return 1;},clearTimeout(){},BattleBGM:{start(){},stop(){}},confirm:()=>true});
 const code=script.slice(script.indexOf('const __GAME__'),script.lastIndexOf('updateStatus();\napplyGameLang();'));
 vm.runInContext(code,context);
 return {run:s=>vm.runInContext(s,context),values,elements,fail:()=>fail=true};
}
test('autosave persists scene and branch, reload replays effects once',()=>{
 const a=game();a.run("addProfile('테스트');G.saveSlot=1;G.karma=4;scene_monu_greet('hi')");
 assert.equal(a.run('G.karma'),5);
 assert.equal(a.run('getSaveData(1).state.karma'),4);
 const b=game(Object.fromEntries(a.values));
 assert.equal(b.run('applyAndLoadSave(1)'),true);
 assert.equal(b.run('G.karma'),5);
 assert.equal(b.run('G.saveSlot'),1);
 b.run('saveGame();applyAndLoadSave(1)');assert.equal(b.run('G.karma'),5);
});
test('encounter choices retain enemy progress and the callback',()=>{
 const a=game();a.run("addProfile('전투');G.enemy={...ENEMY_TUT,stability:37,searched:true};G.afterFn=scene_after_tut;G.hp=42;show_enc_actions()");
 const b=game(Object.fromEntries(a.values));
 assert.equal(b.run('applyAndLoadSave(0)'),true);
 assert.equal(b.run('G.enemy.stability'),37);
 assert.equal(b.run('G.enemy.searched'),true);
 assert.equal(b.run('G.hp'),42);
 assert.equal(b.run('G.afterFn===scene_after_tut'),true);
});
test('parameterized encounter entry restores template and callback',()=>{
 const a=game();a.run("addProfile('입장');scene_enc_start(ENEMY_TUT,scene_after_tut)");
 const b=game(Object.fromEntries(a.values));assert.equal(b.run('applyAndLoadSave(0)'),true);
 assert.equal(b.run('G.afterFn===scene_after_tut'),true);
});
test('save before starting cannot overwrite a slot; failed writes retain old save',()=>{
 const a=game();assert.equal(a.run('saveGame()'),false);
 a.run("addProfile('A');scene_monu_greet('hi')");const before=[...a.values];
 a.fail();assert.equal(a.run('saveGame()'),false);assert.deepEqual([...a.values],before);
 assert.match(a.elements.get('save-status').textContent,/저장 실패/);
});
test('corrupt, unsupported and incomplete saves do not load',()=>{
 const a=game();a.run("addProfile('A');scene_monu_greet('hi')");
 const key=a.run('SAVE_KEYS[0]');const original=JSON.parse(a.values.get(key));
 for(const bad of ['{','null','[]','3',JSON.stringify({...original,version:99}),JSON.stringify({...original,scene:'constructor'}),JSON.stringify({...original,args:[]})]){
  a.values.set(key,bad);assert.equal(a.run('getSaveData(0)'),null);assert.equal(a.run('applyAndLoadSave(0)'),false);
 }
});
test('old saves remain readable and zero HP is preserved',()=>{
 const a=game();a.run("addProfile('A')");
 const old={loop:1,name:'지혜',hp:0,maxHp:100,karma:2,trust:1,searchData:[],checkpoint:'loop2',savedAt:1};
 a.values.set(a.run('SAVE_KEYS[0]'),JSON.stringify(old));
 assert.equal(a.run('applyAndLoadSave(0)'),true);assert.equal(a.run('G.hp'),0);
});
test('new slot resets stats, leaving other slots untouched',()=>{
 const a=game();a.run("addProfile('A');G.karma=8;G.loopedBack=true;scene_monu_greet('hi')");
 const key=a.run('SAVE_KEYS[0]'),before=a.values.get(key);
 a.run('startNewGame(2)');assert.equal(a.run('G.karma'),0);assert.equal(a.run('G.loopedBack'),false);
 assert.equal(a.values.get(key),before);assert.equal(a.run('getSaveData(2).scene'),'scene_awaken');
});
