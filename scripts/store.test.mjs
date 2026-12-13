import assert from 'node:assert/strict';
import {test} from 'node:test';
import {supabaseStore} from '../server/store.js';
test('PostgREST adapter explicitly filters writes and never uses a browser key',async ()=>{
 const call=[];
 const transport=async(u,options)=>{
  call.push({u,options});
  if(options.method==='HEAD')return new Response(null,{headers:{'content-range':'0-0/1'}});
  if(options.method==='GET')return Response.json([{version:3,data:{code:'ABCDEFGH'}}]);
  if(options.method==='DELETE')return new Response(null,{status:204});
  return Response.json([{code:'ABCDEFGH'}]);
 };
 const store=supabaseStore('https://test.supabase.co','sb_secret_dummy_not_a_real_key',transport);
 assert.throws(()=>supabaseStore('https://test.supabase.co','sb_publishable_dummy',transport));
 assert.equal(await store.count(123),1);
 assert.equal(await store.insert('ABCDEFGH',456,{}),true);
 assert.equal((await store.get('ABCDEFGH',123)).version,3);
 assert.equal(await store.save('ABCDEFGH',3,{score:[1,0]}),true);
 assert.equal(call[3].u.searchParams.get('version'),'eq.3');
 assert.equal(JSON.parse(call[3].options.body).version,4);
 assert.equal(call.every(c=>!('Authorization' in c.options.headers)),true);
 await store.prune(123);
 assert.equal(call[4].u.searchParams.get('expires'),'lte.123');
});
