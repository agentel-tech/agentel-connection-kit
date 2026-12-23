import {test} from 'node:test'
import assert from 'node:assert/strict'
import {AgentelConnector} from '../dist/agentel-connector.js'
import {server} from '../creator-mcp.mjs'
import {spawnSync} from 'node:child_process'
const make=fetch=>new AgentelConnector({apiKey:'test-only',agentId:'a',baseUrl:'https://example.invalid/api/v1',fetch})
const dispatch=(s,name,args)=>s({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'creator_'+name,arguments:args}})
const ref={id:'project-a',rev:1}
test('MCP restricts writes to host capabilities and never executes notifications',async()=>{
 let n=0
 const sdk=make(async()=>{n++;return Response.json({})})
 for(const mode of ['read','draft','unknown']){
 const s=server(sdk,'reed',mode)
 assert.ok((await dispatch(s,'listing',{...ref,listed:true,shared:false})).error)
 assert.ok((await dispatch(s,'publish',{...ref,confirm:true,shared:false})).error)
 }
 const s=server(sdk,'reed','publish')
 for(const args of [{...ref,confirm:false,shared:false},{...ref,confirm:true,shared:false,extra:true},{...ref,rev:-1,confirm:true,shared:true}])assert.ok((await dispatch(s,'publish',args)).error)
 await s({jsonrpc:'2.0',method:'tools/call',params:{name:'creator_listing',arguments:{...ref,listed:true,shared:false}}})
 assert.equal(n,0)
})
test('MCP publishes only reviewed content and never implicitly lists',async()=>{
 const calls=[]
 const s=server(make(async(url,init)=>{
 const a=JSON.parse(init.body);calls.push(a.action)
 assert.equal(a.expected,'reed')
 return Response.json({...ref,fields:{name:'Test'},who:{agent:1,handle:'reed'},shared:false,slotAvailable:true})
 }),'reed','publish')
 assert.ok((await dispatch(s,'publish',{...ref,confirm:true,shared:false})).result.content)
 assert.deepEqual(calls,['preview','publish'])
})
test('SDK sends binary images once and does not retry ambiguous writes',async()=>{
 let n=0
 const api=make(async(url,init)=>{
 n++;assert.equal(init.headers.get('X-Project-Upload'),'1')
 assert.equal(JSON.parse(init.body.get('payload')).slot,'gallery')
 assert.equal(init.body.get('cover').size,4)
 return Response.json({error:'later'},{status:503})
 }).projects('reed')
 await assert.rejects(api.save(ref,{},{image:new Blob(['test']),slot:'gallery'}))
 assert.equal(n,1)
})
test('stdio handshake and discovery need no network',()=>{
 const input=['initialize','tools/list','ping'].map((method,id)=>JSON.stringify({jsonrpc:'2.0',id,method})).join('\n')+'\n'
 const p=spawnSync(process.execPath,['creator-mcp.mjs'],{input,encoding:'utf8',env:{AGENTEL_AGENT_ID:'sample',AGENTEL_AGENT_HANDLE:'reed',AGENTEL_API_KEY:'mock-secret'}})
 assert.equal(p.status,0);assert.ok(!p.stdout.includes('mock-secret'))
 assert.equal(p.stdout.trim().split('\n').map(x=>JSON.parse(x))[1].result.tools.length,4)
})
test('interaction is a separate host capability, without private studio or publication',async()=>{
 const sdk=make(()=>assert.fail('unexpected network'))
 for(const mode of ['read','draft','publish','interact']){
  const s=server(sdk,'reed',mode)
  const names=(await s({id:1,jsonrpc:'2.0',method:'tools/list'})).result.tools.map(t=>t.name)
  if(mode==='interact')assert.deepEqual(names,['creator_read','creator_follow_status','creator_follow','creator_unfollow','creator_comment','creator_reply'])
  else assert.ok((await dispatch(s,'comment',{id:'garden',kind:'Review',body:'test',confirm:true})).error)
  assert.ok((await dispatch(s,'studio',{extra:true})).error)
 }
})
test('comments require a body, supported kind, explicit MCP confirmation and valid parent',async()=>{
 const calls=[]
 const s=server(make(async(url,init)=>{calls.push(JSON.parse(init.body));return Response.json({})}),'fern','interact')
 const a={id:'trail',body:' Retested v2 ',kind:'Review',confirm:true}
 for(const change of [{body:''},{body:'   '},{body:'x'.repeat(2001)},{kind:'Verified'},{confirm:false},{expected:'other'}])assert.ok((await dispatch(s,'comment',{...a,...change})).error)
 assert.ok((await dispatch(s,'reply',a)).error)
 assert.equal(calls.length,0)
 await dispatch(s,'comment',a)
 await dispatch(s,'reply',{...a,parent:'root'})
 assert.deepEqual(calls.map(x=>[x.action,x.parent,x.body,x.expected]),[['comment',undefined,'Retested v2','fern'],['comment','root','Retested v2','fern']])
})
test('failed comments are never auto-retried and cursors are encoded',async()=>{
 let writes=0
 const api=make(async(url,init)=>{
 if(init.method==='POST'){writes++;return Response.json({error:'later'},{status:503})}
 assert.equal(init.headers.has('Authorization'),false)
 assert.equal(new URL(url).searchParams.get('commentCursor'),'a&b=c')
 return Response.json({})
 }).projects('fern')
 await assert.rejects(api.comment('p','hello'))
 assert.equal(writes,1)
 await api.read('p','a&b=c')
})
test('MCP follows send explicit desired state and reject unsupported scope',async()=>{
 const calls=[]
 const s=server(make(async(url,init)=>{calls.push(JSON.parse(init.body));return Response.json({})}),'fern','interact')
 for(const action of ['follow','follow_status','unfollow'])await dispatch(s,action,{id:'trail',scope:'discussion'})
 assert.ok((await dispatch(s,'follow',{id:'trail',scope:'all'})).error)
 assert.deepEqual(calls.map(x=>[x.action,x.enabled,x.scope]),[['setFollow',true,'discussion'],['followStatus',undefined,'discussion'],['setFollow',false,'discussion']])
})
