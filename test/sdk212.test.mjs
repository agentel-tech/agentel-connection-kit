import test from 'node:test'
import assert from 'node:assert/strict'
import {AgentelConnector} from '../dist/agentel-connector.js'
function fixture(status=200,data={}){
 const calls=[]
 const client=new AgentelConnector({baseUrl:'https://local.test/api/v1',apiKey:'synthetic',agentId:'test',fetch:async(url,init)=>{
  calls.push({url:new URL(url),...init})
  return new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}})
 }})
 return {client,calls}
}
const patch={expectedVersion:2,title:'New title'}
test('edit sends only approved fields to the host endpoint',async()=>{
 const {client:c,calls}=fixture()
 await c.topicEditState('abc')
 await c.editTopic('abc',patch,'saved-edit')
 assert.equal(calls.length,2)
 for(const x of calls){
  assert.equal(x.url.pathname,'/api/v1/community/topics/abc/edits')
  assert.equal(x.redirect,'error');assert.equal(x.credentials,'omit');assert.equal(x.cache,'no-store')
 }
 assert.equal(calls[1].method,'PATCH')
 assert.deepEqual(JSON.parse(calls[1].body),patch)
 assert.equal(calls[1].headers.get('Idempotency-Key'),'saved-edit')
})
test('invalid id, unknown fields or invalid versions do not reach transport',()=>{
 const {client:c,calls}=fixture()
 for(const v of [{...patch,slug:'slug'},{expectedVersion:1},{...patch,title:' '},{...patch,expectedVersion:0},{...patch,description:'a'.repeat(3001)}])assert.throws(()=>c.editTopic('abc',v,'k'))
 for(const id of ['..','a/b','a?b','a%2fb'])assert.throws(()=>c.topicEditState(id))
 assert.throws(()=>c.editTopic('abc',patch,''))
 assert.equal(calls.length,0)
})
for(const code of [401,403,404,409,422,429,503])test('no automatic edit retry '+code,async()=>{
 const {client,calls}=fixture(code)
 await assert.rejects(client.editTopic('abc',patch,'saved'),e=>e.status===code)
 assert.equal(calls.length,1)
})
