'use strict';
const by=id=>document.getElementById(id), c=by('court'),g=c.getContext('2d'),colors=['#b6f681','#ffac8d'],team=['Jade','Ember'];
const sideways=matchMedia('(orientation:portrait) and (max-width:650px), (orientation:portrait) and (pointer:coarse)');
const defaults={stick:100,racket:100,aim:100,look:100,swap:false,stickMode:'floating',stickView:'normal',racketView:'normal',aimView:'normal',crowd:false};
const controlData={...defaults};let settingsOpener=null;
try{const raw=JSON.parse(localStorage.getItem('shuttle-controls'));for(const field of document.querySelectorAll('[data-control]')){const n=Number(raw?.[field.dataset.control]);if(Number.isFinite(n)&&n>=+field.min&&n<=+field.max)controlData[field.dataset.control]=n;}controlData.swap=raw?.swap===true;controlData.crowd=raw?.crowd===true;controlData.stickMode=raw?.stickMode==='fixed'?'fixed':'floating';for(const key of ['stickView','racketView','aimView']){if(['normal','bold','hidden'].includes(raw?.[key]))controlData[key]=raw[key];}}catch{}
let lookYaw=0,lookPitch=0,lookPointer=null,lookX=0,lookY=0,lookStart=0,lookTravel=0,lastTap=0;
let solo=null,soloPaused=0,localPause=false,session=null,state=null,offset=0,lastReq=0,sequence=0,generation=0,aim=0,anim=0,cam=null,notice='',busy=false;
let roomQuery=new URLSearchParams(location.search).get('room')?.toUpperCase();if(roomQuery)by('code').value=roomQuery.slice(0,8);
const tag=new URLSearchParams(location.hash.slice(1)),deviceHost=tag.get('seat')||tag.get('host');
const privateHost=deviceHost&&/^[a-f0-9]{32}$/.test(deviceHost)&&roomQuery&&/^[A-HJ-KM-NP-Z2-9]{8}$/.test(roomQuery)?{code:roomQuery,key:deviceHost}:null;
if(tag.has('seat')||tag.has('host'))history.replaceState(null,'',location.pathname+location.search);
const tabSeat='shuttle-seat',lastSeat='shuttle-last-seat',byRoom='shuttle-seats-by-room';
let lastVersion=-1,bestTransit=Infinity,lastGoodRoomAt=0,lastMoveSnapshotAt=-Infinity;
function status(x){say(by('status'),x);}
function validSeat(v){return v&&/^[A-HJ-KM-NP-Z2-9]{8}$/.test(v.code)&&/^[a-f0-9]{32}$/.test(v.key)&&(v.expiresAt>0?Date.now()<v.expiresAt:!v.savedAt||Date.now()-v.savedAt<2*60*60*1000)?v:null;}
function readSeat(store,key){try{return validSeat(JSON.parse(store.getItem(key)));}catch{return null;}}
function roomSeats(){try{return Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(byRoom))||{}).filter(([,v])=>validSeat(v)));}catch{return {};}}
function seatFor(code){
 const tab=readSeat(sessionStorage,tabSeat),last=readSeat(localStorage,lastSeat),saved=roomSeats()[code];
 // An explicitly joined seat belongs to this tab, even if another tab is the host.
 if(tab?.code===code)return tab;
 const list=[saved,last].filter(v=>v?.code===code);
 return list.find(v=>v.isHost??v.seat===0)||list[0]||null;
}
function rememberSeat(v,fromLobby=false){
 if(!v)return;const entry={code:v.code,key:v.key,seat:v.seat,isHost:v.isHost??v.seat===0,savedAt:v.savedAt||Date.now(),expiresAt:v.expiresAt||0,fromLobby};
 try{if(fromLobby)sessionStorage.removeItem(tabSeat);else sessionStorage.setItem(tabSeat,JSON.stringify(entry));}catch{}
 try{
  localStorage.setItem(lastSeat,JSON.stringify(entry));
  const map=roomSeats();if(!(map[entry.code]?.isHost??map[entry.code]?.seat===0)||entry.isHost||map[entry.code]?.key===entry.key)map[entry.code]=entry;
  localStorage.setItem(byRoom,JSON.stringify(Object.fromEntries(Object.entries(map).sort((a,b)=>(b[1].savedAt||0)-(a[1].savedAt||0)).slice(0,12))));
 }catch{}
}
function forgetSeat(v){
 try{
  sessionStorage.removeItem(tabSeat);if(readSeat(localStorage,lastSeat)?.key===v?.key)localStorage.removeItem(lastSeat);
  const map=roomSeats();if(v?.key&&map[v.code]?.key===v.key){delete map[v.code];localStorage.setItem(byRoom,JSON.stringify(map));}
 }catch{}
}
function updateRejoin(){by('rejoin').hidden=!(roomQuery?seatFor(roomQuery)||readSeat(localStorage,lastSeat):readSeat(localStorage,lastSeat));}
async function api(cmd,extra={},externalSignal){
 const sent=Date.now(),seq=++sequence,gen=generation,controller=new AbortController();
 const abort=()=>controller.abort(),deadline=setTimeout(abort,roomRequestLimit(cmd));
 if(externalSignal?.aborted)abort();else externalSignal?.addEventListener('abort',abort,{once:true});
 let res,val;
 try {
  res=await fetch('/api/'+cmd,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...session,...extra}),signal:controller.signal});
  val=await res.json().catch(()=>null);
 }finally{clearTimeout(deadline);externalSignal?.removeEventListener('abort',abort);}
 if(gen!==generation||externalSignal?.aborted)return;
 if(res.ok&&cmd==='leave'&&val?.left===true&&val.code===session?.code)return val;
 if(!res.ok||!val||!Array.isArray(val.players)){
  const error=new Error(val?.error||'Room connection interrupted.');error.status=res.status;error.reason=val?.reason;
  const retry=res.headers.get('Retry-After'),seconds=Number(retry);
  error.retryAfter=retry?Number.isFinite(seconds)?Math.max(0,seconds*1000):Math.max(0,Date.parse(retry)-Date.now())||0:0;
  throw error;
 }
 if(session&&val.code!==session.code)return;
 if(cmd==='create'||cmd==='join'){session={code:val.code,key:val.key,seat:val.you,isHost:val.you===(val.hostSeat??0),savedAt:Date.now(),expiresAt:val.expiresAt||0};rememberSeat(session);lastReq=0;lastVersion=-1;bestTransit=Infinity;}
 lastGoodRoomAt=performance.now();
 if(reconnecting)recoverSeat(val);
 const version=Number.isSafeInteger(val.version)?val.version:0;
 if(version>lastVersion||(version===lastVersion&&seq>=lastReq)){
  if(cmd==='move')lastMoveSnapshotAt=lastGoodRoomAt;
  if(Number.isSafeInteger(val.swingSeq))swingSeq=Math.max(swingSeq,val.swingSeq);
  if(state&&state.round!==val.round){visuals.clear();predicted=null;pendingStop=null;cam=null;}
  if(session&&Number.isFinite(val.expiresAt)&&val.expiresAt>0&&session.expiresAt!==val.expiresAt){
   session={...session,expiresAt:val.expiresAt};rememberSeat(session);
  }
  lastReq=seq;lastVersion=version;if(Number.isSafeInteger(val.moveSeq)){moveSeq=Math.max(moveSeq,val.moveSeq);if(pendingStop&&val.moveSeq>=pendingStop.seq)pendingStop=null;}
  if(state&&(state.phase!==val.phase||state.round!==val.round||state.flight?.start!==val.flight?.start))notice='';
  if(state?.flight&&val.flight&&state.flight.team!==val.flight.team&&val.flight.seat===val.you){anim=performance.now();notice=val.notice||'';}
  const received=Date.now(),serverEnd=val.serverSentAt??val.serverTime;
  const transit=Math.max(0,received-sent-Math.max(0,serverEnd-val.serverTime));
  const sample=(val.serverTime+serverEnd-sent-received)/2;
  bestTransit=Math.min(bestTransit,transit);
  if(!state)offset=sample;else if(transit<=bestTransit+200)offset+=clamp(sample-offset,-65,65)*.22;
  state=val;if(val.message)notice=val.message;paint();
 }
 return val;
}
let reconnecting=false,hardOffline=false;
function connectionMessage(message='',slow=false){
 for(const id of ['lobby-connection','match-connection']){
  const el=by(id);say(el,message);el.hidden=!message;el.classList.toggle('is-slow',slow);
 }
}
function markInterrupted(){
 const offline=navigator.onLine===false;
 if(reconnecting&&hardOffline===offline)return;
 reconnecting=true;hardOffline=offline;
 if(offline){queuedMotion=null;queuedStop=null;stopSteer();stopLook();predicted=null;pendingStop=null;}
 connectionMessage(offline?'Offline · seat saved':state&&['rally','serve'].includes(state.phase)?'Connection slow · retrying':'Reconnecting… your seat is saved.',!offline&&!!state&&['rally','serve'].includes(state.phase));
}
function networkFailure(e){
 if(e?.reason==='room_expired'||e?.reason==='seat_missing'){leave(e.message,true);return;}
 if(navigator.onLine===false)markInterrupted();
 // The regular state loop owns retry backoff. Failed aim/movement packets
 // must not cause extra polling while the connection is already congested.
}
function recoverSeat(val,recovered=false){
 if(!val||!session)return;
 const wasInterrupted=reconnecting;
 if(wasInterrupted&&hardOffline){predicted=cam?{x:cam.x,z:cam.z}:null;pendingStop=null;bestTransit=Infinity;}
 const isHost=val.you===(val.hostSeat??0),changed=session.seat!==val.you||session.isHost!==isHost;
 if(changed)session={...session,seat:val.you,isHost};
 if(wasInterrupted||recovered||changed)rememberSeat(session);
 if(wasInterrupted||recovered)status('');
 if(wasInterrupted){reconnecting=false;hardOffline=false;connectionMessage('');if(state?.phase==='lobby')paint();}
}
const link=roomConnection({
 read:signal=>api('state',{},signal),
 phase:()=>state?.phase,
 fresh:()=>!reconnecting&&performance.now()-lastMoveSnapshotAt<290,
 eligible:()=>!!session&&!solo&&!document.hidden&&navigator.onLine!==false,
 onSuccess:recoverSeat,
 onFailure(e,failures){
  if(e?.reason==='room_expired'||e?.reason==='seat_missing'){leave(e.message,true);return;}
  if(roomNeedsRecovery({failures,sinceFresh:performance.now()-lastGoodRoomAt,offline:navigator.onLine===false}))markInterrupted();
 }
});
function watch(){link.start();}
function reconnect(saved){
 if(!saved||busy||session)return;
 generation++;predicted=null;lastGoodRoomAt=performance.now();lastMoveSnapshotAt=-Infinity;session=saved;state=null;lastVersion=-1;lastReq=0;bestTransit=Infinity;
 markInterrupted();watch();
}
function enter(cmd,code){
 if(busy||session)return;
 const known=code?seatFor(code):null;
 if(cmd==='join'&&known?.code===code){reconnect(known);return;}
 busy=true;status('Connecting…');api(cmd,{...(code?{code}:{}),avatar:avatars.look(),name:by('player-name').value}).then(v=>{if(!v)return;window.shuttleProfile?.saveName(v.players.find(p=>p.seat===v.you)?.name||'');status('');watch();}).catch(e=>status(e.message)).finally(()=>busy=false);
}
function stageRecord(){
 if(state?.phase!=='done')return;const me=state.players.find(p=>p.seat===state.you);
 const id=solo?solo.localId:state.code+':'+(state.round||0);
 if(id&&me)document.dispatchEvent(new CustomEvent('match-finished',{detail:{id,mode:solo?'solo':'online',won:state.winner===me.team,you:state.score[me.team],other:state.score[1-me.team]}}));
}
function act(cmd,extra={}){if(['move','swing'].includes(cmd)&&(localPause||by('arena').classList.contains('layout-editing')))return;if(solo){const [changed,msg]=soloRules.act(solo,solo.players[0],cmd,extra,Date.now());if(msg)notice=msg;if(changed)paint();return;}if(!session||navigator.onLine===false||(reconnecting&&!['move','swing'].includes(cmd)))return;api(cmd,extra).catch(networkFailure);}
const fullArena=by('arena'),fullRoot=document.documentElement,orientation=window.screen?.orientation;
let orientationLocked=false,fullBusy=false;
const isFull=()=>document.fullscreenElement===fullRoot||document.webkitFullscreenElement===fullRoot;
function fullHelp(message=''){
 const box=by('fullscreen-help');box.textContent=message;box.hidden=!message;
}
function reflectFull(){
 const active=isFull(),caption=active?'Exit fullscreen':'Fullscreen',button=by('fullscreen'),end=by('end-fullscreen');
 fullArena.classList.toggle('game-fullscreen',active);
 by('fullscreen-label').textContent=caption;button.setAttribute('aria-label',caption);
 end.textContent=caption;for(const b of [button,end])b.setAttribute('aria-pressed',String(active));
 if(!active&&orientationLocked){orientationLocked=false;try{orientation?.unlock?.();}catch{}}
 if(active)fullHelp();
}
async function exitFull(){
 if(!isFull())return;
 const exit=document.exitFullscreen||document.webkitExitFullscreen;
 if(exit)try{await exit.call(document);}catch{}
 reflectFull();
}
async function toggleFull(){
 if(fullBusy)return;
 if(isFull()){await exitFull();return;}
 const enter=fullRoot.requestFullscreen||fullRoot.webkitRequestFullscreen;
 if(!enter||document.fullscreenEnabled===false){fullHelp('Fullscreen isn’t available here. Open this game directly in Chrome and try again.');return;}
 fullBusy=true;fullHelp();stopSteer();stopLook();
 try {
  if(fullRoot.requestFullscreen)await enter.call(fullRoot,{navigationUI:'hide'});
  else await enter.call(fullRoot);
  reflectFull();
  if(isFull()&&(matchMedia('(pointer: coarse)').matches||sideways.matches)&&orientation?.lock){
   try{await orientation.lock('landscape');orientationLocked=true;reflectFull();}catch{/* Keep CSS landscape if the browser declines an orientation lock. */}
  }
 }catch{fullHelp('This browser window blocked fullscreen. Open the game directly in Chrome and try again.');}
 finally{fullBusy=false;}
}
for(const id of ['fullscreen','end-fullscreen'])by(id).addEventListener('click',toggleFull);
for(const name of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(name,reflectFull);
function leave(msg='',forget=false){
 const old=session;
 if(by('leave-room-dialog').open)by('leave-room-dialog').close();
 by('host-copy-value').hidden=true;by('host-copy-value').value='';
 if(old&&!forget){
  if(!solo&&['rally','serve'].includes(state?.phase))void api('pause',{paused:true}).catch(()=>{});
  rememberSeat(old,true);
 }else if(old&&forget)forgetSeat(old);
 void exitFull();fullHelp();closeControls(false);setAim(0);resetLook();solo=null;soloPaused=0;localPause=false;predicted=null;ArenaArt.reset();visuals.clear();rosterSignature='';generation++;
 link.stop();stopSteer();session=null;state=null;reconnecting=false;hardOffline=false;lastMoveSnapshotAt=-Infinity;connectionMessage('');cam=null;notice='';lastVersion=-1;lastReq=0;
 moveCustomizer(false);delete by('room-name').dataset.identity;document.body.classList.remove('match-open');by('arena').hidden=true;by('lobby').hidden=false;by('waiting').hidden=true;by('entry').hidden=false;status(msg);updateRejoin();
}
let rosterSignature='',lobbyBusy=false;
const displayName=p=>p.name||'Player '+(p.seat+1);
function moveCustomizer(inRoom){
 const panel=by('player-customizer'),target=by(inRoom?'room-customizer':'entry-customizer');
 if(panel.parentElement!==target){target.append(panel);panel.open=false;}
 by('save-room-look').hidden=!inRoom;
}
async function updateLobby(extra){
 if(lobbyBusy||reconnecting||!session||state?.phase!=='lobby')return;
 lobbyBusy=true;paint();say(by('lobby-action-status'),'');
 try{
  const val=await api('lobby',extra);
  if(!val)return;
  const current=val.players.find(p=>p.seat===val.you);
  if(val.message){say(by('avatar' in extra?'room-look-status':'lobby-action-status'),val.message);return;}
  if('name' in extra){by('room-name').value=current.name;window.shuttleProfile?.saveName(current.name);say(by('lobby-action-status'),'Name updated for this room.');}
  else if('avatar' in extra){avatars.useLook(current.avatar);say(by('room-look-status'),'Look saved for this match.');}
  else say(by('lobby-action-status'),'You’re on '+team[current.team]+'.');
 }catch(e){say(by('avatar' in extra?'room-look-status':'lobby-action-status'),e.message);networkFailure(e);}
 finally{lobbyBusy=false;if(state?.phase==='lobby')paint();}
}
by('apply-room-look').onclick=()=>{say(by('room-look-status'),'Saving…');void updateLobby({avatar:avatars.look()});};
by('room-name-form').onsubmit=e=>{e.preventDefault();void updateLobby({name:by('room-name').value});};
for(const [i,id] of ['choose-jade','choose-ember'].entries())by(id).onclick=()=>void updateLobby({team:i});
function say(el,text){const str=String(text);if(el.textContent!==str)el.textContent=str;}
function paint(){
 const inCourt=state.phase!=='lobby',me=state.players.find(p=>p.seat===state.you),host=me.seat===(state.hostSeat??0);
 document.body.classList.toggle('match-open',inCourt);by('lobby').hidden=inCourt;by('arena').hidden=!inCourt;by('waiting').hidden=inCourt;by('entry').hidden=true;
 if(!inCourt){
  say(by('room-code'),state.code);by('host-options').hidden=false;by('lock').hidden=!host;say(by('lock'),state.locked?'Unlock room':'Lock room');by('start').hidden=!host;
  moveCustomizer(true);by('apply-room-look').disabled=lobbyBusy||reconnecting;
  const sides=team.map((_,i)=>state.players.filter(p=>p.team===i)),ready=sides.every(players=>players.length>0);
  by('start').disabled=!ready||reconnecting;
  const identity=state.code+':'+me.seat,field=by('room-name');
  if(field.dataset.identity!==identity){
   field.dataset.identity=identity;
   field.value=me.name||by('player-name').value;avatars.useLook(me.avatar);say(by('room-look-status'),'');
   say(by('lobby-action-status'),'');
  }
  const signature=JSON.stringify([identity,state.hostSeat,state.players.map(p=>[p.seat,p.team,p.name])]);
  for(const [i,id] of ['jade','ember'].entries()){
   const side=sides[i],chosen=i===me.team,full=side.length>=2,button=by('choose-'+id);
   say(by(id+'-count'),side.length+'/2');
   button.disabled=chosen||full||lobbyBusy||reconnecting;
   button.setAttribute('aria-pressed',String(chosen));
   say(button,chosen?'Your team':full?'Team full':'Join '+team[i]);
   if(signature!==rosterSignature){
    const names=side.map(p=>displayName(p)+(p.seat===me.seat?' (you)':'')+(p.seat===(state.hostSeat??0)?' · Host':''));
    by(id+'-roster').replaceChildren(...(names.length?names:['Open spots']).map(name=>{const li=document.createElement('li');li.textContent=name;return li;}));
   }
  }
  rosterSignature=signature;
  say(by('lobby-hint'),(state.locked?'Room locked to new players. ':'')+(!ready?'At least one player is needed on each team.':host?'Teams ready. Start when everyone is set.':'Waiting for the host to start.'));
 }
 ArenaArt.score(state.score,controlData.crowd);say(by('jade'),state.score[0]);say(by('ember'),state.score[1]);say(by('opponent-name'),solo?'CPU':'EMBER');say(by('who'),solo?'SOLO · '+solo.difficulty.toUpperCase():team[me.team]+' · '+displayName(me));
 const isPaused=inCourt&&state.phase!=='done'&&(solo?localPause:me.paused);
 const pauseCard=by('pause-card'),wasOpen=!pauseCard.hidden;pauseCard.hidden=!isPaused;
 by('pause-match').setAttribute('aria-pressed',String(!!isPaused));
 if(isPaused||state.phase==='done')closeAim();
 if(isPaused){say(by('pause-note'),solo?'The solo match is paused.':'Your controls are paused. Other players can keep playing and scoring.');if(!wasOpen)by('resume-match').focus();}
 by('finish').hidden=state.phase!=='done';by('again').hidden=!host;by('again').disabled=!solo&&![0,1].every(i=>state.players.some(p=>p.team===i));
 by('leave-match-room').hidden=!!solo;by('leave-completed-room').hidden=!!solo;
 if(state.winner!==null){stageRecord();by('winner').textContent=solo?(state.winner===0?'You win':'CPU wins'):team[state.winner]+' wins';by('final').textContent=state.score.join('–')+(state.notice?.includes('forfeit')?' · Won by forfeit':host?'':' · Waiting for the host to rematch.');}
}
function beginSolo(){
 if(busy||session)return;
 link.stop();stopSteer();resetLook();localPause=false;ArenaArt.reset();visuals.clear();generation++;cam=null;notice='';setAim(0);
 solo=soloRules.newSolo(Date.now(),by('solo-difficulty').value);solo.localId='solo:'+crypto.randomUUID();solo.players[0].avatar=avatars.look();solo.players[1].avatar={body:'broad',kit:'tracksuit',hair:'waves',skin:'deep'};state=solo;offset=0;paint();
}
by('solo').onclick=beginSolo;
function pauseSolo(){
 if(!solo)return;
 const now=Date.now(),shouldPause=document.hidden||localPause||!by('control-settings').hidden||by('arena').classList.contains('layout-editing');
 if(shouldPause&&!soloPaused)soloPaused=now;
 else if(!shouldPause&&soloPaused){const gap=now-soloPaused;if(solo.flight){solo.flight.start+=gap;solo.flight.end+=gap;for(const p of solo.players)if(p.pendingReturn){p.pendingReturn.flight+=gap;p.pendingReturn.until+=gap;}}solo.readyAt+=gap;solo.lastTick=now;soloPaused=0;}
}
document.addEventListener('visibilitychange',pauseSolo);
function requestPause(paused){
 stopSteer();stopLook();
 if(solo){localPause=paused;pauseSolo();paint();}else act('pause',{paused});
 if(!paused)by('pause-match').focus();
}
by('pause-match').onclick=()=>requestPause(true);by('resume-match').onclick=()=>requestPause(false);
by('create').onclick=()=>enter('create');by('rejoin').onclick=()=>reconnect((roomQuery&&seatFor(roomQuery))||readSeat(localStorage,lastSeat));
by('join').onsubmit=e=>{e.preventDefault();enter('join',by('code').value.trim().toUpperCase());};
by('lock').onclick=()=>act('lock');
async function copySeatLink(inMatch){
 if(!session||!state||solo)return;
 const url=new URL(location.pathname,location.origin);url.searchParams.set('room',session.code);url.hash='seat='+session.key;
 try{
  await navigator.clipboard.writeText(url.href);
  const message='Private rejoin link copied. Keep it for yourself.';
  if(inMatch)say(by('match-seat-status'),message);else status(message);
 }catch{const field=by(inMatch?'match-seat-value':'host-copy-value');field.value=url.href;field.hidden=false;field.focus();field.select();}
}
by('copy-host').onclick=()=>copySeatLink(false);
by('match-copy-seat').onclick=()=>copySeatLink(true);
by('copy').onclick=async()=>{const url=new URL(location.pathname,location.origin);url.searchParams.set('room',session.code);try{await navigator.clipboard.writeText(url.href);status('Invite link copied.');}catch{status('Share the room code '+session.code+' with your friends.');}};
for(const id of ['leave','exit','exit-end'])by(id).onclick=()=>leave();
const leaveDialog=by('leave-room-dialog');
function askLeaveRoom(){
 if(solo||!session)return;
 say(by('leave-room-note'),['serve','rally'].includes(state?.phase)?'This frees your seat. If you are the last player on your team, the other side wins by forfeit.':'This frees your spot for someone else. A remaining player takes over if you are the host.');
 say(by('leave-room-status'),'');leaveDialog.showModal();
}
for(const id of ['leave-room','leave-match-room','leave-completed-room'])by(id).onclick=askLeaveRoom;
by('cancel-leave-room').onclick=()=>leaveDialog.close();
by('confirm-leave-room').onclick=async function(){
 if(this.disabled||!session)return;
 const old=session;const button=this;button.disabled=true;
 say(by('leave-room-status'),'Leaving…');
 try{
  stopSteer();const val=await api('leave');
  if(!val||session?.key!==old.key)return;
  endMembership();
 }catch(e){
  if(e.reason==='seat_missing'||e.reason==='room_expired'){endMembership();return;}
  say(by('leave-room-status'),'Could not confirm leaving. Reconnect and try again.');
 }finally{button.disabled=false;}
};
function endMembership(){
 if(roomQuery){const url=new URL(location.href);url.searchParams.delete('room');history.replaceState(null,'',url.pathname+url.search);roomQuery=null;}
 by('code').value='';leave('Room left. Create a room or join using a code.',true);by('create').focus();
}

by('start').onclick=()=>act('start');by('again').onclick=()=>solo?beginSolo():act('start');
let lastTouchSwing=-Infinity,swingSeq=0;
function racketSwing(){
  if(!state||(!solo&&(!session||navigator.onLine===false))||state.phase==='done'||localPause||by('arena').classList.contains('layout-editing')||!by('pause-card').hidden)return;
 anim=performance.now();notice='';
 if(solo){act('swing',{aim});return;}
 swingSeq=Math.max(swingSeq+1,Date.now()*1000);
 const gen=generation,round=state.round??0,flight=state.flight?.start??null,score=state.score.slice(),packet={aim,round,flight,score,swingSeq};
 const isCurrent=()=>gen===generation&&swingSeq===packet.swingSeq&&!localPause&&navigator.onLine!==false&&state?.round===round&&(state.flight?.start??null)===flight&&state.score[0]===score[0]&&state.score[1]===score[1];
 void sendRallyTap({send:()=>api('swing',packet),isCurrent}).catch(e=>{if(gen===generation)networkFailure(e);});
}
by('swing').addEventListener('pointerdown',event=>{
 if(event.pointerType!=='touch'&&event.pointerType!=='pen')return;
 event.preventDefault();lastTouchSwing=performance.now();racketSwing();
});
by('swing').onclick=event=>{if(event.detail>0&&performance.now()-lastTouchSwing<520)return;racketSwing();};
const aimLabels={'-1':'Far left',0:'Center',1:'Far right'};
const aimPicker=by('aim-picker'),aimButton=by('aim');
function closeAim(){aimPicker.hidden=true;aimButton.setAttribute('aria-expanded','false');}
function setAim(value){
 aim=value;aimButton.textContent=aimLabels[value];aimButton.setAttribute('aria-label','Shot aim: '+aimLabels[value]);
 for(const choice of aimPicker.querySelectorAll('[data-aim]'))choice.setAttribute('aria-pressed',String(Number(choice.dataset.aim)===aim));
 closeAim();
}
aimButton.onclick=()=>{
 if(!aimPicker.hidden){closeAim();return;}
 aimPicker.hidden=false;aimButton.setAttribute('aria-expanded','true');
 const arena=by('arena'),target=aimButton.getBoundingClientRect(),bounds=arena.getBoundingClientRect();
 const w=aimPicker.offsetWidth,h=aimPicker.offsetHeight,rotated=sideways.matches;
 const x=rotated?target.top-bounds.top+target.height/2:target.left-bounds.left+target.width/2;
 const top=rotated?bounds.right-target.right:target.top-bounds.top;
 const bottom=top+(rotated?target.width:target.height);
 aimPicker.style.left=clamp(x-w/2,8,Math.max(8,arena.clientWidth-w-8))+'px';
 aimPicker.style.top=clamp(top-h-8<8?bottom+8:top-h-8,8,Math.max(8,arena.clientHeight-h-8))+'px';
 aimPicker.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
};
aimPicker.onclick=e=>{const choice=e.target.closest('[data-aim]');if(choice){setAim(Number(choice.dataset.aim));aimButton.focus({preventScroll:true});}};
document.addEventListener('pointerdown',e=>{if(!aimPicker.hidden&&!e.target.closest('#aim,#aim-picker'))closeAim();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!aimPicker.hidden){closeAim();aimButton.focus({preventScroll:true});}});
window.addEventListener('resize',closeAim);
setAim(0);
function pressMove(dx,dz){act('move',{dx,dz});}
function renderControls(save=false){
 const stage=by('arena');
 stage.style.setProperty('--stick-diameter',Math.round(controlData.stick*1.02)+'px');
 stage.style.setProperty('--racket-diameter',Math.round(controlData.racket*.74)+'px');
 stage.style.setProperty('--aim-width',Math.round(controlData.aim*.96)+'px');
 stage.style.setProperty('--aim-height',Math.max(40,Math.round(controlData.aim*.44))+'px');
 stage.classList.toggle('left-hand',controlData.swap);
 stage.classList.toggle('floating-control',controlData.stickMode==='floating');
 by('stick-mode').value=controlData.stickMode;
 for(const field of document.querySelectorAll('[data-visibility-setting]'))field.value=controlData[field.dataset.visibilitySetting];
 by('joystick').dataset.visibility=by('floating-stick').dataset.visibility=controlData.stickView;
 by('swing').dataset.visibility=controlData.racketView;by('aim').dataset.visibility=controlData.aimView;
 say(by('touch-hint'),controlData.stickMode==='fixed'?'Drag the joystick · Swipe to look':(controlData.swap?'Right half: move · Left half: look':'Left half: move · Right half: look'));
 const labels={stick:'stick-value',racket:'racket-value',aim:'aim-value',look:'look-value'};
 for(const field of document.querySelectorAll('[data-control]')){const key=field.dataset.control;field.value=controlData[key];by(labels[key]).textContent=controlData[key]+'%';}
 by('swap-controls').checked=controlData.swap;by('crowd-sound').checked=controlData.crowd;
 stage.dispatchEvent(new Event('controls-resized'));
 if(save)try{localStorage.setItem('shuttle-controls',JSON.stringify(controlData));}catch{}
}
function openControls(button){
 closeAim();settingsOpener=button;stopSteer();stopLook();
 const layer=by('control-settings'),inGame=!by('arena').hidden;
 (inGame?by('arena'):document.body).append(layer);by('controls-match-note').hidden=!inGame||!!solo;
 by('match-rejoin-actions').hidden=!inGame||!!solo||!session;by('match-seat-value').hidden=true;by('match-seat-value').value='';say(by('match-seat-status'),'');
 layer.hidden=false;pauseSolo();by('close-controls').focus();
}
function closeControls(focus=true){
 const layer=by('control-settings');if(layer.hidden)return;
 layer.hidden=true;pauseSolo();if(focus&&settingsOpener?.isConnected)settingsOpener.focus();settingsOpener=null;
}
for(const id of ['lobby-settings','match-settings'])by(id).addEventListener('click',e=>openControls(e.currentTarget));
by('close-controls').onclick=()=>closeControls();
by('control-settings').addEventListener('click',e=>{if(e.target===by('control-settings'))closeControls();});
for(const field of document.querySelectorAll('[data-control]'))field.addEventListener('input',()=>{controlData[field.dataset.control]=Number(field.value);renderControls(true);});
by('crowd-sound').onchange=e=>{controlData.crowd=e.target.checked;if(controlData.crowd)ArenaArt.unlock();renderControls(true);};
document.addEventListener('pointerdown',()=>{if(controlData.crowd)ArenaArt.unlock();},{passive:true});
by('swap-controls').onchange=e=>{stopSteer();controlData.swap=e.target.checked;renderControls(true);};
by('stick-mode').onchange=e=>{stopSteer();controlData.stickMode=e.target.value;renderControls(true);};
for(const field of document.querySelectorAll('[data-visibility-setting]'))field.onchange=()=>{controlData[field.dataset.visibilitySetting]=field.value;renderControls(true);};
by('reset-controls').onclick=()=>{Object.assign(controlData,defaults);renderControls(true);resetLook();};
document.addEventListener('keydown',e=>{
 if(by('control-settings').hidden)return;
 if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();closeControls();}
 else if(e.key==='Tab'){
  const items=[...by('control-settings').querySelectorAll('button,input')],first=items[0],last=items.at(-1);
  if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
  else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
 }
},true);
renderControls();
function resetLook(){lookYaw=0;lookPitch=0;lastTap=0;}
function stopLook(event){
 if(event&&lookPointer!==event.pointerId)return;
 const pid=lookPointer;lookPointer=null;c.removeAttribute('data-looking');
 if(pid!==null&&c.hasPointerCapture(pid))c.releasePointerCapture(pid);
}
c.addEventListener('pointerdown',e=>{
 if(e.button!==0||!by('pause-card').hidden||by('arena').classList.contains('layout-editing')||!by('control-settings').hidden||state?.phase==='done')return;
 if(floatDown(e))return;
 if(lookPointer!==null)return;
 e.preventDefault();lookPointer=e.pointerId;lookStart=performance.now();lookTravel=0;lookX=e.clientX;lookY=e.clientY;c.setPointerCapture(e.pointerId);c.dataset.looking='';
});
c.addEventListener('pointermove',e=>{
 if(e.pointerId===finger&&steeringHost===c){steer(e);return;}
 if(e.pointerId!==lookPointer)return;
 const sx=e.clientX-lookX,sy=e.clientY-lookY;lookX=e.clientX;lookY=e.clientY;lookTravel+=Math.hypot(sx,sy);
 const dx=sideways.matches?sy:sx,dy=sideways.matches?-sx:sy,gain=.0034*controlData.look/100;
 lookYaw=clamp(lookYaw+dx*gain,-.73,.73);lookPitch=clamp(lookPitch-dy*gain,-.39,.46);
});
c.addEventListener('pointerup',e=>{
 if(e.pointerId===finger&&steeringHost===c){stopSteer(e);return;}
 if(e.pointerId!==lookPointer)return;
 const t=performance.now();
 if(lookTravel<8&&t-lookStart<240){if(lastTap&&t-lastTap<325)resetLook();else lastTap=t;}
 else lastTap=0;
 stopLook(e);
});
for(const evt of ['pointercancel','lostpointercapture'])c.addEventListener(evt,e=>{if(e.pointerId===finger&&steeringHost===c)stopSteer(e);else stopLook(e);});
window.addEventListener('blur',()=>stopLook());
sideways.addEventListener('change',()=>stopLook());
const joystick=by('joystick'),thumb=by('joy-thumb'),floating=by('floating-stick'),floatingThumb=by('floating-thumb');
const moveKeys=new Map();
let finger=null,steerX=0,steerZ=0,steerTimer=0,steerAt=0,steeringHost=null,originX=0,originY=0,lastSteerX=0,lastSteerZ=0,moveSeq=0,streaming=false;
function stopSteer(event){
 if(event&&event.pointerId!==finger)return;
 moveKeys.clear();
 if(streaming&&session&&!solo)sendStop();streaming=false;lastSteerX=lastSteerZ=0;
 const captured=finger,host=steeringHost;finger=null;steeringHost=null;steerX=steerZ=0;clearInterval(steerTimer);steerTimer=0;steerAt=0;
 joystick.removeAttribute('data-held');thumb.style.transform='';floating.hidden=true;floating.removeAttribute('data-held');floatingThumb.style.transform='';
 if(captured!==null&&host?.hasPointerCapture(captured))host.releasePointerCapture(captured);
}
let motionWriter=null,queuedMotion=null,stopWriter=null,queuedStop=null;
function sendDirection(dx,dz){
 if(!session||solo||navigator.onLine===false)return;
 moveSeq=Math.max(moveSeq+1,Date.now()*1000);
 queuedMotion={stream:true,seq:moveSeq,dx,dz,gen:generation};
 if(!motionWriter||motionWriter.gen!==generation)void writeMotion();
}
async function writeMotion(){
 const body=queuedMotion;if(!body||navigator.onLine===false||body.gen!==generation)return;
 queuedMotion=null;const {gen,...packet}=body;motionWriter=body;
 try{await api('move',packet);}
 catch(e){if(gen===generation)networkFailure(e);}
 finally{if(motionWriter===body){motionWriter=null;if(queuedMotion)void writeMotion();}}
}
function sendStop(){
 if(!session||solo||navigator.onLine===false)return;
 moveSeq=Math.max(moveSeq+1,Date.now()*1000);
 // Let a release overtake a delayed direction request. Ordered seqs mean the
 // server will reject that older direction even if it arrives after the stop.
 queuedMotion=null;queuedStop={stream:true,seq:moveSeq,dx:0,dz:0,gen:generation};
 pendingStop={seq:moveSeq,until:performance.now()+930};
 if(!stopWriter||stopWriter.gen!==generation)void writeStop();
}
async function writeStop(){
 const body=queuedStop;if(!body||navigator.onLine===false||body.gen!==generation)return;
 queuedStop=null;const {gen,...packet}=body;stopWriter=body;
 try{await api('move',packet);}
 catch(e){if(gen===generation)networkFailure(e);}
 finally{if(stopWriter===body){stopWriter=null;if(queuedStop)void writeStop();}}
}
function sendSteer(){
 if(solo||navigator.onLine===false||(finger===null&&moveKeys.size===0)||!session)return;
 const now=performance.now(),{x:dx,z:dz}=ShuttleMotion.direction(steerX,steerZ,shownYaw),intensity=Math.hypot(dx,dz);
 if(intensity<.035){if(streaming){sendStop();streaming=false;lastSteerX=lastSteerZ=0;}return;}
 const changed=Math.hypot(dx-lastSteerX,dz-lastSteerZ)>.16;
 if(streaming&&now-steerAt<(changed?95:250))return;
 steerAt=now;streaming=true;pendingStop=null;lastSteerX=dx;lastSteerZ=dz;sendDirection(dx,dz);
}
function steer(event){
 const isFloat=steeringHost===c,node=isFloat?floating:joystick,knob=isFloat?floatingThumb:thumb,radius=node.clientWidth*.30;
 if(!radius)return;
 const sx=event.clientX-originX,sy=event.clientY-originY;
 const dx=sideways.matches?sy:sx,dy=sideways.matches?-sx:sy;
 const length=Math.hypot(dx,dy),fraction=Math.min(1,length/radius);
 const gain=length>0?Math.max(0,(fraction-.085)/.915)/length:0;
 steerX=dx*gain;steerZ=-dy*gain;
 const scale=length>radius?radius/length:1;
 knob.style.transform='translate('+dx*scale+'px,'+dy*scale+'px)';
 sendSteer();
}
function steerStart(event,host,x,y){
 if(moveKeys.size)stopSteer();
 event.preventDefault();finger=event.pointerId;steeringHost=host;originX=x;originY=y;host.setPointerCapture(finger);
 steerAt=-Infinity;steer(event);if(!solo)steerTimer=setInterval(sendSteer,95);
}
function floatDown(event){
 if(controlData.stickMode!=='floating')return false;
 const arena=by('arena'),r=arena.getBoundingClientRect();
 const x=sideways.matches?event.clientY-r.top:event.clientX-r.left;
 const y=sideways.matches?r.right-event.clientX:event.clientY-r.top;
 if(controlData.swap?x<arena.clientWidth/2:x>=arena.clientWidth/2)return false;
 if(finger!==null)return true;
 floating.style.left=x+'px';floating.style.top=y+'px';floating.hidden=false;floating.dataset.held='';
 steerStart(event,c,event.clientX,event.clientY);return true;
}
joystick.addEventListener('pointerdown',event=>{
 if(finger!==null||event.button!==0||by('arena').hidden||state?.phase==='done')return;
 const r=joystick.getBoundingClientRect();joystick.dataset.held='';
 steerStart(event,joystick,r.left+r.width/2,r.top+r.height/2);
});
joystick.addEventListener('pointermove',event=>{if(steeringHost===joystick&&event.pointerId===finger)steer(event);});
for(const name of ['pointerup','pointercancel','lostpointercapture'])joystick.addEventListener(name,stopSteer);
window.addEventListener('blur',()=>stopSteer());
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopSteer();});
sideways.addEventListener('change',()=>stopSteer());
document.addEventListener('keydown',e=>{
 if(by('arena').hidden||!by('pause-card').hidden||by('arena').classList.contains('layout-editing')||!by('control-settings').hidden||e.ctrlKey||e.metaKey||e.altKey||e.target.closest('input,select,textarea'))return;
 const map={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1],a:[-1,0],d:[1,0],w:[0,1],s:[0,-1]};
 const key=e.key.length===1?e.key.toLowerCase():e.key;
 if(map[key]){
  e.preventDefault();if(finger!==null||moveKeys.has(key))return;
  moveKeys.set(key,map[key]);keyboardDirection();
 }
 else if(e.code==='Space'&&!e.repeat&&!e.target.closest('button')){e.preventDefault();by('swing').click();}
});
function keyboardDirection(){
 if(!moveKeys.size){if(finger===null)stopSteer();return;}
 const axes=[...moveKeys.values()].reduce(([x,z],[a,b])=>[x+a,z+b],[0,0]);
 steerX=clamp(axes[0],-1,1);steerZ=clamp(axes[1],-1,1);
 sendSteer();if(!solo&&!steerTimer)steerTimer=setInterval(sendSteer,95);
}
document.addEventListener('keyup',e=>{
 const key=e.key.length===1?e.key.toLowerCase():e.key;
 if(moveKeys.delete(key)&&finger===null)keyboardDirection();
});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const visuals=new Map(),reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
const background=document.createElement('canvas');let predicted=null,pendingStop=null;let priorFrame=0,backKey='',shownYaw=0,shownPitch=0,travel=0;
function draw(t){
 requestAnimationFrame(draw);const dt=clamp(priorFrame?(t-priorFrame)/1000:1/60,1/200,.065);priorFrame=t;
 if(!state||by('arena').hidden)return;
 const direction=ShuttleMotion.direction(steerX,steerZ,shownYaw);
 if(solo&&!soloPaused&&(finger!==null||moveKeys.size>0))soloRules.soloMove(solo,direction.x,direction.z,dt);
 if(solo&&!soloPaused){const earlier=solo.flight;if(soloRules.soloTick(solo,Date.now())){
   notice=earlier?.team===1&&solo.flight?.team===0?(anim=t,solo.notice):'';paint();
 }}
 const w=c.clientWidth,h=c.clientHeight;if(!w||!h)return;const dpr=Math.min(devicePixelRatio||1,1.65);if(c.width!==Math.round(w*dpr)||c.height!==Math.round(h*dpr)){c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);}
 g.setTransform(dpr,0,0,dpr,0,0);const me=state.players.find(p=>p.seat===state.you),sign=me.team===0?1:-1;
 const fresh=!cam;
 const canMove=['serve','rally'].includes(state.phase);
 const moving=canMove&&(finger!==null||moveKeys.size>0)&&Math.hypot(steerX,steerZ)>.035&&!me.paused&&!localPause&&!soloPaused;
 const turn=reduceMotion.matches?1:1-Math.exp(-dt*(lookPointer!==null?43:29));
 const renderTime=Date.now()+offset,current=solo?me:soloRules.playerAt(me,renderTime);
 if(fresh){cam={x:current.x,z:current.z};predicted=null;pendingStop=null;travel=0;}
 const stopInFlight=!moving&&pendingStop&&t<pendingStop.until;
 const next=!solo&&session?ShuttleMotion.step(predicted,current,moving?direction.x:0,moving?direction.z:0,sign,dt,stopInFlight):current;
 predicted=solo?null:next;
 const stride=moving?Math.hypot(next.x-cam.x,next.z-cam.z):0;
 cam.x=next.x;cam.z=next.z;
 travel+=stride;
 const footwork=reduceMotion.matches?0:Math.min(1,stride/dt/3)*Math.sin(travel*12.6);
 shownYaw+=(lookYaw-shownYaw)*turn;shownPitch+=(lookPitch-shownPitch)*turn;
 const eye=1.60+footwork*.018,focal=Math.min(w*.88,h*1.15),horizon=h*.35;
 const cy=Math.cos(shownYaw),sy=Math.sin(shownYaw),cp=Math.cos(shownPitch),sp=Math.sin(shownPitch),nearDepth=.22;
 function camera(x,y,z){
  const dx=(x-cam.x)*sign,dz=(z-cam.z)*sign,dy=y-eye;
  const ax=dx*cy-dz*sy,az=dz*cy+dx*sy;return [ax,dy*cp-az*sp,az*cp+dy*sp];
 }
 function screen(a){return [w/2+a[0]*focal/a[2],horizon-a[1]*focal/a[2],a[2]];}
 function project(x,y,z){const a=camera(x,y,z);return a[2]<nearDepth?null:screen(a);}
 function line(a,b,color,weight=1){if(!a||!b)return;g.beginPath();g.strokeStyle=color;g.lineWidth=weight;g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.stroke();}
 function clipNear(a,b){const f=(nearDepth-a[2])/(b[2]-a[2]);return [a[0]+f*(b[0]-a[0]),a[1]+f*(b[1]-a[1]),nearDepth];}
 function courtLine(a,b,color,weight=1){let p=camera(...a),q=camera(...b);if(p[2]<nearDepth&&q[2]<nearDepth)return;if(p[2]<nearDepth)p=clipNear(p,q);if(q[2]<nearDepth)q=clipNear(q,p);line(screen(p),screen(q),color,weight);}
 function polygon(pts,col){
  const raw=pts.map(p=>camera(...p)),valid=[];
  for(let i=0;i<raw.length;i++){const a=raw[i],b=raw[(i+1)%raw.length];if(a[2]>=nearDepth)valid.push(a);if((a[2]>=nearDepth)!==(b[2]>=nearDepth))valid.push(clipNear(a,b));}
  if(valid.length<3)return;const out=valid.map(screen);g.beginPath();g.fillStyle=col;g.moveTo(out[0][0],out[0][1]);for(const p of out.slice(1))g.lineTo(p[0],p[1]);g.closePath();g.fill();
 }
 function ellipse(x,y,rx,ry,col){g.beginPath();g.fillStyle=col;g.ellipse(x,y,Math.max(.1,rx),Math.max(.1,ry),0,0,Math.PI*2);g.fill();}
 const k=w+'x'+h+'@'+dpr;
 if(backKey!==k){
  background.width=c.width;background.height=c.height;const sky=background.getContext('2d');sky.setTransform(dpr,0,0,dpr,0,0);
  const fill=sky.createLinearGradient(0,0,0,h);fill.addColorStop(0,'#182e2a');fill.addColorStop(.45,'#34584f');fill.addColorStop(.46,'#293e37');fill.addColorStop(1,'#1c352e');sky.fillStyle=fill;sky.fillRect(0,0,w,h);
  sky.lineWidth=2;
  for(let x=0;x<w;x+=w/8){sky.beginPath();sky.strokeStyle='#46655a';sky.moveTo(x,0);sky.lineTo(w/2+(x-w/2)*.32,h*.24);sky.stroke();sky.beginPath();sky.strokeStyle='#d8e8ae';sky.moveTo(x+w/24,h*.15);sky.lineTo(x+w/11,h*.15);sky.stroke();}
  ArenaArt.paint(sky,w,h);
  backKey=k;
 }
 g.drawImage(background,0,0,w,h);
 // Floor, run-off and boards are fixed in world space, not tethered to the camera.
 const ground=(x0,z0,x1,z1,col)=>polygon([[x0,0,z0],[x1,0,z0],[x1,0,z1],[x0,0,z1]],col);
 ground(-18,-26,18,26,'#202f39');
 ground(-5.25,-8.35,5.25,8.35,'#275247');
 for(let i=-5;i<5;i++)ground(i*.76,-7.45,(i+1)*.76,7.45,i%2===0?'#28684e':'#2c6e52');
 for(const x of [-3.05,-2.59,2.59,3.05])courtLine([x,0,-6.7],[x,0,6.7],'#e6efdb',1.55);
 for(const z of [-6.7,-5.94,-1.98,1.98,5.94,6.7])courtLine([-3.05,0,z],[3.05,0,z],'#e6efdb',1.55);
 for(const side of [-1,1])courtLine([0,0,side*1.98],[0,0,side*6.7],'#e6efdb',1.55);
 for(const x of [-5.25,5.25])courtLine([x,0,-8.35],[x,0,8.35],'#ffcf834b',1.25);
 const back=8.37*sign;
 polygon([[-5.25,0,back],[5.25,0,back],[5.25,.55,back],[-5.25,.55,back]],'#172937');
 courtLine([-5.25,.55,back],[5.25,.55,back],'#d2f3de9c',2);

 const showNet=()=>{
  polygon([[-3.1,.55,0],[3.1,.55,0],[3.1,1.55,0],[-3.1,1.55,0]],'#cedec52c');
  for(let x=-3.1;x<3.12;x+=.29)courtLine([x,.53,0],[x,1.55,0],'#ddeddb58');
  for(let y=.56;y<1.55;y+=.13)courtLine([-3.1,y,0],[3.1,y,0],'#b6d6c280');
  courtLine([-3.15,1.55,0],[3.15,1.55,0],'#e5efdf',2);
  for(const x of [-3.15,3.15])courtLine([x,0,0],[x,1.61,0],'#eddd9e',3);
 };
 function person(p){
  const v=visuals.get(p.seat)??{x:p.x,z:p.z,step:0,pace:0};
  const projected=solo?p:soloRules.playerAt(p,renderTime-55);
  const point=ShuttleMotion.remote(v,projected,dt),dx=point.x-v.x,dz=point.z-v.z;
  v.x=point.x;v.z=point.z;
  const pace=Math.hypot(dx,dz)/dt;v.pace+=(Math.min(1,pace/2.5)-v.pace)*turn;v.step+=Math.min(18,pace*5)*dt;visuals.set(p.seat,v);
  const feet=project(v.x,0,v.z);if(!feet)return;
  const shadow=(r,d,col)=>polygon(Array.from({length:14},(_,i)=>{const a=i*Math.PI/7;return [v.x+Math.cos(a)*r,0,v.z+Math.sin(a)*d];}),col);
  shadow(.44,.27,'#14251f53');shadow(.27,.15,'#10241e70');
  const f=state.flight,age=f?.seat===p.seat?(Date.now()+offset-f.start+140)/320:1;
  const swing=age>0&&age<1?Math.sin(age*Math.PI):0,scale=clamp(focal/feet[2],9,250);
  g.save();if(p.paused)g.globalAlpha=.48;
  avatars.draw(g,feet[0],feet[1],scale,p.avatar,colors[p.team],p.team===me.team?1:-1,reduceMotion.matches?0:Math.sin(v.step)*v.pace,swing);
  g.restore();
 }
 state.players.filter(p=>p.team!==me.team).sort((a,b)=>(b.z-a.z)*sign).forEach(person);showNet();state.players.filter(p=>p.seat!==me.seat&&p.team===me.team).forEach(person);
 let cue='',now=soloPaused||Date.now()+offset,f=state.flight;
 if(f){const {x,y,z}=soloRules.position(f,now),pt=project(x,y,z),landing=project(f.to.x,0,f.to.z);
  const can=!!soloRules.hitInfo(state,me,now)?.can;
  if(f.team!==me.team&&landing){const r=clamp(focal/landing[2]*.34,8,72);ellipse(landing[0],landing[1],r,r*.37,can?'#d5ff80bf':'#e9cb6daa');}
  const shade=project(x,0,z);
  if(shade){const s=clamp(focal/shade[2]*.095,2,16);ellipse(shade[0],shade[1],s,s*.32,'#10221fa8');}
  if(pt){const r=clamp(focal/pt[2]*.062,3.2,13);ellipse(pt[0],pt[1],r,r,can?'#d5ff80':'#fff6d9');if(can){g.strokeStyle='#d5ff80';g.lineWidth=2;g.beginPath();g.arc(pt[0],pt[1],r*2.2,0,Math.PI*2);g.stroke();}}
  cue=can?'SWING NOW':f.team===me.team?'Watch the return':'Move toward the gold ring';if(can)notice='';
 }else if(state.phase==='serve'){const server=state.players.find(p=>p.seat===state.server);cue=!server?'Waiting for a player to resume':state.server===me.seat?'Tap Swing to serve':team[server.team]+' to serve';}
 const swing=clamp((t-anim)/350,0,1),motion=anim&&swing<1?Math.sin(Math.PI*Math.pow(swing,.66)):0;
 // Draw the local player's own wrist, hand and racquet over the eye-level court.
 const r=clamp(h*.104,21,58), angle=.47-motion*1.07;
 const rx=w*.80-motion*w*.27+footwork*3,ry=h*.58-motion*h*.21+footwork*4;
 const myKit=avatars.palette(me.avatar);
 const grip=[rx-Math.sin(angle)*r*1.42,ry+Math.cos(angle)*r*1.42];
 const armEnd=[w+r*.32,h+r*.12],wrist=[grip[0]+r*.23,grip[1]+r*.36];
 line(armEnd,wrist,'#172b26',r*.57);line(armEnd,wrist,myKit.kit,r*.43);
 line(wrist,grip,myKit.shade,r*.33);ellipse(grip[0],grip[1],r*.21,r*.23,myKit.skin);
 g.save();g.translate(rx,ry);g.rotate(angle);
 line([0,r*.55],[0,r*1.70],'#3c3330',r*.15);line([0,r*.65],[0,r*1.21],'#d6efc9',r*.065);g.strokeStyle=colors[me.team];g.lineWidth=Math.max(2,r*.07);g.beginPath();g.ellipse(0,0,r*.65,r,0,0,Math.PI*2);g.stroke();
 for(let i=-4;i<=4;i++){const n=i/5;line([n*r*.65,-r*Math.sqrt(1-n*n)],[n*r*.65,r*Math.sqrt(1-n*n)],'#dcf0d277');line([-r*.65*Math.sqrt(1-n*n),n*r],[r*.65*Math.sqrt(1-n*n),n*r],'#dcf0d277');}
 g.restore();
 ellipse(grip[0]+r*.068,grip[1]+r*.04,r*.14,r*.09,myKit.skin);
 if(!reduceMotion.matches)ArenaArt.celebrate(g,w,h,t);
 const text=notice||cue||state.notice;const banner=by('result');
 if(banner.textContent!==text){say(banner,text);banner.dataset.cue=cue==='SWING NOW'&&!notice?'ready':state.phase==='serve'&&state.server===me.seat?'serve':'';}
 const action=state.phase==='serve'&&state.server===me.seat?'Serve':'Swing';
 if(by('swing-label').textContent!==action){by('swing-label').textContent=action;by('swing').setAttribute('aria-label',action);}
}
requestAnimationFrame(draw);

updateRejoin();
const tabSaved=readSeat(sessionStorage,tabSeat),deviceSaved=readSeat(localStorage,lastSeat);
const resume=privateHost||(roomQuery?seatFor(roomQuery):tabSaved||(!deviceSaved?.fromLobby?deviceSaved:null));
if(resume&&(!roomQuery||resume.code===roomQuery.toUpperCase()))reconnect(resume);
document.addEventListener('visibilitychange',()=>{if(document.hidden)link.suspend();else link.resume();});
window.addEventListener('pageshow',event=>{if(event.persisted)link.resume();});
window.addEventListener('online',()=>{lastMoveSnapshotAt=-Infinity;link.refresh();});
window.addEventListener('offline',()=>{if(session&&!solo){link.suspend();markInterrupted();}});
window.addEventListener('storage',event=>{if(event.key===lastSeat)updateRejoin();});
