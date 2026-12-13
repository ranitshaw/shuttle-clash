function newSolo(now){
 return {code:'',you:0,assisted:true,players:seats.slice(0,2).map((seat,i)=>({...seat,seat:i,lastMove:0})),phase:'serve',score:[0,0],server:0,flight:null,winner:null,notice:'Tap Swing to serve',readyAt:now+850,lastTick:now,botFlight:null,botReturns:0};
}
function soloTick(st,now){
 const dt=clamp((now-st.lastTick)/1000,0,.05);st.lastTick=now;
 if(st.phase==='done')return false;
 if(advance(st,now)){if(st.phase!=='rally')st.readyAt=now+900;return true;}
 const cpu=st.players[1];
 if(st.phase==='serve'&&st.server===1&&now>=st.readyAt){
  cpu.x=1.45;cpu.z=3.6;act(st,cpu,'swing',{aim:st.score[0]+st.score[1]<2?0:(st.score[0]+st.score[1])%2===0?0:1},now);return true;
 }
 if(st.phase!=='rally'||st.flight.team!==0)return false;
 const f=st.flight;
 if(f!==st.botFlight){st.botFlight=f;st.botReturns++;}
 const landing=position(f,f.start+(f.end-f.start)*.84),speed=f.smash?1.55:2.6;
 cpu.x+=clamp(landing.x-cpu.x,-dt*speed,dt*speed);
 cpu.z+=clamp(clamp(landing.z,1.42,5.25)-cpu.z,-dt*speed,dt*speed);
 const age=(now-f.start)/(f.end-f.start);
 if(age<(f.smash?.83:.77)||st.botReturns%4===0)return false;
 const [hit]=act(st,cpu,'swing',{aim:[0,0,1,-1][st.botReturns%4]},now);
 return hit;
}

function soloMove(st,dx,dz,dt){
 if(!['serve','rally'].includes(st.phase))return;
 const p=st.players[0],speed=4.65*Math.min(.04,dt)/Math.max(1,Math.hypot(dx,dz));
 p.x=clamp(p.x+dx*speed,-2.6,2.6);p.z=clamp(p.z+dz*speed,-5.9,-1.28);
}
