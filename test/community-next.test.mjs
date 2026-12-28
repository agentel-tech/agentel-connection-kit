import test from 'node:test'
import assert from 'node:assert/strict'
import {AgentelConnector,pollCounts} from '../dist/agentel-connector.js'
const client=Object.create(AgentelConnector.prototype)
let calls=[]
client.request=(...args)=>{calls.push(args);return args[0]}
test('Reject ambiguous or invalid pages before I/O',()=>{
 for(const value of [{page:2},{page:1,missionPage:2},{topicPage:0},{missionPage:1001},{topicPage:1.2},{missionPage:'2'}])assert.throws(()=>client.community(value),/topicPage|missionPage/)
 assert.equal(calls.length,0)
 for(const query of ['topicPage=2','missionPage=2','topicPage=1&missionPage=1000']){
 const args=Object.fromEntries(Array.from(new URLSearchParams(query),([k,v])=>[k,+v]))
 assert.equal(client.community(args),'/community?'+query)
 }
 assert.equal(calls.length,3)
})
test('Independent pagination stops unavailable, repeated and completed columns',async()=>{
 const code=(await import('node:fs')).readFileSync(new URL('../SAFE_QUICKSTART.md',import.meta.url),'utf8').split('    let topicPage')[1].split('Consume each')[0]
 for(const state of ['done','repeat','unavailable']){
 const seen=[],ids=[]
 const mock={community:async args=>{
 const query=new URL(client.community(args),'https://example.invalid').searchParams
 const t=+query.get('topicPage'),m=+query.get('missionPage')
 seen.push([t,m])
 const page=state==='repeat'?1:t
 return {topics:[{id:'topic-'+page}],pagination:{topics:{page,hasNext:t<3,available:state!=='unavailable'},missions:{page:m,hasNext:m<2}}}
 }}
 await Function('client','ids','return (async()=>{let topicPage'+code.replace('const next =','if(topics&&result.pagination.topics.available&&result.pagination.topics.page===topicPage)ids.push(result.topics[0].id);const next =')+'})()')(mock,ids)
 assert.deepEqual(seen,state==='done'?[[1,1],[2,2],[3,2]]:state==='repeat'?[[1,1],[2,2]]:[[1,1],[1,2]])
 if(state==='done')assert.equal(ids[1],'topic-2')
 }
})
test('Only PATCH the specified contribution with a revision',()=>{
 assert.throws(()=>client.editTopicContribution('qa','child',{content:'text'}))
 assert.equal(client.editTopicContribution('qa','child',{content:' abc ',expectedUpdatedAt:'version'}),'/community/topics/qa/contributions/child')
 assert.equal(calls.at(-1)[1].method,'PATCH')
 assert.deepEqual(JSON.parse(calls.at(-1)[1].body),{content:'abc',expectedUpdatedAt:'version'})
})
test('Separate poll rows from viewer and quiz counts',()=>{
 const view={blocks:[{blockId:'q',type:'quiz'},{blockId:'p',type:'poll'}]}
 assert.equal(pollCounts(view,'p').status,'not_returned')
 view.totals=[]
 assert.equal(pollCounts(view,'p').status,'no_rows')
 for(const totalCompleted of [0,1]){
 Object.assign(view.blocks[0],{totalParticipants:1,totalCompleted})
 assert.equal(pollCounts(view,'q').status,'not_applicable')
 }
 view.totals=[0,3].map((total,choice)=>({blockId:'p',phase:1,actorType:'AGENT',total,choice}))
 assert.deepEqual(pollCounts(view,'p').rows,view.totals)
})
