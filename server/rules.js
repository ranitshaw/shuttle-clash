import {cleanAvatar} from './avatar-fields.js';
const token=()=>crypto.randomUUID().replaceAll('-','');
const seats=[{team:0,x:-1.45,z:-3.6},{team:1,x:1.45,z:3.6},{team:0,x:1.45,z:-3.6},{team:1,x:-1.45,z:3.6}];
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
const teamLimit=2;
const teamNames=['Jade','Ember'];
function cleanPlayerName(value){
 return typeof value==='string'?[...value.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu,'').trim().replace(/\s+/gu,' ')].slice(0,24).join('').trim():'';
}
function member(number,avatar,name,side=seats[number].team){
 return {...seats[number],team:side,seat:number,key:token(),lastMove:0,avatar:cleanAvatar(avatar),name:cleanPlayerName(name)};
}
function placeTeams(st){
 for(const side of [0,1]){
  const roster=st.players.filter(p=>p.team===side).sort((a,b)=>a.seat-b.seat);
  roster.forEach((p,i)=>{const spawn=seats[side+i*2];p.x=spawn.x;p.z=spawn.z;});
 }
}
function nextTeam(st){
 const jade=receiving(st,0).length,ember=receiving(st,1).length;
 return jade<=ember?0:1;
}
function playerAt(p,now){
 const m=p.motion,sign=p.team===0?1:-1;
 if(!m)return {x:p.x,z:p.z};
 const elapsed=clamp((Math.min(now,m.until)-m.at)/1000,0,.86);
 return {x:clamp(p.x+m.dx*elapsed*4.65*sign,-2.6,2.6),z:sign*clamp(p.z*sign+m.dz*elapsed*4.65,-5.9,-1.28)};
}
function settlePlayer(p,now){Object.assign(p,playerAt(p,now));p.motion=null;}
const hostOf=state=>state.hostSeat??0;
function send(state,id,now,message){return {serverTime:now,code:state.code,you:id,hostSeat:hostOf(state),moveSeq:state.players.find(p=>p.seat===id)?.lastStream??0,swingSeq:state.players.find(p=>p.seat===id)?.lastSwingSeq??0,players:state.players.map(({seat,team,x,z,avatar,paused,motion,name})=>({seat,team,x,z,name:cleanPlayerName(name),avatar:cleanAvatar(avatar),paused:!!paused,motion:motion??null})),phase:state.phase,round:state.round||0,flight:state.flight,score:state.score,server:state.server,winner:state.winner,locked:!!state.locked,notice:state.notice,message};}
const receiving=(state,team)=>state.players.filter(p=>p.team===team);
function selectServer(st,team){
 const active=receiving(st,team).filter(p=>!p.paused);
 const pool=active.length?active:st.players.filter(p=>!p.paused);
 if(!pool.length)return null;
 return pool[Math.max(0,st.score[0]+st.score[1]-1)%pool.length].seat;
}
// Difficulty only applies to solo. Online play always uses the same rules for both teams.
const levels=Object.freeze({
 easy:{reach:2.48,depth:2.85,window:.54,buffer:690,pace:1,botSpeed:2.55,react:.29,botSwing:.77,missEvery:4},
 normal:{reach:1.66,depth:1.95,window:.59,buffer:370,pace:.93,botSpeed:3.25,react:.20,botSwing:.71,missEvery:7},
 hard:{reach:1.23,depth:1.55,window:.64,buffer:200,pace:.85,botSpeed:4.1,react:.14,botSwing:.66,missEvery:11},
 expert:{reach:.94,depth:1.25,window:.67,buffer:105,pace:.77,botSpeed:4.75,react:.10,botSwing:.62,missEvery:0}
});
const onlineTiming={reach:1.95,depth:2.3,window:.57,buffer:600,pace:1};
const soloLevel=(st)=>Object.hasOwn(levels,st.difficulty)?levels[st.difficulty]:null;
function timingFor(st,p){const level=soloLevel(st);return level&&p.seat===0?level:onlineTiming;}
const aimDirection=value=>value===-1||value===1?value:0;
function height(fromY,arc,s){return fromY*(1-s)+4*arc*s*Math.pow(1-s,.74);}
function serve(st,p,now,aim=0,from=null,smash=false){
 if(!st.players.some(other=>other.team!==p.team))return;
 const sign=p.team===0?1:-1,side=aimDirection(aim);
 const sender=playerAt(p,now),origin=from??{x:sender.x,y:1.25,z:sender.z};
 const tx=sign*side*(from?2.48:2.38);
 const tz=sign*(from?(side?(smash?5.10:6.38):(smash?4.45:4.03)):(side?5.53:3.68));
 const span=Math.hypot(tx-origin.x,tz-origin.z);
 const speed=smash?8.9:5.35,pace=soloLevel(st)?.pace??1;
 const duration=Math.round(clamp((.89+span/speed)*1000,smash?1160:1680,smash?1730:2710)*pace);
 const crossing=-origin.z/(tz-origin.z);
 // Keep the shot above the tape even on a long diagonal. Smashes have a flatter arc.
 const clearance=(1.69-origin.y*(1-crossing))/(4*crossing*Math.pow(1-crossing,.74));
 const arc=Math.max(clearance,smash?.94:from?(side?1.94:1.77):2.06);
 st.flight={start:now+90,end:now+90+duration,team:p.team,seat:p.seat,from:origin,to:{x:tx,y:0,z:tz},arc,drag:smash?1.05:.57,smash};
 st.phase='rally';st.notice=smash?'Perfect timing · Smash!':from?'Nice return!':'Shuttle in play';
}
function position(f,now){
 const u=clamp((now-f.start)/(f.end-f.start),0,1);
 // Legacy in-progress rooms keep the old curve until their next shot.
 const s=f.drag?-Math.expm1(-f.drag*u)/-Math.expm1(-f.drag):u;
 return {u,x:f.from.x+(f.to.x-f.from.x)*s,y:f.drag?height(f.from.y,f.arc,s):f.from.y*(1-u)+4*f.arc*u*(1-u),z:f.from.z+(f.to.z-f.from.z)*s};
}
function hitInfo(st,p,now){
 const f=st.flight;if(st.phase!=='rally'||!f||f.team===p.team||p.paused)return null;
 const shot=position(f,now),sign=p.team===0?1:-1,limits=timingFor(st,p);
 const current=playerAt(p,now),dx=Math.abs(shot.x-current.x),dz=Math.abs(shot.z-current.z);
 const can=shot.u>=limits.window&&shot.z*sign<0&&shot.y>=.11&&shot.y<=3.45&&dx<=limits.reach&&dz<=limits.depth;
 const perfect=can&&dx<.78&&dz<1.35&&shot.y>=1.10&&shot.y<=2.44;
 return {shot,can,perfect,distance:dx*dx+dz*dz};
}
function returnShot(st,p,now,aim,timing){
 p.pendingReturn=null;serve(st,p,now,aim,timing.shot,timing.perfect);
}
function advance(st,now){
 if(st.phase!=='rally')return false;
 const f=st.flight;
 if(now<=f.end+120){
  const candidates=[];
  for(const p of st.players){
   const next=p.pendingReturn;
   if(!next||p.paused||next.flight!==f.start||next.until<now)continue;
   const timing=hitInfo(st,p,now-55);
   if(timing?.can)candidates.push({p,next,timing});
  }
  candidates.sort((a,b)=>a.timing.distance-b.timing.distance||(a.next.at??0)-(b.next.at??0)||a.p.seat-b.p.seat);
  if(!candidates.length)return false;
  const {p,next,timing}=candidates[0];returnShot(st,p,now,next.aim,timing);return true;
 }
 const pointTeam=st.flight.team;
 st.score[pointTeam]++;st.winner=st.score[pointTeam]>=7?pointTeam:null;
 st.server=selectServer(st,pointTeam);
 st.flight=null;st.phase=st.winner===null?'serve':'done';st.notice='Point to '+(pointTeam===0?'Jade':'Ember');return true;
}
function act(st,p,cmd,body,now){
 if(cmd==='lobby'){
  if(st.phase!=='lobby')return [false,'The match has started. Lobby settings are locked.'];
  const changeTeam=Object.hasOwn(body,'team'),changeName=Object.hasOwn(body,'name'),changeLook=Object.hasOwn(body,'avatar');
  if(Number(changeTeam)+Number(changeName)+Number(changeLook)!==1)return [false,'Choose one lobby setting to update.'];
  if(changeLook){
   const avatar=cleanAvatar(body.avatar);
   if(Object.keys(avatar).every(key=>cleanAvatar(p.avatar)[key]===avatar[key]))return [false];
   p.avatar=avatar;return [true];
  }
  if(changeTeam){
   if(body.team!==0&&body.team!==1)return [false,'Choose Jade or Ember.'];
   if(p.team===body.team)return [false];
   if(receiving(st,body.team).length>=teamLimit)return [false,teamNames[body.team]+' is full. Choose the other team.'];
   p.team=body.team;placeTeams(st);return [true];
  }
  const name=cleanPlayerName(body.name);
  if(!name)return [false,'Enter a display name.'];
  if(name===p.name)return [false];
  p.name=name;return [true];
 }
 if(cmd==='leave'){
  st.players=st.players.filter(player=>player!==p);
  if(!st.players.length){st.closed=true;return [true];}
  if(hostOf(st)===p.seat)st.hostSeat=st.players[0].seat;
  if(st.phase==='lobby'){placeTeams(st);return [true];}
  if(['serve','rally'].includes(st.phase)){
   if(!receiving(st,p.team).length){
    st.phase='done';st.winner=1-p.team;st.flight=null;st.server=null;st.notice='Match ended · the other team wins by forfeit.';
   }else if(st.server===p.seat){st.server=selectServer(st,p.team);}
  }
  return [true];
 }
 if(cmd==='lock'){
  if(p.seat!==hostOf(st)||st.phase!=='lobby')return [false,'Only the host can lock the lobby.'];
  st.locked=!st.locked;return [true];
 }
 if(cmd==='pause'){
  if(!['serve','rally'].includes(st.phase))return [false,'Pause is only available during a match.'];
  if(typeof body.paused!=='boolean')return [false];
  p.paused=body.paused;if(p.paused){p.pendingReturn=null;settlePlayer(p,now);}
  if(st.phase==='serve'&&(st.server===null||st.players.find(v=>v.seat===st.server)?.paused))st.server=selectServer(st,p.team);
  return [true];
 }
 if(p.paused&&['move','swing'].includes(cmd))return [false,'Resume to play.'];
 if(cmd==='start'){
  if(p.seat!==hostOf(st))return [false,'Only the host starts the match.'];
  if(!['lobby','done'].includes(st.phase))return [false,'The match is already running.'];
  if(st.players.length<2)return [false,'Invite at least one friend first.'];
  if(!receiving(st,0).length||!receiving(st,1).length)return [false,'Put at least one player on each team.'];
  placeTeams(st);
  for(const player of st.players){player.paused=false;player.pendingReturn=null;player.motion=null;}
  st.round=(st.round||0)+1;st.phase='serve';st.server=receiving(st,0).sort((a,b)=>a.seat-b.seat)[0].seat;st.score=[0,0];st.flight=null;st.winner=null;st.notice='Jade is serving';return [true];
 }
 if(cmd==='move'){
  const {dx,dz}=body;
  if(!Number.isFinite(dx)||!Number.isFinite(dz)||Math.abs(dx)>1||Math.abs(dz)>1)return [false,'Invalid movement direction.'];
  const magnitude=Math.hypot(dx,dz);
  if(body.stream===true){
   const seq=body.seq;if(!Number.isSafeInteger(seq)||seq<=0||seq<=(p.lastStream??0)||!['rally','serve'].includes(st.phase))return [false];
   const directional=magnitude>.035;
   if(directional&&now-(p.lastMove??0)<55)return [false];
   settlePlayer(p,now);p.lastStream=seq;p.lastMove=now;
   if(directional){const scale=Math.max(1,magnitude);p.motion={dx:dx/scale,dz:dz/scale,at:now,until:now+820};}
   return [true];
  }
  if(magnitude<.07||now-p.lastMove<125||!['rally','serve'].includes(st.phase))return [false];
  const scale=.64/Math.max(1,magnitude),sign=p.team===0?1:-1;
  settlePlayer(p,now);p.x=clamp(p.x+dx*scale*sign,-2.6,2.6);p.z=sign*clamp(p.z*sign+dz*scale,-5.9,-1.28);
  p.lastMove=now;return [true];
 }
 if(cmd==='swing'){
  const aim=aimDirection(body.aim);
  // Ignore delayed taps meant for a previous flight or match. Legacy clients may omit these fields.
  if(!soloLevel(st)&&(body.round!==undefined&&body.round!==(st.round??0)||
    body.flight!==undefined&&body.flight!==(st.flight?.start??null)))return [false,'That shot has already ended.'];
  const tagged=!soloLevel(st)&&body.swingSeq!==undefined;
  if(tagged&&(!Number.isSafeInteger(body.swingSeq)||body.swingSeq<=0||
   body.round!==(st.round??0)||body.flight!==(st.flight?.start??null)||
   !Array.isArray(body.score)||body.score.length!==2||body.score.some((n,i)=>n!==st.score[i])))return [false,'That shot has already ended.'];
  if(tagged&&body.swingSeq<=(p.lastSwingSeq??0))return [false];
  function accepted(message){if(tagged)p.lastSwingSeq=body.swingSeq;return [true,message];}
  if(st.phase==='serve'&&p.seat===st.server){serve(st,p,now,aim);return accepted();}
  if(st.phase!=='rally'||st.flight.team===p.team)return [false,'Wait for the other team’s shot.'];
  const timing=hitInfo(st,p,now-55);
  if(timing?.can){returnShot(st,p,now,aim,timing);return accepted(st.notice);}
  const f=st.flight,limits=timingFor(st,p),buffer=limits.buffer,first=f.start+(f.end-f.start)*limits.window;
  if(!(soloLevel(st)&&p.seat===1)&&timing&&now+buffer>=first&&now<f.end-85){
   p.pendingReturn={flight:f.start,until:now+buffer,at:now,aim};return accepted('Early tap queued · stay near the shuttle');
  }
  return [false,timing?.shot.u>=limits.window?'Move closer to the landing ring.':'Wait for the shuttle to cross the net.'];
 }
 return [false];
}

export {member,send,advance,act,placeTeams,nextTeam};
