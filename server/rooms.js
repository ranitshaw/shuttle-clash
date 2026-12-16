import {member,send,advance,act,placeTeams,nextTeam} from './rules.js';
const limit=2*60*60*1000, renewWindow=15*60*1000, letters='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex'};
const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{...headers,'Content-Type':'application/json; charset=utf-8'}});
const randomCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(8)),x=>letters[x%letters.length]).join('');
export async function handleRooms(request,store){
 const url=new URL(request.url),path=url.pathname;
 if(request.method!=='POST'||!path.startsWith('/api/'))return json(404,{error:'Not found.'});
 if(request.headers.get('Origin')!==url.origin||!request.headers.get('Content-Type')?.startsWith('application/json'))return json(403,{error:'Use the game lobby to join or play.'});
 if(Number(request.headers.get('Content-Length'))>1536)return json(413,{error:'Request too large.'});
 let body;try{const raw=await request.text();if(raw.length>1536)return json(413,{error:'Request too large.'});body=JSON.parse(raw);if(!body||typeof body!=='object'||Array.isArray(body))throw 0;}catch{return json(400,{error:'Invalid request.'});}
 try{
 const openedAt=Date.now(),cmd=path.slice(5);
 if(cmd==='create'){
  const now=openedAt;
  if(Math.random()<.1)await store.prune(now);
  const n=await store.count(now);if(n>=200)return json(429,{error:'The lobby is busy. Try again later.'});
  for(let i=0;i<4;i++){const p=member(0,body.avatar,body.name),code=randomCode(),st={code,players:[p],hostSeat:0,phase:'lobby',score:[0,0],server:0,winner:null,flight:null,notice:'Waiting for friends'};
   const created=await store.insert(code,now+limit,st);
   if(created)return json(201,{...send(st,0,now),serverSentAt:Date.now(),version:0,expiresAt:now+limit,key:p.key});
  }return json(503,{error:'Could not open a room. Try again.'});
 }
 if(!['join','state','move','swing','start','lock','pause','lobby','leave'].includes(cmd)||typeof body.code!=='string'||!/^[A-HJ-KM-NP-Z2-9]{8}$/.test(body.code))return json(400,{error:'Enter an eight-character room code.'});
 for(let attempt=0;attempt<6;attempt++){
  const row=await store.get(body.code,Date.now());if(!row)return json(404,{error:'Room not found or expired.',reason:'room_expired'});
  const now=Date.now(),st=row.data;if(st.closed)return json(404,{error:'Room closed.',reason:'room_expired'});
  const existing=typeof body.key==='string'&&st.players.find(p=>p.key===body.key);
  let p=existing,change=false,message;
  if(cmd==='join'&&!existing){
   if(st.phase!=='lobby')return json(409,{error:'This match has already started.'});
   if(st.locked)return json(409,{error:'The host has locked this room.'});
   if(st.players.length>=4)return json(409,{error:'This room is full (4 players).'});
   const free=[0,1,2,3].find(id=>!st.players.some(player=>player.seat===id));
   p=member(free,body.avatar,body.name,nextTeam(st));st.players.push(p);placeTeams(st);change=true;
  }else if(!p)return json(403,{error:'Join this room before playing.',reason:'seat_missing'});
  // If a peer won an optimistic write, give state readers its committed
  // snapshot instead of repeatedly racing writes during the same rally.
  if(cmd==='state'&&attempt>0)return json(200,{...send(st,p.seat,now),serverSentAt:Date.now(),expiresAt:Number(row.expires)||0,version:row.version});
  if(cmd!=='leave')change=advance(st,now)||change;
  if(!['state','join'].includes(cmd)){const a=act(st,p,cmd,body,now);change=change||a[0];message=a[1];}
  const expiry=Number(row.expires)||0;
  // Renew an occupied live match only near its idle deadline. Ordinary polling
  // does not write a room on each request, and an empty room expires immediately.
  const renewal=st.closed?now:['serve','rally'].includes(st.phase)&&expiry-now<=renewWindow?now+limit:undefined;
  if(change||renewal!==undefined){
   change=true;
   if(!await store.save(st.code,row.version,st,renewal))continue;
  }
  if(cmd==='leave')return json(200,{code:st.code,left:true});
  const response={...send(st,p.seat,now,message),serverSentAt:Date.now(),expiresAt:renewal??expiry,version:row.version+(change?1:0)};if(cmd==='join')response.key=p.key;return json(200,response);
 }return json(409,{error:'Room is busy. Try again.',reason:'room_busy'});
 }catch{return json(503,{error:'Room service is unavailable. Try again in a moment.'});}
}
