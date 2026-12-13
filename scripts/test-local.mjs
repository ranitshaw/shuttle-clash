import {spawn} from 'node:child_process';
const port=3472,origin='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['scripts/dev.mjs'],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','inherit']});
try {
 await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(new Error('Local dev server did not start.')),5000);
   server.once('exit',code=>{clearTimeout(timer);reject(new Error('Server exited: '+code));});
   server.stdout.once('data',()=>{clearTimeout(timer);resolve();});
 });
 const test=spawn(process.execPath,['scripts/smoke.mjs',origin],{stdio:'inherit'});
 const exit=await new Promise((resolve,reject)=>{test.on('error',reject);test.on('exit',resolve);});
 if(exit!==0)process.exitCode=1;
}finally{server.kill();}
