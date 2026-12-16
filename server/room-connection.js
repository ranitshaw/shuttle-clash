// The browser keeps exactly one room refresh in flight. Recovery never calls join.
function roomDelay(phase,failures=0,retryAfter=0){
 if(failures)return Math.max(Math.min(4500,420*2**Math.min(failures-1,4)),Math.min(10000,retryAfter||0));
 return phase==='rally'?235:phase==='serve'?315:phase==='lobby'?675:1000;
}
function roomConnection({read,onSuccess,onFailure,eligible,phase,fresh=()=>false,setTimer=setTimeout,clearTimer=clearTimeout,jitter=()=>Math.random()*55}){
 let epoch=0,timer=null,active=false,busy=false,failures=0,urgent=false,inFlight=null;
 function cancel(){if(timer!==null)clearTimer(timer);timer=null;}
 function schedule(ms,forced=false){
  cancel();if(active&&eligible())timer=setTimer(()=>{timer=null;void tick(forced);},ms);
 }
 async function tick(forced){
  if(!active||!eligible())return;
  if(busy){urgent=true;return;}
  if(!forced&&!failures&&fresh()){schedule(roomDelay(phase())+jitter());return;}
  const token=epoch,controller=new AbortController();inFlight=controller;busy=true;urgent=false;let retryAfter=0;
  try{
   const val=await read(controller.signal);
   if(token!==epoch)return;
   const recovered=failures>0;failures=0;
   onSuccess(val,recovered);
  }catch(error){
   if(token!==epoch)return;
   failures++;retryAfter=error?.retryAfter;
   onFailure(error,failures);
  }finally{
   if(token===epoch){busy=false;inFlight=null;const delay=urgent&&!failures?0:roomDelay(phase(),failures,retryAfter)+jitter();schedule(delay,delay===0);}
  }
 }
 function interruptRead(){epoch++;inFlight?.abort();inFlight=null;busy=false;urgent=false;}
 function stop(){interruptRead();cancel();active=false;failures=0;}
 function start(){stop();active=true;schedule(0,true);}
 function resume(){if(!active||!eligible())return;if(busy)urgent=true;else schedule(0,true);}
 function suspend(){cancel();interruptRead();}
 function refresh(){if(!active||!eligible())return;suspend();schedule(0,true);}
 return {start,stop,resume,suspend,refresh};
}
// A missing input ack is not a disconnected player if snapshots still arrive.
function roomNeedsRecovery({offline=false,failures=0,sinceFresh=0}={}){
 return offline||failures>=2&&sinceFresh>=3200||sinceFresh>=5600;
}
function roomRequestLimit(command){
 return command==='move'?2600:command==='state'?3700:7400;
}
// One retry for fast transient failures only. Never enqueue a tap that
// belongs to a different rally, room, or a completed point.
async function sendRallyTap({send,isCurrent,clock=()=>performance.now(),wait=ms=>new Promise(r=>setTimeout(r,ms))}){
 const began=clock();
 try{return await send();}catch(error){
  if(error?.retryAfter>0||(error?.status&&![502,503,504].includes(error.status)&&error.reason!=='room_busy')||clock()-began>450||!isCurrent())throw error;
  await wait(70);
  if(clock()-began>520||!isCurrent())throw error;
  return send();
 }
}
export {sendRallyTap,roomDelay,roomConnection,roomNeedsRecovery,roomRequestLimit};
