'use strict';
const avatars=(()=>{
 const skin={light:'#f1c1a1',warm:'#c88760',deep:'#86503c'}, shade={light:'#cf9274',warm:'#92583f',deep:'#663728'};
 const clothing={jersey:'#365782',sleeveless:'#694785',tracksuit:'#2b6359','court-dress':'#923d62'};
 function palette(a){const k=cleanAvatar(a);return {skin:skin[k.skin],shade:shade[k.skin],kit:clothing[k.kit]};}
 function draw(ctx,x,ground,unit,raw,accent,face=1,step=0,racketSwing=0){
  const a=cleanAvatar(raw),p=palette(a),tone=p.skin,body=p.kit,dark='#1b2e37',ink='#18232c',hair='#28222c';
  const width={compact:.83,balanced:1,broad:1.25}[a.body],height={compact:.92,balanced:1,broad:1.02}[a.body];
  ctx.save();ctx.translate(x,ground);ctx.scale(unit*face,unit*height);
  function stroke(x,y,u,v,col,w){ctx.beginPath();ctx.lineCap='round';ctx.strokeStyle=col;ctx.lineWidth=w;ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();}
  function oval(x,y,r,s,col){ctx.beginPath();ctx.fillStyle=col;ctx.ellipse(x,y,r,s,0,0,Math.PI*2);ctx.fill();}
  function shape(points,col){ctx.beginPath();ctx.fillStyle=col;ctx.moveTo(...points[0]);for(const pt of points.slice(1))ctx.lineTo(...pt);ctx.closePath();ctx.fill();}
  oval(0,0,.38*width,.065,'#101f235a');
  for(const [hip,knee,ankle] of [[-.12*width,-.21*width-step*.095,-.24*width-step*.135],[.13*width,.29*width+step*.095,.36*width+step*.135]]){
   const track=a.kit==='tracksuit';stroke(hip,-.71,knee,-.39,track?body:tone,.14);stroke(knee,-.39,ankle,-.075,track?body:tone,.115);
   if(track)stroke(knee+.026,-.39,ankle+.028,-.085,accent,.018);
   else stroke(ankle,-.18,ankle,-.06,'#f2f4e7',.077);
   stroke(ankle-.057,-.047,ankle+.081,-.046,'#edf0e4',.08);stroke(ankle-.065,-.022,ankle+.092,-.022,ink,.025);
  }
  if(a.hair==='ponytail'){
   stroke(-.09,-1.53,-.24,-1.36,hair,.115);stroke(-.24,-1.36,-.22,-1.24,hair,.066);
  }
  if(a.kit==='court-dress'){
   shape([[-.17*width,-.91],[.16*width,-.91],[.28*width,-.57],[.02*width,-.55],[-.28*width,-.60]],body);
   stroke(-.24*width,-.607,.24*width,-.582,accent,.026);
  }else if(a.kit!=='tracksuit'){
   shape([[-.19*width,-.86],[.19*width,-.86],[.23*width,-.65],[.04*width,-.62],[0,-.71],[-.04*width,-.62],[-.226*width,-.65]],dark);
  }
  const l=-.233*width,r=.23*width;
  stroke(l,-1.23,-.32*width,-.98,tone,.087);stroke(-.32*width,-.98,-.40*width,-1.03,tone,.076);
  const gripY=-1.25-racketSwing*.25;stroke(r,-1.22,.34*width,-1.10-racketSwing*.13,tone,.09);stroke(.34*width,-1.10-racketSwing*.13,.47*width,gripY,tone,.078);
  if(a.kit==='tracksuit'){stroke(l,-1.23,-.34*width,-1.00,body,.115);stroke(r,-1.22,.34*width,-1.10,body,.11);stroke(.34*width,-1.10,.435*width,-1.22,body,.09);}
  else if(a.kit==='jersey'){stroke(l,-1.25,-.272*width,-1.12,body,.125);stroke(r,-1.25,.278*width,-1.18,body,.127);}
  stroke(0,-1.39,0,-1.23,p.shade,.118);
  shape([[l,-1.28],[-.09,-1.30],[.10,-1.30],[r,-1.27],[.176*width,-.91],[.188*width,-.83],[-.19*width,-.86],[-.177*width,-.94]],body);
  if(a.kit==='tracksuit'){
   stroke(0,-1.265,0,-.86,'#c3d6cf',.021);stroke(l,-1.26,-.15*width,-1.223,accent,.024);stroke(.15*width,-1.23,r,-1.26,accent,.024);
  }else if(a.kit==='jersey'){
   shape([[l,-1.23],[r,-1.12],[r*.90,-1.055],[l*.89,-1.16]],accent);
  }else{
   stroke(l*.88,-1.26,l*.62,-1.12,accent,.023);stroke(r*.87,-1.26,r*.64,-1.12,accent,.023);stroke(-.15*width,-.91,.15*width,-.91,accent,.026);
  }
  oval(.105*width,-1.208,.031,.032,'#f6f2dc');
  oval(-.124,-1.46,.041,.045,p.shade);oval(.126,-1.46,.041,.045,p.shade);
  oval(0,-1.48,.140,.165,tone);
  if(a.hair==='crop'||a.hair==='shaved'){
   oval(-.016,-1.582,.132,a.hair==='crop'?.071:.046,a.hair==='crop'?hair:p.shade);
   if(a.hair==='crop')shape([[-.139,-1.585],[.08,-1.62],[.13,-1.545],[.071,-1.57],[-.091,-1.537],[-.134,-1.485]],hair);
  }else if(a.hair==='waves'){
   for(let i=0;i<6;i++)oval(-.114+i*.046,-1.593-Math.sin(i*.59)*.035,.054,.06,hair);
   oval(-.117,-1.555,.044,.088,hair);
  }else if(a.hair==='braids'){
   oval(-.008,-1.598,.14,.062,hair);
   for(const side of [-1,1])for(let j=0;j<4;j++)oval(side*(.123+.02*j),-1.56+j*.059,.035-j*.002,.040,hair);
  }else{
   oval(-.013,-1.594,.141,.070,hair);oval(-.116,-1.537,.051,.072,hair);if(a.hair==='bun')oval(-.10,-1.665,.059,.061,hair);
   if(a.hair==='ponytail')oval(-.195,-1.493,.034,.025,accent);
  }
  for(const sign of [-1,1])oval(sign*.052,-1.477,.0105,.011,ink);
  stroke(-.027,-1.408,.025,-1.414,p.shade,.013);
  const rx=.47*width,ry=gripY;
  stroke(rx,ry,rx+.10,ry-.195,ink,.041);oval(rx,ry,.041,.039,tone);
  ctx.save();ctx.translate(rx+.16,ry-.269);ctx.rotate(.39);
  ctx.beginPath();ctx.ellipse(0,0,.096,.153,0,0,Math.PI*2);ctx.strokeStyle=accent;ctx.lineWidth=.028;ctx.stroke();ctx.clip();
  for(let j=-3;j<=3;j++){stroke(j*.026,-.144,j*.026,.144,'#d8e7d580',.008);stroke(-.09,j*.039,.09,j*.039,'#d8e7d580',.008);}
  ctx.restore();ctx.restore();
 }
 function load(){
  try{const a=JSON.parse(localStorage.getItem('shuttle-avatar'));return {...cleanAvatar(a),gender:['none','woman','man','nonbinary'].includes(a?.gender)?a.gender:'none'};}catch{return {...avatarDefaults,gender:'none'};}
 }
 const profile=load();
 let repaint=()=>{};
 function useLook(look){Object.assign(profile,cleanAvatar(look));for(const field of document.querySelectorAll('[data-avatar]'))field.value=profile[field.dataset.avatar];repaint();}

 function init(){
  const preview=document.getElementById('avatar-preview'),ctx=preview.getContext('2d'),caption=document.getElementById('avatar-caption');
  const gender={none:'Not specified',woman:'Woman',man:'Man',nonbinary:'Nonbinary'};
  function paint(){
   const bg=ctx.createLinearGradient(0,0,0,280);bg.addColorStop(0,'#1c3937');bg.addColorStop(1,'#152926');ctx.fillStyle=bg;ctx.fillRect(0,0,210,280);
   ctx.strokeStyle='#688e7f66';ctx.lineWidth=1;for(let i=0;i<7;i++){ctx.beginPath();ctx.moveTo(0,235+i*12);ctx.lineTo(210,235+i*12);ctx.stroke();}
   draw(ctx,94,242,124,profile,'#d5ff80');caption.textContent=gender[profile.gender]+' · '+document.getElementById('avatar-kit').selectedOptions[0].text;
  }
  for(const field of document.querySelectorAll('[data-avatar]')){
   const key=field.dataset.avatar;field.value=profile[key];
   field.addEventListener('change',()=>{profile[key]=field.value;try{localStorage.setItem('shuttle-avatar',JSON.stringify(profile));}catch{}paint();});
  }
  repaint=paint;paint();
 }
 init();
 return {profile,look:()=>cleanAvatar(profile),useLook,draw,palette};
})();
