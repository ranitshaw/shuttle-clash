/* Procedural championship art: baked into a single layer per viewport size. */
const ArenaArt=(()=>{
 let tally=[0,0],flash=0,flashSide=0,ctxAudio=null,texture=null,resuming=false;
 const shades=['#b4c3f6','#fcce87','#7fe3be','#b16cdb','#dc7367','#a0b1bd','#677dab'];
 const dot=(g,x,y,r,fill)=>{g.beginPath();g.fillStyle=fill;g.arc(x,y,r,0,Math.PI*2);g.fill();};
 function paint(g,w,h){
  let seed=731;const rand=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
  const railY=h*.487;
  const stands=g.createLinearGradient(0,h*.16,0,railY);
  stands.addColorStop(0,'#192c3a');stands.addColorStop(.52,'#203a4c');stands.addColorStop(1,'#132d35');
  g.fillStyle=stands;g.fillRect(0,h*.16,w,h*.34);
  const rows=h<310?5:7;
  for(let row=0;row<rows;row++){
   const t=row/(rows-1),y=h*(.194+t*.273),size=Math.max(1.4,h*(.0049+t*.006));
   g.fillStyle=row%2?'#0d242c':'#172f3b';g.fillRect(0,y+size*.5,w,Math.max(2,size*.9));
   const count=Math.min(104,Math.floor(w/(size*2.48)));
   for(let i=0;i<count;i++){
    if(rand()<.09)continue;
    const x=(i+.4+rand()*.45)*w/count,tilt=(rand()-.5)*size*.95,ry=y-(rand()-.5)*size*1.8;
    const shirt=shades[Math.floor(rand()*shades.length)],skin=['#f0bf98','#be805d','#7d503d'][Math.floor(rand()*3)];
    g.fillStyle=shirt;g.fillRect(x-size*.65,ry-size*.12,size*1.30,size*.85);
    dot(g,x+tilt,ry-size*.56,size*.50,skin);
    if(rand()>.79){g.beginPath();g.strokeStyle=shirt;g.lineWidth=size*.32;g.moveTo(x-size*.52,ry+.24*size);g.lineTo(x-size*.94,ry-size*(1+rand()));g.moveTo(x+size*.50,ry+.12*size);g.lineTo(x+size*.92,ry-size*(1+rand()));g.stroke();}
   }
  }
  for(const x of [w*.06,w*.25,w*.76,w*.94]){
   const glow=g.createRadialGradient(x,h*.105,1,x,h*.105,h*.14);glow.addColorStop(0,'#c5e8ff72');glow.addColorStop(.18,'#a7dfff45');glow.addColorStop(1,'#84cdff00');
   g.fillStyle=glow;g.fillRect(x-h*.14,0,h*.28,h*.25);
   g.fillStyle='#d5f2fe';g.fillRect(x-h*.018,h*.105,h*.036,Math.max(1,h*.006));
  }
  const bands=[['JADE',.16,'#ccff96'],['SHUTTLE CLASH  ·  CHAMPIONSHIP',.5,'#eaf2ff'],['EMBER',.84,'#ffab86']];
  for(const [label,at,ink] of bands){
   const width=w*(at===.5?.42:.16),height=h*.057,x=w*at-width/2,y=railY-height*.25;
   g.fillStyle='#101c28';g.fillRect(x,y,width,height);g.strokeStyle=ink;g.lineWidth=Math.max(1,h*.003);g.strokeRect(x,y,width,height);
   g.fillStyle=ink;g.textAlign='center';g.textBaseline='middle';
   g.font='800 '+Math.max(7,Math.min(h*.026,width/(label.length*.62)))+'px system-ui,sans-serif';
   g.fillText(label,x+width*.5,y+height*.53,width*.95);
  }
 }
 function unlock(){
  if(document.hidden)return;
  try{
   const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;
   ctxAudio??=new Audio();
   if(ctxAudio.state==='suspended'&&!resuming){resuming=true;void ctxAudio.resume().catch(()=>{}).finally(()=>resuming=false);}
  }catch{}
 }
 function shout(){
  if(ctxAudio?.state!=='running')return;
  try{
   const audio=ctxAudio,len=.67,now=audio.currentTime;
   if(!texture){
    texture=audio.createBuffer(1,Math.ceil(audio.sampleRate*len),audio.sampleRate);
    const track=texture.getChannelData(0);let s=0;
    for(let i=0;i<track.length;i++){s=(s+(Math.random()*2-1)*.068)/1.042;track[i]=s*2.4+(Math.random()*2-1)*.075;}
   }
   const source=audio.createBufferSource(),eq=audio.createBiquadFilter(),gain=audio.createGain();
   source.buffer=texture;eq.type='bandpass';eq.frequency.setValueAtTime(690,now);eq.Q.value=.70;
   gain.gain.setValueAtTime(.001,now);gain.gain.linearRampToValueAtTime(.22,now+.09);gain.gain.exponentialRampToValueAtTime(.001,now+len-.01);
   source.connect(eq).connect(gain).connect(audio.destination);source.start(now);
  }catch{}
 }
 function score(s,sound){
  if(s[0]>tally[0]||s[1]>tally[1]){flash=performance.now();flashSide=s[0]>tally[0]?0:1;if(sound)shout();}
  tally=[s[0],s[1]];
 }
 function reset(){tally=[0,0];flash=0;}
 function celebrate(g,w,h,now){
  if(!flash)return;const p=(now-flash)/980;
  if(p<0||p>=1)return;
  const colors=flashSide===0?['#caff88','#f0ffd1','#6fdcb2']:['#ffc0a0','#ffe09a','#ff8978'];
  g.save();g.globalAlpha=(1-p)*.68;
  for(let j=0;j<24;j++){
   const side=j%2?1:-1,x=w*.5+side*w*(.31+(j%6)*.022*(.6+p));
   const y=h*(.07+(j%8)*.027+p*(.09+j%4*.038));
   g.save();g.translate(x,y);g.rotate(p*3+j);g.fillStyle=colors[j%3];g.fillRect(-1,-3,2+(j%3),5+(j%4));g.restore();
  }
  g.restore();
 }
 return {paint,score,reset,celebrate,unlock};
})();
