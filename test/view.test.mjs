import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

async function setup(options={}) {
  const calls=[], overlays=[], dismissed=[], notifications=[];
  const data={focus:{space:"s1",tab:"t1",pane:"p1",terminal:"remote/t4"},panes:[{pane:"p1",tab:"t1"},{pane:"p2",tab:"t1"}],keys:[],...options};
  const input={on(){},focus(){},release(){},value(){return ""}};
  function element() { return new Proxy({}, {get(target,key) {
    if(key==="when") return (condition,fn)=>condition?fn(element()):element();
    return ()=>element();
  }}); }
  const context=vm.createContext({console,window:{viewport_size:()=>({width:1400,height:900})}});
  const host={
    "gpui-kit":{View:class {},div:element},
    "gpui-base":{h_flex:element,v_flex:element,InputState:{new:()=>input},Input:{new:element}},
    "herdr":{agents:()=>data.agents??[],checking:()=>false,closeOverlay:id=>dismissed.push(id),focused:()=>data.focus,keys:()=>data.keys,layout:()=>data.layout??null,nextCommand:()=>new Promise(()=>{}),notify:n=>notifications.push(n),openOverlay:o=>overlays.push(o),panes:()=>data.panes,props:()=>({overlay:"prefix-1"}),run:(...args)=>calls.push(args),settings:()=>({zoom:1}),spaces:()=>[{id:"s1",folder:"/tmp/demo"}],theme:()=>({})}
  };
  const cache=new Map();
  async function load(name, parent) {
    const id=host[name]?name:new URL(name,parent??new URL("../mods/tui-compat/main.js",import.meta.url)).href;
    if(cache.has(id)) return cache.get(id);
    const mod=host[name]?new vm.SyntheticModule(Object.keys(host[name]),function(){for(const [k,v] of Object.entries(host[name]))this.setExport(k,v)},{context})
      :new vm.SourceTextModule(await readFile(new URL(id),"utf8"),{context,identifier:id});
    cache.set(id,mod);
    await mod.link((specifier,ref)=>load(specifier,ref.identifier));
    return mod;
  }
  const mod=await load("./main.js"); await mod.evaluate();
  const view=new mod.namespace.default();
  const timers=[];
  const cx={focus_handle:()=>({focus(){}}),timer:{after:(ms,fn)=>timers.push(fn)},spawn(){},notify(){},stop_propagation(){}};
  view.init({overlay:"prefix-1"},cx);
  const press=(key,modifiers={},key_char)=>view.press({key,modifiers,key_char},cx);
  return {view,press,calls,overlays,dismissed,notifications,data,cx,timers};
}
const plain = x => JSON.parse(JSON.stringify(x));
test("actual view executes one action, dismisses, and renders native description",async()=>{
  const t=await setup(); t.view.render();
  t.press("v");
  assert.deepEqual(plain(t.calls),[["pane.split",{direction:"right"}]]);
  assert.deepEqual(t.dismissed,["prefix-1"]);
});
test("unknown and modified keys cancel without ever typing text",async()=>{
  for(const [key,mods] of [["a",{}],["c",{control:true}],["escape",{}]]) {
    const t=await setup(); t.press(key,mods); assert.equal(t.calls.length,0); assert.equal(t.dismissed.length,1);
  }
});
test("literal prefix targets the original remote terminal, not later focus",async()=>{
  const t=await setup(); t.data.focus={terminal:"other/t99"}; t.press("b",{control:true});
  assert.deepEqual(plain(t.calls),[["terminal.send_key",{terminal:"remote/t4",keys:"ctrl-b"}]]);
});
test("prefix-question opens a separate searchable dialog, not the native incomplete help",async()=>{
  const t=await setup(); t.press("/",{shift:true},"?");
  assert.equal(t.overlays[0].kind,"dialog");
  assert.equal(t.overlays[0].props.mode,"help");
  assert.equal(t.calls.length,0);
  t.view.init({...t.overlays[0].props,overlay:"help-2"},t.cx);
  t.view.render(); t.press("x"); assert.equal(t.calls.length,0);
  t.press("escape"); assert.equal(t.dismissed.at(-1),"help-2");
});
test("resize stays modal, ignores unrelated keys and never passes the prefix to a terminal",async()=>{
  const t=await setup(); t.press("r"); t.view.render();
  t.press("l"); t.press("up",{shift:true});
  for(const key of ["q","c","x","?"]) t.press(key);
  t.press("h",{shift:true}); t.press("r",{shift:true}); t.press("r",{control:true});
  t.press("b",{control:true});
  t.view.sendPrefix(); // The same method is used by the mod-local Ctrl+B command.
  assert.equal(t.dismissed.length,0);
  assert.equal(t.view.mode,"resize");
  assert.equal(t.overlays.length,0);
  assert.deepEqual(plain(t.calls),[["pane.resize",{direction:"right"}],["pane.resize",{direction:"up"}]]);
});
test("resize exits with r, Escape or Enter without leaking a command",async()=>{
  for(const key of ["r","escape","enter"]) {
    const t=await setup(); t.press("r"); t.press(key);
    assert.deepEqual(t.dismissed,["prefix-1"],key);
    assert.equal(t.calls.length,0,key);
  }
});
test("powertools picker is reused, stock picker remains a fallback",async()=>{
  const t=await setup({keys:[{action:"mod.open:go-to"}]});
  t.press("w"); assert.deepEqual(plain(t.calls),[["mod.open",{name:"go-to"}]]);
  const fallback=await setup(); fallback.press("g"); assert.deepEqual(plain(fallback.calls),[["mod.open",{name:"picker"}]]);
});
test("attention uses native recency even with powertools installed or hidden",async()=>{
  for(const layout of [null,{content:{mod:"mark-agents-unread"}},{hidden:true,content:{mod:"mark-agents-unread"}}]) {
    const t=await setup({keys:[{action:"mark-agents-unread.next-attention"}],layout,agents:[
      {address:"remote/t4",status:"blocked",since:400},
      {address:"remote/t5",status:"blocked",since:100},
      {address:"other/t9",status:"done",since:200},
    ]});
    t.data.focus={terminal:"other/t9"}; // The prefix still uses its original terminal.
    t.press("o");
    assert.deepEqual(plain(t.calls),[["agent.focus",{terminal:"other/t9"}]]);
    assert.deepEqual(t.dismissed,["prefix-1"]);
    assert.equal(t.notifications.length,0);
  }
});
test("attention with no other eligible agent only notifies",async()=>{
  for(const agents of [[],[{address:"remote/t4",status:"blocked"}],[{address:"remote/t5",status:"working"}]]) {
    const t=await setup({agents}); t.press("o");
    assert.equal(t.calls.length,0);
    assert.equal(t.notifications[0].title,"No other agents waiting for attention");
    assert.deepEqual(t.dismissed,["prefix-1"]);
  }
});
test("unavailable commands are honest and don't silently call a different operation",async()=>{
  const t=await setup(); t.press("[");
  assert.equal(t.calls.length,0); assert.match(t.notifications[0].title,/not included/);
});
test("closing before the delayed focus callback prevents focus theft",async()=>{
  const t=await setup(); t.view.close(); for(const timer of t.timers) timer();
  assert.equal(t.view.closed,true);
});
