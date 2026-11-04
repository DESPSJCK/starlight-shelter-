const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const code=fs.readFileSync(require('node:path').join(__dirname,'../guestbook-comments.js'),'utf8');
function setup(responses){
 class Element {
  constructor(){this.children=[];this.events={};this.attrs={};}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(){this.children=[];}
  setAttribute(k,v){this.attrs[k]=v;}
  addEventListener(k,fn){this.events[k]=fn;}
 }
 const elements=new Map(), calls=[];
 const get=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
 vm.runInNewContext(code,{LANG:'ko',document:{getElementById:get,createElement:()=>new Element()},window:{addEventListener(){}},AbortController,Date,Set,Number,Error,setTimeout,clearTimeout,
  fetch:async(url,options)=>{calls.push({url,options});const response=responses.shift();if(response instanceof Error)throw response;return {ok:true,json:async()=>response,...response};}});
 return {get,calls,responses};
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const comment=(id,body='안녕하세요')=>({id,body,user:{login:'visitor'},created_at:'2026-11-04T04:00:00Z'});
test('empty guestbook has a usable public writing link and empty state',async()=>{
 const app=setup([{comments:0},[]]);await flush();
 assert.match(app.get('guestbook-status').textContent,/첫 인사/);
 assert.equal(app.get('guestbook-refresh').disabled,false);
 assert.equal(app.get('guestbook-messages').attrs['aria-busy'],'false');
 assert.equal(app.calls[0].options.credentials,'omit');
});
test('newest page first; load older entries without duplicates',async()=>{
 const app=setup([{comments:31},[comment(31)],[comment(1),comment(30),comment(31)]]);await flush();
 assert.match(app.calls[1].url,/page=2$/);assert.equal(app.get('guestbook-more').hidden,false);
 await app.get('guestbook-more').events.click();
 const links=app.get('guestbook-messages').children.map(card=>card.children[2].href);
 assert.deepEqual(links.map(x=>x.split('-').pop()),['31','30','1']);
 assert.equal(app.get('guestbook-more').hidden,true);
});
test('visitor HTML is displayed as text and supplied URLs are ignored',async()=>{
 const malicious={...comment(7,'<img src=x onerror=alert(1)>'),html_url:'javascript:alert(1)'};
 const app=setup([{comments:1},[malicious]]);await flush();
 const card=app.get('guestbook-messages').children[0];
 assert.equal(card.children[1].textContent,malicious.body);
 assert.equal(card.children[1].innerHTML,undefined);
 assert.match(card.children[2].href,/^https:\/\/github.com\/DESPSJCK\/starlight-shelter-\/issues\/1#issuecomment-7$/);
});
test('rate limits retain existing messages and refresh remains usable',async()=>{
 const app=setup([{comments:1},[comment(1)],{ok:false,status:403}]);await flush();
 await app.get('guestbook-refresh').events.click();
 assert.equal(app.get('guestbook-messages').children.length,1);
 assert.match(app.get('guestbook-status').textContent,/조회가 많아/);
 assert.equal(app.get('guestbook-refresh').disabled,false);
});
test('network failure can be retried; refresh replaces stale messages',async()=>{
 const app=setup([new Error('offline'),{comments:1},[comment(2)],{comments:0},[]]);await flush();
 assert.match(app.get('guestbook-status').textContent,/불러오지 못/);
 await app.get('guestbook-refresh').events.click();assert.equal(app.get('guestbook-messages').children.length,1);
 await app.get('guestbook-refresh').events.click();assert.equal(app.get('guestbook-messages').children.length,0);
});
