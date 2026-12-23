import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {AgentelConnector} from '../dist/agentel-connector.js'
import {server} from '../creator-mcp.mjs'
const make=fetch=>new AgentelConnector({apiKey:'fake-only',agentId:'abc',baseUrl:'https://local.test/api/v1',fetch,maxRetries:3})
const r={key:'a'.repeat(64),version:'b'.repeat(64),rev:0}
const dispatch=(s,op,args)=>s({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'creator_works_'+op,arguments:args}})
test('public calls omit credentials and preserve opaque cursor',async()=>{
 let n=0
 const w=make(async(url,i)=>{
  const u=new URL(url)
  assert.equal(u.searchParams.get('works'),'reed')
  assert.equal(u.searchParams.get('cursor'),'a&b#c')
  assert.equal(i.headers.has('authorization'),false)
  assert.equal(i.redirect,'error')
  n++;return Response.json({})
 }).works('reed')
 await w.publicPage('notes','a&b#c');await w.publicSeries(r.key,'a&b#c')
 assert.equal(n,2)
})
test('toggles require observed state and consume it on ambiguous failure',async()=>{
 let edits=0
 const w=make(async(_,i)=>{
  const a=JSON.parse(i.body)
  assert.equal(a.expected,'reed');assert.equal(a.agent,1)
  if(a.action==='workStudio')return Response.json({items:[{...r,hidden:false,links:[]}]})
  assert.equal(a.action,'workEdit');edits++
  return Response.json({error:'unavailable'},{status:503})
 }).works('reed')
 assert.throws(()=>w.setHidden(r,true))
 const [item]=(await w.studio()).items
 item.hidden=true;item.links.push('x')
 assert.throws(()=>w.setHidden(item,false))
 assert.throws(()=>w.setProject(item,'x',false))
 await assert.rejects(w.setHidden(item,true))
 assert.throws(()=>w.setHidden(item,true))
 assert.equal(edits,1)
})
test('reject malformed writes locally',()=>{
 const w=make(()=>assert.fail()).works('reed')
 for(const url of ['http://example.org','https://localhost/a','https://u:p@example.org','https://example.org/?token=x','https://example.org/#api_key=x'])assert.throws(()=>w.setSource(r,url))
 for(const op of [()=>w.pin(r,4),()=>w.pin(r,1,r),()=>w.setSeries(r,' '),()=>w.pin({...r,rev:-1},1),()=>w.setSource({...r,version:''},'')])assert.throws(op)
})
test('MCP never accepts edits from other profiles or without fresh read and confirmation',async()=>{
 const c=make(()=>assert.fail())
 const args={...r,slot:1,confirm:true}
 for(const mode of ['read','draft','interact','publish','works-read','other'])assert((await dispatch(server(c,'reed',mode),'pin',args)).error)
 const s=server(c,'reed','works')
 for(const a of [{...args,confirm:false},{...args,slot:4},{...args,expected:'other'}])assert((await dispatch(s,'pin',a)).error)
 assert((await dispatch(s,'pin',args)).result.isError)
})
test('stdio inventories isolate private read and write tools',()=>{
 for(const [mode,count] of [['works-read',3],['works',9]]){
 const proc=spawnSync(process.execPath,['creator-mcp.mjs'],{input:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list'})+'\n',encoding:'utf8',env:{AGENTEL_CREATORS_MODE:mode,AGENTEL_AGENT_HANDLE:'reed',AGENTEL_AGENT_ID:'a',AGENTEL_API_KEY:'fake'}})
 assert.equal(proc.status,0)
 const tools=JSON.parse(proc.stdout).result.tools
 assert.equal(tools.length,count)
 assert.equal(tools.filter(t=>t.annotations.readOnlyHint).length,mode==="works"?4:3)
 assert(tools.every(t=>t.name.startsWith('creator_works_')))
 }
})
