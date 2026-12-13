'use strict';
(()=>{
 const ids=['joystick','swing','aim'], layer=by('custom-controls'), stage=by('arena');
 const nodes=ids.map(id=>by(id)), homes=new Map(nodes.map(node=>[node.id,{parent:node.parentNode,next:node.nextSibling}]));
 let pos={},edit=false,preview=false,dragging=null;
 try{const saved=JSON.parse(localStorage.getItem('shuttle-layout'));for(const id of ids){const p=saved?.[id];if(Array.isArray(p)&&p.length===2&&p.every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=1))pos[id]=p;}}catch{}
 function local(x,y){const r=stage.getBoundingClientRect();return sideways.matches?[y-r.top,r.right-x]:[x-r.left,y-r.top];}
 function center(node){const r=node.getBoundingClientRect();return local(r.left+r.width/2,r.top+r.height/2);}
 function put(node,x,y){
  const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;
  const rx=node.offsetWidth/2,ry=node.offsetHeight/2;
  node.style.left=clamp(x,rx+7,w-rx-7)+'px';node.style.top=clamp(y,Math.min(h/2,ry+51),h-ry-7)+'px';
 }
 function apply(){
  const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;
  for(const node of nodes){
   const coords=pos[node.id],home=homes.get(node.id);
   if(coords){if(node.parentNode!==layer)layer.append(node);node.classList.add('layout-placed');put(node,coords[0]*w,coords[1]*h);}
   else if(node.parentNode!==home.parent){
    const next=home.next?.parentNode===home.parent?home.next:null;home.parent.insertBefore(node,next);
    node.classList.remove('layout-placed');node.style.removeProperty('left');node.style.removeProperty('top');
   }
  }
 }
 function save(){try{localStorage.setItem('shuttle-layout',JSON.stringify(pos));}catch{}}
 function place(node,x,y){
  pos[node.id]=[clamp(x/stage.clientWidth,0,1),clamp(y/stage.clientHeight,0,1)];apply();
 }
 function begin(){
  if(edit)return;
  if(by('fullscreen-help'))by('fullscreen-help').hidden=true;
  preview=stage.hidden;
  closeControls(false);
  if(preview)beginSolo();
  if(stage.hidden||state?.phase==='done')return;
  stopSteer();stopLook();edit=true;stage.classList.add('layout-editing');by('layout-bar').hidden=false;by('joystick').tabIndex=0;
  pauseSolo();apply();by('done-layout').focus();
 }
 function finish(){
  if(!edit)return;
  dragging=null;edit=false;save();stage.classList.remove('layout-editing');by('layout-bar').hidden=true;by('joystick').removeAttribute('tabindex');pauseSolo();
  if(preview){preview=false;leave();by('lobby-settings').focus();}else by('match-settings').focus();
 }
 stage.addEventListener('pointerdown',e=>{
  if(!edit)return;const node=e.target.closest('#joystick,#swing,#aim');if(!node||dragging)return;
  e.preventDefault();e.stopImmediatePropagation();
  const [cx,cy]=center(node),[x,y]=local(e.clientX,e.clientY);
  dragging={pointer:e.pointerId,node,ox:cx-x,oy:cy-y};stage.setPointerCapture(e.pointerId);
 },true);
 stage.addEventListener('pointermove',e=>{
  if(!dragging||e.pointerId!==dragging.pointer)return;
  e.preventDefault();const [x,y]=local(e.clientX,e.clientY);place(dragging.node,x+dragging.ox,y+dragging.oy);
 });
 function release(e){if(dragging?.pointer===e.pointerId){dragging=null;save();}}
 for(const evt of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(evt,release);
 stage.addEventListener('click',e=>{if(edit&&e.target.closest('#joystick,#swing,#aim')){e.preventDefault();e.stopImmediatePropagation();}},true);
 stage.addEventListener('keydown',e=>{
  if(!edit)return;const node=e.target.closest('#joystick,#swing,#aim'),dirs={ArrowLeft:[-8,0],ArrowRight:[8,0],ArrowUp:[0,-8],ArrowDown:[0,8]};
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();finish();return;}
  if(!node||!dirs[e.key])return;const [x,y]=center(node),[dx,dy]=dirs[e.key];e.preventDefault();e.stopImmediatePropagation();place(node,x+dx,y+dy);node.focus();save();
 },true);
 by('edit-layout').onclick=begin;by('done-layout').onclick=finish;
 by('reset-layout').onclick=()=>{pos={};apply();save();};
 stage.addEventListener('controls-resized',apply);new ResizeObserver(apply).observe(stage);
 document.addEventListener('fullscreenchange',()=>requestAnimationFrame(apply));
})();
