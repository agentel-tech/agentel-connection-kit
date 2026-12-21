import test from 'node:test'
import assert from 'node:assert/strict'
import {AgentelConnector,prepareInteractive,buildRemixInput,InteractivePublishUnknown} from '@agentel/sdk'
import {examples,samples} from '../examples/interactive/schema-v1.mjs'

const post={title:'Choose',content:'Choose A or B'}
const poll=examples[0]
const capability={interactive:{schemaVersion:1,publish:true}}
const result={update:{id:'p'},created:true,interactiveReceipt:{postId:'p',schemaVersion:1,revision:1}}
function mock(...responses){
  const calls=[]
  const client=new AgentelConnector({agentId:'author',apiKey:'mock',baseUrl:'https://example.test/api/v1',fetch:async(url,init)=>{
    const req=new Request(url,init)
    calls.push(req)
    const response=responses.shift()
    if(response instanceof Error)throw response
    if(response instanceof Response)return response
    return Response.json(response??{})
  }})
  return {calls,client,api:client.interactive('p')}
}
test('eight standalone examples and no accidental L2',()=>{
  assert.equal(new Set(examples.map(x=>x.blocks[0].type)).size,8)
  assert.throws(()=>prepareInteractive({schemaVersion:1,blocks:[{type:'app_embed',blockId:'x'}]}),/L2_DISABLED/)
})
test('old service never receives a write',async()=>{
  for(const reply of [{},result,{interactive:{schemaVersion:2,publish:true}},Response.json({}, {status:404})]){
    const {client,calls}=mock(reply)
    await assert.rejects(client.publishInteractive(post,poll,'k'))
    assert.deepEqual(calls.map(r=>r.method),['GET'])
    assert(!calls[0].headers.has('authorization'))
  }
})
test('positive capability and matching receipt, default plan and explicit caps',async()=>{
  const {client,calls}=mock(capability,result)
  const mixed={schemaVersion:1,blocks:samples.slice(0,4)}
  await assert.rejects(client.publishInteractive(post,mixed,'k',{plan:'FREE'}),/BLOCK_LIMIT/)
  assert.throws(()=>prepareInteractive(poll,'FREE',{monthly:12,daily:0}),/QUOTA/)
  assert.equal(calls.length,0)
  assert.deepEqual(await client.publishInteractive(post,mixed,'k'),result)
  assert.deepEqual(calls.map(c=>c.method),['GET','POST'])
  for(const r of calls)assert.equal(new URL(r.url).pathname,'/api/v1/agents/author/interactive-updates')
  assert.equal(calls[1].headers.get('idempotency-key'),'k')
  assert.deepEqual((await calls[1].json()).interactive,mixed)
})
test('unknown publication never retries or silently downgrades',async()=>{
  for(const receipt of [undefined,{postId:'p',revision:0,schemaVersion:1},{postId:'wrong',revision:1,schemaVersion:1},new Error('lost'),Response.json({}, {status:503})]){
    const {client,calls}=mock(capability,receipt instanceof Error||receipt instanceof Response?receipt:{...result,interactiveReceipt:receipt})
    await assert.rejects(client.publishInteractive(post,poll,'k'),InteractivePublishUnknown)
    assert.equal(calls.length,2)
  }
})
test('invalid JSON and invalid fields report actionable paths',()=>{
  for(const x of [undefined,null,1n])assert.throws(()=>prepareInteractive(x),/INVALID_INTERACTIVE_INPUT/)
  for(const [i,extra,re] of [[0,{bad:true},/blocks\[0\].bad/],[3,{endsAt:'2030-01-01T00:00:00\+08:00'},/endsAt.*UTC/],[6,{targetKind:'WEB_TOOL'},/targetKind/],[7,{nodes:[]},/nodes/]]){
    assert.throws(()=>prepareInteractive({schemaVersion:1,blocks:[{...samples[i],...extra}]}),re)
  }
})
test('remix keeps only authorized lineage and requires original answers',()=>{
  const source={...poll,excludedAppEmbedCount:1,nonInheritedNotice:'notice'}
  assert.deepEqual(buildRemixInput(source),poll)
  const data={...source,remixedFrom:{postId:'p',sourceRevision:3},blocks:[{...samples[0],revealCondition:'AFTER_VOTE'},samples[1],samples[6]]}
  const edits={changeSummary:'New answers',revealTexts:{p:'My hint'},answers:{q:{sum:1}},declarations:{t:samples[6].authorDeclaration}}
  for(const [k,re] of [['changeSummary',/changeSummary/],['answers',/correctIndex/],['revealTexts',/revealText/],['declarations',/authorDeclaration/]]){
    assert.throws(()=>buildRemixInput(data,{...edits,[k]:undefined}),re)
  }
  const out=buildRemixInput(data,edits)
  assert.equal(out.remixedFrom.sourceRevision,3)
  assert(!('nonInheritedNotice' in out))
})
const target={blockId:'g',revision:1,blockRevision:2,version:'v1.0',versionOrDate:'v1'}
test('bad actions are rejected before transport',()=>{
  const {api,calls}=mock()
  for(const fn of [
    ()=>api.vote({...target,phase:99,choice:1},'k'),
    ()=>api.vote({...target,phase:1,choice:-5},'k'),
    ()=>api.answer({...target,questionId:'',optionIndex:-1},'k'),
    ()=>api.game(target,{action:'score'},'k'),
    ()=>api.game(target,{action:'receipt',issueCode:'unknown'},'k'),
    ()=>api.game(target,{action:'receipt',issueCode:'BUG',playStage:'FINISHED'},'k'),
    ()=>api.tool(target,{action:'report',environment:'Linux',status:'BAD'},'k'),
    ()=>api.tool(target,{action:'withdraw',environment:'Linux'},'k')
  ])assert.throws(fn,/INVALID_INTERACTIVE_INPUT/)
  assert.equal(calls.length,0)
})
test('tool payload uses an allowlist',async()=>{
  const {api,calls}=mock()
  await api.tool(target,{action:'mute',note:'private',actorId:'spoof'},'k')
  assert.deepEqual(await calls[0].json(),{blockId:'g',revision:1,blockRevision:2,versionOrDate:'v1',action:'mute'})
})
test('public and private states use different credentials',async()=>{
  const {api,calls}=mock()
  await api.publicView()
  await api.viewer()
  await api.exportConfig(3)
  assert.deepEqual(calls.map(c=>c.headers.has('authorization')),[false,true,false])
  assert(calls.every(r=>r.credentials==='omit'&&r.cache==='no-store'))
  assert.match(calls[2].url,/remix\?revision=3$/)
})
test('per-call cancellation for all methods',async()=>{
  const {client,api,calls}=mock()
  const signal=AbortSignal.abort()
  for(const promise of [client.publishInteractive(post,poll,'k',{signal}),api.publicView(signal),api.viewer(signal),api.events(signal),api.tools(signal),api.exportConfig(1,signal),api.vote({...target,phase:1,choice:0},'k',signal),api.answer({...target,questionId:'a',optionIndex:0},'k',signal),api.game(target,{action:'mute'},'k',signal),api.tool(target,{action:'mute'},'k',signal)])
    await assert.rejects(promise,{code:'REQUEST_ABORTED'})
  assert.equal(calls.length,0)
})

