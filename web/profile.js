'use strict';
(()=>{
 const key='shuttle-player',blank=()=>({name:'',played:0,won:0,recent:[],seen:[]});
 const cleanName=v=>typeof v==='string'?v.trim().replace(/\s+/g,' ').slice(0,24):'';
 let retained=blank();
 function read(){
  try{
   const p=JSON.parse(localStorage.getItem(key));if(!p)return retained;
   return {name:cleanName(p.name),played:Number.isSafeInteger(p.played)&&p.played>=0?p.played:0,won:Number.isSafeInteger(p.won)&&p.won>=0?p.won:0,recent:Array.isArray(p.recent)?p.recent.slice(0,6):[],seen:Array.isArray(p.seen)?p.seen.slice(0,120):[]};
  }catch{return retained;}
 }
 function save(p){retained=p;try{localStorage.setItem(key,JSON.stringify(p));return true;}catch{return false;}}
 function show(p){
  by('personal-score-title').textContent=p.name?p.name+'’s scoreboard':'Your scoreboard';
  by('profile-played').textContent=p.played;by('profile-won').textContent=p.won;by('profile-lost').textContent=Math.max(0,p.played-p.won);
  const rows=p.recent.filter(r=>r&&['solo','online'].includes(r.mode)&&Number.isInteger(r.you)&&Number.isInteger(r.other));
  const seen=rows.length?rows.map(r=>(r.won?'Win':'Loss')+' · '+(r.mode==='solo'?'Solo':'Online')+' · '+r.you+'–'+r.other):['No completed matches yet.'];
  by('profile-recent').replaceChildren(...seen.map(text=>{const li=document.createElement('li');li.textContent=text;return li;}));
 }
 document.addEventListener('match-finished',event=>{
  const result=event.detail,p=read();if(!result||p.seen.includes(result.id))return;
  p.played++;if(result.won)p.won++;p.seen=[result.id,...p.seen].slice(0,120);p.recent=[result,...p.recent].slice(0,6);
  save(p);show(p);
 });
 by('player-form').addEventListener('submit',event=>{
  event.preventDefault();const p=read();p.name=cleanName(by('player-name').value);by('player-name').value=p.name;
  by('profile-status').textContent=save(p)?(p.name?'Name saved on this device.':'Saved name cleared.'):'This browser did not allow saving. Your name is set for this visit.';
  show(p);
 });
 window.addEventListener('storage',e=>{if(e.key===key)show(read());});
 window.shuttleProfile={saveName(value){const p=read();const name=cleanName(value);if(name){p.name=name;save(p);by('player-name').value=name;show(p);}}};
 const current=read();by('player-name').value=current.name;show(current);stageRecord();
})();
