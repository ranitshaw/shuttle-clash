import {cleanAvatar} from './avatar-fields.js';
const token=()=>crypto.randomUUID().replaceAll('-','');
const seats=[{team:0,x:-1.45,z:-3.6},{team:1,x:1.45,z:3.6},{team:0,x:1.45,z:-3.6},{team:1,x:-1.45,z:3.6}];
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
function member(number,avatar){return {...seats[number],seat:number,key:token(),lastMove:0,avatar:cleanAvatar(avatar)};}
function playerAt(p,now){
 const m=p.motion,sign=p.team===0?1:-1;
 if(!m)return {x:p.x,z:p.z};
 const elapsed=clamp((Math.min(now,m.until)-m.at)/1000,0,.62);
 return {x:clamp(p.x+m.dx*elapsed*4.65*sign,-2.6,2.6),z:sign*clamp(p.z*sign+m.dz*elapsed*4.65,-5.9,-1.28)};
}
function settlePlayer(p,now){Object.assign(p,playerAt(p,now));p.motion=null;}
function send(state,id,now,message){return {serverTime:now,code:state.code,you:id,moveSeq:state.players.find(p=>p.seat===id)?.lastStream??0,players:state.players.map(({seat,team,x,z,avatar,paused,motion})=>({seat,team,x,z,avatar:cleanAvatar(avatar),paused:!!paused,motion:motion??null})),phase:state.phase,round:state.round||0,flight:state.flight,score:state.score,server:state.server,winner:state.winner,locked:!!state.locked,notice:state.notice,message};}
const receiving=(state,team)=>state.players.filter(p=>p.team===team);
function selectServer(st,team){
 const active=receiving(st,team).filter(p=>!p.paused);
 const pool=active.length?active:st.players.filter(p=>!p.paused);
 if(!pool.length)return null;
 return pool[Math.max(0,st.score[0]+st.score[1]-1)%pool.length].seat;
}
function serve(st,p,now,aim=0,from=null,smash=false){
 const opponents=receiving(st,1-p.team),active=opponents.filter(player=>!player.paused);
 const target=(active.length?active:opponents).sort((a,b)=>Math.abs(a.x-aim)-Math.abs(b.x-aim))[0];
 if(!target)return;
 const receiver=playerAt(target,now),sender=playerAt(p,now),tx=clamp(receiver.x+aim*.42,-2.6,2.6),tz=(1-2*p.team)*(smash?4.65:3.3);
 st.flight={start:now+140,end:now+(smash?1740:2460),team:p.team,seat:p.seat,from:from??{x:sender.x,y:1.25,z:sender.z},to:{x:tx,y:0,z:tz},arc:smash?1.25:2.6,smash};
 st.phase='rally';st.notice=smash?'Perfect timing · Smash!':from?'Nice return!':'Shuttle in play';
}
function position(f,now){const u=clamp((now-f.start)/(f.end-f.start),0,1);return {u,x:f.from.x+(f.to.x-f.from.x)*u,y:f.from.y*(1-u)+4*f.arc*u*(1-u),z:f.from.z+(f.to.z-f.from.z)*u};}
function hitInfo(st,p,now){
 const f=st.flight;if(st.phase!=='rally'||!f||f.team===p.team||p.paused)return null;
 const shot=position(f,now),sign=p.team===0?1:-1,assist=st.assisted&&p.seat===0;
 const current=playerAt(p,now),dx=Math.abs(shot.x-current.x),dz=Math.abs(shot.z-current.z);
 const can=shot.u>=(assist?.55:.59)&&shot.z*sign<0&&shot.y>=.11&&shot.y<=3.45&&dx<=(assist?2.48:1.95)&&dz<=(assist?2.85:2.3);
 const perfect=can&&dx<.86&&dz<1.55&&shot.y>=1.10&&shot.y<=2.44;
 return {shot,can,perfect};
}
function returnShot(st,p,now,aim,timing){
 p.pendingReturn=null;serve(st,p,now,aim,timing.shot,timing.perfect);
}
function advance(st,now){
 if(st.phase!=='rally')return false;
 const f=st.flight;
 if(now<=f.end+120){
  for(const p of st.players){
   const next=p.pendingReturn;
   if(!next||p.paused||next.flight!==f.start||next.until<now)continue;
   const timing=hitInfo(st,p,now-55);
   if(timing?.can){returnShot(st,p,now,next.aim,timing);return true;}
  }
  return false;
 }
 const pointTeam=st.flight.team;
 st.score[pointTeam]++;st.winner=st.score[pointTeam]>=7?pointTeam:null;
 st.server=selectServer(st,pointTeam);
 st.flight=null;st.phase=st.winner===null?'serve':'done';st.notice='Point to '+(pointTeam===0?'Jade':'Ember');return true;
}
function act(st,p,cmd,body,now){
 if(cmd==='lock'){
  if(p.seat!==0||st.phase!=='lobby')return [false,'Only the host can lock the lobby.'];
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
  if(p.seat!==0)return [false,'Only the host starts the match.'];
  if(!['lobby','done'].includes(st.phase))return [false,'The match is already running.'];
  if(st.players.length<2)return [false,'Invite at least one friend first.'];
  for(const player of st.players){player.paused=false;player.pendingReturn=null;player.motion=null;}
  st.round=(st.round||0)+1;st.phase='serve';st.server=0;st.score=[0,0];st.flight=null;st.winner=null;st.notice='Jade is serving';return [true];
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
   if(directional){const scale=Math.max(1,magnitude);p.motion={dx:dx/scale,dz:dz/scale,at:now,until:now+590};}
   return [true];
  }
  if(magnitude<.07||now-p.lastMove<125||!['rally','serve'].includes(st.phase))return [false];
  const scale=.64/Math.max(1,magnitude),sign=p.team===0?1:-1;
  settlePlayer(p,now);p.x=clamp(p.x+dx*scale*sign,-2.6,2.6);p.z=sign*clamp(p.z*sign+dz*scale,-5.9,-1.28);
  p.lastMove=now;return [true];
 }
 if(cmd==='swing'){
  const sign=p.team===0?1:-1,aim=clamp((Number(body.aim)||0)*sign,-1,1)*2.1;
  if(st.phase==='serve'&&p.seat===st.server){serve(st,p,now,aim);return [true];}
  if(st.phase!=='rally'||st.flight.team===p.team)return [false,'Wait for the other team’s shot.'];
  const timing=hitInfo(st,p,now-55);
  if(timing?.can){returnShot(st,p,now,aim,timing);return [true,st.notice];}
  const f=st.flight,assisted=st.assisted&&p.seat===0,buffer=assisted?690:650,first=f.start+(f.end-f.start)*(assisted?.55:.59);
  if(!(st.assisted&&p.seat===1)&&timing&&now+buffer>=first&&now<f.end-85){
   p.pendingReturn={flight:f.start,until:now+buffer,aim};return [true,'Early tap queued · stay near the shuttle'];
  }
  return [false,timing?.shot.u>=.59?'Move closer to the landing ring.':'Wait for the shuttle to cross the net.'];
 }
 return [false];
}

export {member,send,advance,act};
