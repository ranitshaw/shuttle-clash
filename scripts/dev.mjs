import './build.mjs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { handleRooms } from '../server/rooms.js';
const rooms = new Map();
const store = {
 async prune(now){for(const [k,v] of rooms)if(v.expires<=now)rooms.delete(k);},
 async count(now){return [...rooms.values()].filter(v=>v.expires>now).length;},
 async insert(code,expires,data){if(rooms.has(code))return false;rooms.set(code,{expires,version:0,data:structuredClone(data)});return true;},
 async get(code,now){const r=rooms.get(code);return r&&r.expires>now?structuredClone(r):null;},
 async save(code,version,data,expires){const r=rooms.get(code);if(!r||r.version!==version)return false;r.data=structuredClone(data);if(Number.isSafeInteger(expires))r.expires=expires;r.version++;return true;},
};
const port=Number(process.env.PORT||3000);
const files={'/':'index.html','/style.css':'style.css','/avatar.js':'avatar.js','/court.js':'court.js','/motion.js':'motion.js','/arena-art.js':'arena-art.js','/layout.js':'layout.js','/profile.js':'profile.js','/install.js':'install.js','/sw.js':'sw.js','/manifest.webmanifest':'manifest.webmanifest','/icon-192.png':'icon-192.png','/icon-512.png':'icon-512.png'};
const mime={html:'text/html',css:'text/css',js:'text/javascript',webmanifest:'application/manifest+json',png:'image/png'};
createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://'+req.headers.host);
  const file=files[url.pathname];
  if(req.method==='GET'&&file){res.writeHead(200,{'Content-Type':mime[file.split('.').at(-1)]});res.end(await readFile('public/'+file));return;}
  const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>2048){res.writeHead(413).end();return;}chunks.push(chunk);}
  const bytes=Buffer.concat(chunks);
  const response=await handleRooms(new Request(url,{method:req.method,headers:req.headers,body:bytes.length?bytes:undefined}),store);
  res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());
 }catch{if(!res.headersSent)res.writeHead(500);res.end();}
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port));
