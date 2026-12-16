/* Camera prediction only. The server owns court positions, hits and scores. */
const ShuttleMotion=(()=>{
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 function direction(x,z,yaw){
  const s=Math.sin(yaw),c=Math.cos(yaw),scale=Math.max(1,Math.hypot(x,z));
  return {x:(x*c+z*s)/scale,z:(z*c-x*s)/scale};
 }
 function step(previous,actual,dx,dz,sign,dt,waiting=false){
  previous??=actual;
  const elapsed=clamp(dt,0,.045),mag=Math.hypot(dx,dz),rate=4.65*elapsed/Math.max(1,mag);
  let x=previous.x+dx*rate*sign,z=previous.z+dz*rate*sign;
  const ox=actual.x-x,oz=actual.z-z,dist=Math.hypot(ox,oz);
  // An unacknowledged stop must not pull the camera toward the old moving snapshot.
  // Once the ordered stop arrives, blend small server corrections without bouncing.
  const running=mag>.035,slack=running?.27:.026;
  if(!waiting&&dist>slack){
   const correction=Math.min((dist-slack)*(1-Math.exp(-elapsed*(running?10:8))),elapsed*(running?3.7:2));
   x+=ox*correction/dist;z+=oz*correction/dist;
  }
  if(running&&dist>1.08){const drift=Math.hypot(x-actual.x,z-actual.z);if(drift>1.08){x=actual.x+(x-actual.x)*1.08/drift;z=actual.z+(z-actual.z)*1.08/drift;}}
  return {x:clamp(x,-2.6,2.6),z:sign*clamp(z*sign,-5.9,-1.28)};
 }
 function remote(previous,target,dt){
  previous??=target;
  const elapsed=clamp(dt,0,.065),dx=target.x-previous.x,dz=target.z-previous.z;
  const dist=Math.hypot(dx,dz);
  if(dist<.005)return {x:target.x,z:target.z};
  const scale=Math.min(1-Math.exp(-elapsed*15),6.1*elapsed/dist);
  return {x:previous.x+dx*scale,z:previous.z+dz*scale};
 }
 return {direction,step,remote};
})();
if(typeof module!=='undefined')module.exports=ShuttleMotion;
