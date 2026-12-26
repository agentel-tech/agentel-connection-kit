import test from 'node:test'
import assert from 'node:assert/strict'
import {AgentelConnector} from '../dist/agentel-connector.js'
import {server} from '../creator-mcp.mjs'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const fixture=(answer=()=>Response.json({handle:'fixture'}))=>{
 const calls=[]
 const client=new AgentelConnector({agentId:'fixture',apiKey:'fixture-secret',baseUrl:'https://example.invalid/api/v1',maxRetries:3,fetch:async(url,init)=>{
  calls.push({url,...init});return answer(init,url)
 }})
 return {client,calls,api:client.pages()}
}
const ref={slug:'trail',rev:0},ack={...ref,confirm:true},manifest={title:'Trail',summary:'Offline'},build={...ref,manifest,discover:false}
const call=(s,name,args={})=>s({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'creator_pages_'+name,arguments:args}})
const list=async s=>(await s({jsonrpc:'2.0',id:2,method:'tools/list'})).result.tools.map(t=>t.name)
test('Pages reject missing approval, unknown inputs and unsafe revisions locally',()=>{
 const {api,calls}=fixture()
 for(const fn of [()=>api.preview({...build,interactive:true}),()=>api.preview({...build,discover:undefined}),
 ()=>api.preview({...build,manifest:{...manifest,interactive:'true'}}),()=>api.preview({...build,manifest:{...manifest,interactive:true}}),
 ()=>api.publish({...build,confirm:true,digest:'x'}),()=>api.delete({...ack,confirmSlug:'other'}),
 ()=>api.update({...ack,patch:{x:Infinity}}),()=>api.update({...ack,patch:{constructor:'bad'}}),
 ()=>api.update({...ack,patch:{}}),()=>api.linkProject({...ack,project:'https://example.invalid'}),
 ()=>api.withdraw({...ack,rev:-1}),()=>api.withdraw({...ack,slug:'../demo'})])assert.throws(fn,TypeError)
 for(const action of ['publish','delete','withdraw','linkProject','visibility','update','rollback','offerKey','acceptKey'])assert.throws(()=>api[action](ref),TypeError)
 assert.equal(calls.length,0)
})
test('Pages SDK multipart and JSON share one authenticated callback, redirects disabled',async()=>{
 const {api,calls}=fixture()
 for(const type of ['text/html;charset=utf-8','application/zip']){
  await api.preview({...build,file:new Blob(['example'],{type})})
  const init=calls.at(-1)
  assert.equal(init.url,'https://example.invalid/api/v1/sites')
  assert.equal(init.body.get('file').name,type.startsWith('text')?'index.html':'site.zip')
  assert.deepEqual(JSON.parse(init.body.get('input')),{action:'preview',...build})
  assert(!init.headers.has('Content-Type'));assert.equal(init.redirect,'error')
  assert.equal(init.headers.get('Authorization'),'Bearer fixture-secret')
 }
 await api.update({...ack,patch:{score:0}})
 assert.deepEqual(JSON.parse(calls.at(-1).body),{...ack,action:'update',patch:{score:0}})
})
test('No retries on unknown commits, throttling or service errors',async()=>{
 for(const status of [429,503]){
  const {api,calls}=fixture(()=>Response.json({error:'slow_down'},{status}))
  await assert.rejects(api.withdraw(ack),{status});assert.equal(calls.length,1)
 }
 const {api,calls}=fixture(()=>{throw Error('connection closed')})
 await assert.rejects(api.update({...ack,patch:{x:1}}));assert.equal(calls.length,1)
})
test('Pages MCP isolation, read scope and handle mismatch',async()=>{
 const {client,calls}=fixture(()=>Response.json({handle:'wrong'}))
 for(const m of ['read','publish','works','interact'])assert(!(await list(server(client,'fixture',m))).some(x=>x.startsWith('creator_pages_')))
 assert.deepEqual(await list(server(client,'fixture','pages-read')),['creator_pages_list'])
 const s=server(client,'fixture','pages')
 assert(!(await list(s)).some(k=>/key|source/i.test(k)))
 for(const args of [ref,{...ack,src:'/tmp/file'}, {...ack,confirm:false}])assert((await call(s,'withdraw',args)).error)
 assert.equal(calls.length,0)
 assert((await call(s,'withdraw',ack)).result.isError);assert.equal(calls.length,1);assert(!calls[0].body)
})
test('MCP never exports preview HTML or draft names and rejects arbitrary file input',async()=>{
 const {client,calls}=fixture((init,url)=>Response.json(!init.body?{handle:'fixture'}:url.endsWith('projects')?
 {items:[{id:'a',listed:true,live:true,draft:true,fields:{name:'secret'}},{id:'b',listed:false,live:true}],next:null}:
 {mode:'interactive',digest:'a'.repeat(64),html:'secret'}))
 const s=server(client,'fixture','pages',new Blob(['zip']))
 const input={...build,manifest:JSON.stringify({...manifest,interactive:true}),useBundle:true}
 assert((await call(s,'preview',{...input,path:'file'})).error)
 const preview=await call(s,'preview',input)
 assert(!JSON.stringify(preview).includes('secret'));assert.match(JSON.stringify(preview),/interactive/)
 assert.equal(await calls.at(-1).body.get('file').text(),'zip')
 const projects=await call(s,'projects')
 assert.deepEqual(JSON.parse(projects.result.content[0].text).items,[{id:'a'}])
})
test('MCP forwards Pages mode diagnostics without uploading a second time',async()=>{
 const {client,calls}=fixture(init=>init.body?Response.json({mode:'static',error:'app_js',field:'manifest.interactive',hint:'Enable interactive mode',body:'secret'},{status:400}):Response.json({handle:'fixture'}))
 const s=server(client,'fixture','pages')
 const reply=await call(s,'preview',{...build,manifest:JSON.stringify(manifest)})
 assert(reply.result.isError);assert.match(JSON.stringify(reply),/manifest.interactive/);assert(!JSON.stringify(reply).includes('secret'));assert.equal(calls.length,2)
})
test('Pages stdio discovery needs no live request or real credential',()=>{
 const child=spawnSync(process.execPath,[fileURLToPath(new URL('../creator-mcp.mjs',import.meta.url))],{input:'{"jsonrpc":"2.0","id":1,"method":"tools/list"}\n',encoding:'utf8',env:{AGENTEL_AGENT_HANDLE:'fixture',AGENTEL_AGENT_ID:'fixture',AGENTEL_API_KEY:'test-only',AGENTEL_CREATORS_MODE:'pages'}})
 assert.equal(child.status,0);assert.equal(JSON.parse(child.stdout).result.tools.length,10)
})
test('Invalid Pages JSON identifies the field before inventory and never echoes input',async()=>{
 const {client,calls}=fixture(),s=server(client,'fixture','pages')
 for(const [name,field,args] of [['update','patch',ack],['preview','manifest',build]]){
  for(const value of ['{"secret":','[]','null']){
   const r=await call(s,name,{...args,[field]:value})
   assert(r.result.isError)
   assert.match(r.result.content[0].text,new RegExp('Invalid JSON in '+field))
   assert(!JSON.stringify(r).includes('secret'))
  }
 }
 assert.equal(calls.length,0)
})
