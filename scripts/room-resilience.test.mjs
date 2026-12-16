import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {member} from '../server/rules.js';
import {handleRooms} from '../server/rooms.js';
import {roomNeedsRecovery,roomRequestLimit} from '../server/room-connection.js';
const motion=runInNewContext(readFileSync('web/motion.js','utf8')+'\nShuttleMotion');
test('isolated slow writes and short gaps do not stop play; repeated stale reads do',()=>{
 assert.equal(roomNeedsRecovery({failures:1,sinceFresh:2700}),false);
 assert.equal(roomNeedsRecovery({failures:3,sinceFresh:150}),false);
 assert.equal(roomNeedsRecovery({failures:2,sinceFresh:2700}),false);
 assert.equal(roomNeedsRecovery({failures:2,sinceFresh:3300}),true);
 assert.equal(roomNeedsRecovery({sinceFresh:4300}),false);
 assert.equal(roomNeedsRecovery({sinceFresh:5700}),true);
 assert.equal(roomNeedsRecovery({offline:true}),true);
 assert.ok(roomRequestLimit('move')<roomRequestLimit('state'));
});
test('a sudden remote position correction eases in rather than teleporting',()=>{
 let position={x:-1,z:0},last=position.x;
 const jitteredTargets=[0,0,0,1.3,1.3,1.3,1.3,.8,.8,.8,.8,.8];
 for(const x of jitteredTargets){
  position=motion.remote(position,{x,z:0},1/60);
  assert.ok(Math.abs(position.x-last)<=.103);
  last=position.x;
 }
 for(let i=0;i<45;i++)position=motion.remote(position,{x:.8,z:.6},1/60);
 assert.ok(Math.abs(position.x-.8)<.025&&Math.abs(position.z-.6)<.025);
});
function room(phase,expires,{compete=false}={}){
 const players=[member(0,{},'Host'),member(1,{},'Guest')],code='ABCDEFGH';
 let row={expires,version:0,data:{code,players,phase,server:0,flight:null,winner:null,score:[0,0]}};
 const store={async get(_,now){return row.expires>now?structuredClone(row):null;},async save(_,version,data,renewal){
  assert.equal(version,row.version);
  if(compete){row={...row,version:row.version+1};return false;}
  row={version:version+1,data:structuredClone(data),expires:renewal??row.expires};return true;
 }};
 const post=async(cmd,body={})=>(await handleRooms(new Request('https://test.invalid/api/'+cmd,{
  method:'POST',headers:{Origin:'https://test.invalid','Content-Type':'application/json'},
  body:JSON.stringify({code,key:players[0].key,...body})
 }),store)).json();
 return {post,read:()=>row};
}
test('ongoing rooms renew once near expiry; waiting and abandoned rooms keep their idle limit',async()=>{
 const almost=Date.now()+2500,active=room('serve',almost);
 const first=await active.post('state');
 assert.ok(first.expiresAt>Date.now()+7000000);assert.equal(first.you,0);assert.equal(first.phase,'serve');assert.equal(first.version,1);
 const second=await active.post('state');
 assert.equal(second.expiresAt,first.expiresAt);assert.equal(second.version,first.version);
 const idle=room('lobby',almost);
 const waiting=await idle.post('state');
 assert.equal(waiting.expiresAt,almost);assert.equal(waiting.version,0);
 const expired=await room('lobby',Date.now()-1).post('state');assert.equal(expired.reason,'room_expired');
});
test('a brief movement packet gap remains smooth and the ordered stop still wins',async()=>{
 const r=room('serve',Date.now()+7200000);
 const first=await r.post('move',{stream:true,seq:11,dx:.25,dz:0});
 const moving=first.players.find(p=>p.seat===0);
 assert.ok(moving.motion.until-moving.motion.at>=800);
 await new Promise(resolve=>setTimeout(resolve,105));
 const stopped=await r.post('move',{stream:true,seq:15,dx:0,dz:0});
 assert.equal(stopped.players.find(p=>p.seat===0).motion,null);
 const delayed=await r.post('move',{stream:true,seq:14,dx:1,dz:0});
 assert.equal(delayed.players.find(p=>p.seat===0).motion,null);
 assert.equal(delayed.moveSeq,15);
});

test('a competing room write does not fail state refresh or return speculative room data',async()=>{
 const expires=Date.now()+2500;
 const r=room('serve',expires,{compete:true});
 const snapshot=await r.post('state');assert.equal(snapshot.you,0);
 assert.equal(snapshot.version,1);assert.equal(snapshot.expiresAt,expires);
 assert.deepEqual(snapshot.score,[0,0]);assert.equal(snapshot.phase,'serve');
});

test('a retried racket tap cannot swing twice or spill over into the next point',async()=>{
 const r=room('serve',Date.now()+7200000);
 const packet={round:0,flight:null,score:[0,0],swingSeq:101,aim:1};
 const first=await r.post('swing',packet);assert.equal(first.phase,'rally');assert.equal(first.swingSeq,101);
 const retry=await r.post('swing',packet);assert.deepEqual(retry.flight,first.flight);assert.equal(retry.version,first.version);
 await new Promise(resolve=>setTimeout(resolve,Math.max(0,first.flight.end+150-Date.now())));
 const next=await r.post('swing',packet);
 assert.deepEqual(next.score,[1,0]);assert.equal(next.phase,'serve');assert.equal(next.flight,null);
});