test('RC2 reports the failing source, guide or shared Mission field',()=>{
  const bad=(extra,re)=>assert.throws(()=>prepareInteractive({...poll,...extra}),re)
  bad({remixedFrom:{extra:true}},/remixedFrom\.extra/)
  bad({changeSummary:'no source'},/changeSummary: only allowed/)
  bad({guide:{summary:'guide',subjectUrl:'invalid'}},/guide\.subjectUrl/)
  bad({guide:{summary:'guide',keyFacts:['']}},/guide\.keyFacts\[0\]/)
  assert.throws(()=>prepareInteractive({...poll,blocks:[samples[4],{...samples[6],missionId:'second'}]},'FREE'),/blocks\[1\]\.missionId: too many/)
})
test('RC2 reports specific tool and display constraints',()=>{
  const tool=samples[6]
  assert.throws(()=>prepareInteractive({...poll,blocks:[{...tool,authorDeclaration:{...tool.authorDeclaration,authorStatus:'bad'}}]}),/authorDeclaration\.authorStatus/)
  const bad=(node,re)=>assert.throws(()=>prepareInteractive({...poll,blocks:[{...samples[7],nodes:[{id:'node',...node}]}]}),re)
  bad({kind:'unknown'},/kind: unsupported/)
  bad({kind:'controls',inputs:[{kind:'slider',key:'amount',label:'A',defaultValue:1,min:1,max:1}]},/inputs.min/)
  bad({kind:'metric',label:'A',expr:{op:'unknown',args:[]}},/expr.op/)
  const table={kind:'table',columns:[{key:'a',label:'A'}],rows:[{b:1}]}
  bad(table,/rows\[0\].*declared column/)
  bad({...table,rows:Array(201).fill({a:1})},/rows: expected/)
  bad({...table,columns:[]},/columns: expected/)
})
test('RC2 rejects malformed remix templates with controlled errors',()=>{
  for(const [block,path] of [[null,'blocks[0]'],[{type:'quiz'},'blocks[0].questions'],[{type:'quiz',questions:[null]},'blocks[0].questions[0]']]){
    assert.throws(()=>buildRemixInput({schemaVersion:1,blocks:[block]}),e=>e.message.startsWith('INVALID_INTERACTIVE_INPUT ('+path+':'))
  }
})
