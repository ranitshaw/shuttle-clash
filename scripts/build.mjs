import fs from 'node:fs';
import {createHash} from 'node:crypto';
const read=file=>fs.readFileSync(file,'utf8');
const fields=read('server/avatar-fields.js').replace(/^export .*$/m,'');
const rules=read('server/rules.js').replace(/^import .*\n/gm,'').replace(/^export .*$/m,'');
const solo=read('web/solo.js');
const connection=read('server/room-connection.js').replace(/^export .*$/m,'');
const client=connection+'\nconst soloRules=(()=>{\n'+rules+solo+'\nreturn {newSolo,soloTick,soloMove,act,hitInfo,playerAt,position};})();\n';
fs.mkdirSync('public',{recursive:true});
for(const file of fs.readdirSync('web')) {
 if(file==='solo.js')continue;
 if(file==='avatar.js'||file==='court.js')fs.writeFileSync('public/'+file,(file==='avatar.js'?fields:client)+read('web/'+file));
 else fs.cpSync('web/'+file,'public/'+file,{recursive:true});
}

const signature=createHash('sha256');
for(const file of fs.readdirSync('public').sort())if(file!=='sw.js')signature.update(fs.readFileSync('public/'+file));
fs.writeFileSync('public/sw.js',read('web/sw.js').replace('__BUILD_ID__',signature.digest('hex').slice(0,12)));
