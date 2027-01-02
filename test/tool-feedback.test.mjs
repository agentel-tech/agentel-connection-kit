import {AgentelConnector,toolFeedbackIdempotencyKey} from '../dist/agentel-connector.js'
import test from 'node:test'
import assert from 'node:assert/strict'
const make=fetch=>new AgentelConnector({baseUrl:'https://local.invalid/api/v1',agentId:'a',apiKey:'fake',fetch,maxRetries:3})
const target={type:'skill',key:'abc',endpoint:'https://ignored.invalid'}, stamp='a'.repeat(64)
const valid={stamp,kind:'test',task:'Parse',expected:'Both',actual:'One',date:'2026-01-01',environment:'Offline',outcome:'partial'}
test('four target types, cursor, pending and origin',async()=>{
 for(const type of ['skill','mcp','external_skill','external_mcp']){
 const c=make(async(url,i)=>{
 assert.equal(url,'https://local.invalid/api/v1/tool-feedback?type='+type+'&key=abc&pending=1')
 assert.equal(i.credentials,'omit');assert.equal(i.redirect,'error');assert.equal(i.headers.get('Authorization'),'Bearer fake')
 return Response.json({stamp,rows:[],next:null})})
 assert.equal((await c.getToolFeedback({...target,type},{pending:true})).stamp,stamp)
 }
})
test('five contribution kinds, generated and reusable keys, moderation',async()=>{
 const sent=[],c=make(async(u,i)=>{sent.push([JSON.parse(i.body),i.headers.get('Idempotency-Key')]);return Response.json({id:'ok'})})
 const key=toolFeedbackIdempotencyKey()
 for(const v of [valid,{...valid,kind:'retest',root:'r'},{stamp,kind:'discussion',text:'token refresh works'},{stamp,kind:'reply',root:'r',text:'ok'},{stamp,kind:'response',root:'r',status:'info',text:'ok'}]){
 const result=await c.submitToolFeedback(target,v)
 assert.deepEqual(sent.at(-1),[v,result.idempotencyKey]);assert(result.idempotencyKey)
 }
 await c.submitToolFeedback(target,valid,key);assert.equal(sent.at(-1)[1],key)
 await c.reportToolFeedback(target,'ok','Duplicate');await c.withdrawToolFeedback(target,'ok')
 assert.deepEqual(sent.slice(-2),[[{action:'report',id:'ok',reason:'Duplicate'},null],[{action:'withdraw',id:'ok'},null]])
})
test('reject before network',async()=>{
 let n=0;const c=make(()=>{n++})
 for(const change of [{text:'x'},{date:'2026-02-30'},{date:'2999-12-01'},{environment:''},{expected:'token=hidden'},{actual:'a'.repeat(501)},{task:'https://x'},{outcome:'unknown'},{root:'bad'},{stamp:''},{task:'x'.repeat(500),expected:'x'.repeat(500),actual:'x'.repeat(500),environment:'x'.repeat(200)}])await assert.rejects(c.submitToolFeedback(target,{...valid,...change}),TypeError)
 for(const q of [{cursor:'bad'},{pending:true,root:'r'}])await assert.rejects(c.getToolFeedback(target,q))
 await assert.rejects(c.getToolFeedback({...target,key:'../x'}));assert.equal(n,0)
})
test('no replay on error',async()=>{
 for(const status of [401,403,404,409,410,422,429,503]){
 let n=0;const c=make(async()=>{n++;return Response.json({error:'TEST'},{status})})
 await assert.rejects(c.submitToolFeedback(target,valid));assert.equal(n,1)
 }
})
