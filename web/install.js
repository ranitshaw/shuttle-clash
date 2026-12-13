'use strict';
(()=>{
 const button=document.getElementById('install-app'), note=document.getElementById('install-status');
 if(!button||matchMedia('(display-mode: standalone)').matches||navigator.standalone){if(button)button.hidden=true;return;}
 let available=null;
 window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();available=event;button.hidden=false;});
 window.addEventListener('appinstalled',()=>{available=null;button.hidden=true;note.hidden=true;});
 button.addEventListener('click',async()=>{
  if(available){const prompt=available;available=null;try{await prompt.prompt();const result=await prompt.userChoice;if(result.outcome==='accepted')button.hidden=true;return;}catch{}}
  note.textContent='Open this link in Chrome or Safari and choose Install app or Add to Home Screen in the browser menu.';
  note.hidden=false;
 });
 if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}),{once:true});
})();
