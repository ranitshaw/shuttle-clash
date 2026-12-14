function newSolo(now,difficulty='easy'){
 return {code:'',you:0,difficulty:Object.hasOwn(levels,difficulty)?difficulty:'easy',players:seats.slice(0,2).map((seat,i)=>({...seat,seat:i,lastMove:0})),phase:'serve',score:[0,0],server:0,flight:null,winner:null,notice:'Tap Swing to serve',readyAt:now+850,lastTick:now,botFlight:null,botReturns:0};
}
function soloTick(st,now){
 const dt=clamp((now-st.lastTick)/1000,0,.05);st.lastTick=now;
 if(st.phase==='done')return false;
 if(advance(st,now)){if(st.phase!=='rally')st.readyAt=now+900;return true;}
 const cpu=st.players[1],level=soloLevel(st);
 if(st.phase==='serve'&&st.server===1&&now>=st.readyAt){
  cpu.x=1.45;cpu.z=3.6;act(st,cpu,'swing',{aim:st.difficulty==='easy'?0:cpuAim(st,cpu)},now);return true;
 }
 if(st.phase!=='rally'||st.flight.team!==0)return false;
 const f=st.flight;
 if(f!==st.botFlight){st.botFlight=f;st.botReturns++;}
 const age=(now-f.start)/(f.end-f.start);
 if(age<level.react)return false;
 const at=f.start+(f.end-f.start)*.81,landing=position(f,Math.max(at,now)),speed=level.botSpeed*(f.smash?.79:1);
 const dx=landing.x-cpu.x,dz=clamp(landing.z,1.42,5.9)-cpu.z;
 const step=Math.min(1,dt*speed/(Math.hypot(dx,dz)||1));
 cpu.x+=dx*step;cpu.z+=dz*step;
 if(age<level.botSwing+(f.smash?.04:0)||(level.missEvery&&st.botReturns%level.missEvery===0))return false;
 const [hit]=act(st,cpu,'swing',{aim:cpuAim(st,cpu)},now);
 return hit;
}

function cpuAim(st,cpu){
 if(st.difficulty==='easy')return [0,0,1,-1][st.botReturns%4];
 if(st.difficulty==='normal')return [0,-1,0,1][(st.botReturns+st.score[1])%4];
 const x=st.players[0].x;
 // The CPU faces the opposite direction; its right targets the human's left.
 return Math.abs(x)>.32?(x>0?1:-1):((st.botReturns+st.score[1])%2?1:-1);
}

function soloMove(st,dx,dz,dt){
 if(!['serve','rally'].includes(st.phase))return;
 const p=st.players[0],speed=4.65*Math.min(.04,dt)/Math.max(1,Math.hypot(dx,dz));
 p.x=clamp(p.x+dx*speed,-2.6,2.6);p.z=clamp(p.z+dz*speed,-5.9,-1.28);
}
