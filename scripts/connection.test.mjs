import assert from 'node:assert/strict';
import test from 'node:test';
import {roomConnection,roomDelay} from '../server/room-connection.js';
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('polls less in idle rooms, backs off transient failures and respects Retry-After',()=>{
 assert.ok(roomDelay('rally')<roomDelay('serve'));
 assert.ok(roomDelay('serve')<roomDelay('lobby'));
 assert.equal(roomDelay('serve',1),420);
 assert.equal(roomDelay('rally',2),840);
 assert.equal(roomDelay('rally',12),4500);
 assert.equal(roomDelay('rally',1,7500),7500);
});
function harness(){
 let timer=null,eligible=true,calls=[],results=[],failures=[];
 const link=roomConnection({
  read:signal=>new Promise((resolve,reject)=>calls.push({resolve,reject,signal})),
  onSuccess:(snap,recovered)=>results.push([snap,recovered]),
  onFailure:(e,n)=>failures.push([e,n]),
  eligible:()=>eligible,phase:()=> 'rally',jitter:()=>0,
  setTimer:(fn,time)=>timer={fn,time},clearTimer:()=>timer=null
 });
 return {link,calls,results,failures,get timer(){return timer;},eligible(v){eligible=v;},tick(){const t=timer;assert.ok(t);timer=null;t.fn();}};
}
test('keeps the same poll session through outages and avoids overlapping refreshes',async()=>{
 const h=harness();h.link.start();h.tick();
 h.link.resume();h.link.resume();assert.equal(h.calls.length,1);
 h.calls[0].reject(new Error('network lost'));await flush();
 assert.equal(h.failures[0][1],1);assert.equal(h.timer.time,420);
 h.tick();h.calls[1].reject(new Error('timeout'));await flush();assert.equal(h.timer.time,840);
 h.link.resume();assert.equal(h.timer.time,0);
 h.tick();h.calls[2].resolve({seat:3,score:[3,5]});await flush();
 assert.deepEqual(h.results,[[{seat:3,score:[3,5]},true]]);
 assert.equal(h.timer.time,235);
});
test('does not send while offline or hidden and ignores late responses from an old room',async()=>{
 const h=harness();h.link.start();h.tick();
 h.eligible(false);h.link.suspend();h.calls[0].reject(new Error('offline'));await flush();
 assert.equal(h.timer,null);
 h.eligible(true);h.link.resume();h.tick();
 h.link.stop();h.link.start();h.tick();
 h.calls[1].resolve({seat:0,score:[2,0]});await flush();assert.equal(h.results.length,0);
 h.calls[2].resolve({seat:1,score:[0,1]});await flush();assert.deepEqual(h.results,[[{seat:1,score:[0,1]},false]]);
});

test('a network handoff cancels the hanging request and resumes immediately in the same seat',async()=>{
 const h=harness();h.link.start();h.tick();
 h.link.refresh();assert.equal(h.calls[0].signal.aborted,true);
 assert.equal(h.timer.time,0);h.tick();
 h.calls[1].resolve({seat:2,score:[2,6]});await flush();
 h.calls[0].resolve({seat:2,score:[2,5]});await flush();
 assert.deepEqual(h.results,[[{seat:2,score:[2,6]},false]]);
 assert.equal(h.failures.length,0);
});
