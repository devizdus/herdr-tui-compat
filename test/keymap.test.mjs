import { test } from "node:test";
import assert from "node:assert/strict";
import { BINDINGS, HINTS, attentionTarget, helpRows, keyName, nextPane, resizeAction, resolveKey, tabInsets } from "../mods/tui-compat/keymap.js";

const event = (key, modifiers = {}, key_char) => ({ key, modifiers, key_char });
test("TUI defaults map to actual app commands, without bypassing confirmations", () => {
  for (const [key, command] of Object.entries({c:"tab.new",n:"tab.next",p:"tab.prev",T:"tab.rename",X:"tab.close",v:"pane.split","-":"pane.split",x:"pane.close",z:"pane.zoom",P:"pane.rename",N:"space.new",W:"space.rename",D:"space.close",q:"window.close"})) {
    assert.equal(resolveKey(key).command, command, key);
    assert.equal(resolveKey(key).args.confirmed, undefined);
  }
  assert.deepEqual(resolveKey("9").args, { index: 9 });
  assert.equal(resolveKey("0"), null);
  assert.deepEqual(resolveKey("alt-3").args, { index: 3 });
});
test("shifted letters, punctuation and Russian layout normalize consistently", () => {
  for (const [e, expected] of [[event("n",{shift:true}),"N"],[event("/",{shift:true}),"?"],[event("м",{},"м"),"v"],[event("т",{},"Т"),"N"],[event("и",{control:true}),"ctrl-b"],[event("tab",{shift:true}),"shift-tab"],[event("1",{alt:true}),"alt-1"],[event("/",{shift:true},"?"),"?"]]) assert.equal(keyName(e), expected);
  assert.equal(resolveKey(keyName(event("v",{control:true}))), null);
  assert.equal(resolveKey("left").args.direction,"left");
});
test("table has no duplicate keys and every listed dispatchable key resolves", () => {
  assert.equal(new Set(BINDINGS.map(b=>b.key)).size,BINDINGS.length);
  for (const b of BINDINGS.filter(b=>!["1–9","Alt+1–9"].includes(b.key))) assert.ok(resolveKey(b.key));
  assert.ok(HINTS.some(([key])=>key==="?"));
  assert.ok(resolveKey("[").note);
  assert.ok(resolveKey("e").note);
});
test("resize follows TUI directions and exit keys with no Shift acceleration", () => {
  for (const [key,direction] of Object.entries({h:"left",j:"down",k:"up",l:"right",left:"left",down:"down",up:"up",right:"right"})) {
    assert.deepEqual(resizeAction(key),{direction});
  }
  // TUI matches arrow key codes independently of modifiers, with one normal step.
  for (const modifiers of [{shift:true},{control:true},{alt:true},{platform:true},{control:true,shift:true}]) {
    assert.deepEqual(resizeAction(keyName(event("up",modifiers))),{direction:"up"});
  }
  for (const key of ["r","escape","enter","shift-enter","ctrl-escape"]) assert.deepEqual(resizeAction(key),{close:true});
  for (const key of ["q","H","J","K","L","R","ctrl-r","alt-r","ctrl-b","ctrl-shift-h","ctrl-c"]) assert.equal(resizeAction(key),null,key);
  assert.deepEqual(resizeAction("alt-h"),{direction:"left"});
  assert.deepEqual(resizeAction("ctrl-h"),{direction:"left"});
});
test("pane cycling is restricted to the current tab and skips layout blocks", () => {
  const list=[{pane:"p1",tab:"t1"},{pane:"other",tab:"t2"},{pane:"p2",tab:"t1"}];
  assert.equal(nextPane(list,{tab:"t1",pane:"p1"},-1),"p2");
  assert.equal(nextPane(list,{tab:"t1",pane:"p2"},1),"p1");
  assert.equal(nextPane(list,{tab:"t1",pane:null},1),null);
  assert.equal(nextPane(list,{tab:"t1",pane:"missing"},1),null);
});
test("attention chooses the freshest native blocked/done agent without mutating its input", () => {
  const list=Object.freeze([
    Object.freeze({address:"local/t1",status:"blocked",since:100,seq:100}),
    Object.freeze({address:"remote/t2",status:"done",since:200,seq:1}),
    Object.freeze({address:"remote/t3",status:"working",since:300,seq:300}),
    Object.freeze({address:"remote/t4",status:"idle",since:400,seq:400}),
  ]);
  assert.equal(attentionTarget(list,null),list[1]);
  assert.equal(attentionTarget([...list].reverse(),null),list[1]);
  assert.match(resolveKey("o").label,/Most recent/);
});
test("attention excludes the original terminal and focused agents, including agent blocks", () => {
  const list=[
    {address:"remote/t1",status:"blocked",since:300},
    {address:"remote/t2",status:"done",since:200,focused:true},
    {address:"local/t3",status:"blocked",since:100},
  ];
  assert.equal(attentionTarget(list,{terminal:"remote/t1"}),list[2]);
  assert.equal(attentionTarget(list,{terminal:null,agent:"remote/t1"}),list[2]);
  assert.equal(attentionTarget([list[0]],{terminal:"remote/t1"}),null);
  assert.equal(attentionTarget([list[1]],null),null);
  assert.equal(attentionTarget([],null),null);
});
test("attention uses seq for tied or unknown timestamps, with stable address tie-breaking", () => {
  const list=[
    {address:"remote/t2",status:"blocked",since:null,seq:20},
    {address:"remote/t1",status:"done",seq:10},
  ];
  assert.equal(attentionTarget(list,null),list[0]);
  list[1].since=1;
  assert.equal(attentionTarget(list,null),list[1], "known timestamps precede unknown ones");
  list[0].since=1;
  assert.equal(attentionTarget(list,null),list[0]);
  list[1].seq=20;
  assert.equal(attentionTarget(list,null),list[1]);
  assert.equal(attentionTarget([...list].reverse(),null),list[1]);
  assert.equal(attentionTarget([{address:"b",status:"done",since:NaN,seq:Infinity},{address:"a",status:"blocked"}],null).address,"a");
});
test("hint follows fixed sidebar, panel and status; hidden and inactive nodes do not count", () => {
  const tree={type:"row",divider:{width:1},children:[{id:"sidebar",size:{px:268}},{type:"column",children:[{size:{px:46}},{type:"row",children:[{content:{tab:"active"}},{size:{px:320},hidden:true}]},{size:{px:28}}]}]};
  assert.deepEqual(tabInsets(tree),{left:269,right:0,bottom:28});
  tree.children[0].hidden=true;
  assert.deepEqual(tabInsets(tree),{left:0,right:0,bottom:28});
  tree.children[1].children[1].children[1].hidden=false;
  assert.equal(tabInsets(tree).right,320);
  assert.equal(tabInsets({type:"row",children:[{}, {content:{tab:"active"}}]}),null);
  assert.equal(tabInsets({type:"stack",active:"other",children:[{id:"tab",content:{tab:"active"}},{id:"other"}]}),null);
});
test("help includes current app bindings and explicit unavailable features, and filters safely", () => {
  const native=[{section:"global",keys:"ctrl-shift-t",action:"tab.new"},{section:"terminal",keys:"ctrl-left",action:"send:\u001bb"},{section:"mod:tui-compat",keys:"ctrl-b",action:"tui-compat.send-prefix"}];
  assert.ok(helpRows("",native).some(r=>r.key==="ctrl-shift-t"));
  assert.equal(helpRows("send terminal",native)[0].label,"Send terminal key");
  assert.ok(helpRows("copy mode").some(r=>r.key==="["));
  assert.ok(helpRows("SPLIT").every(r=>r.label.toLowerCase().includes("split")));
  assert.equal(helpRows("nothingmatches").length,0);
});
