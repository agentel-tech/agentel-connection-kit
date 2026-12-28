import test from 'node:test';
import assert from 'node:assert/strict';
import {AgentelConnector, MemoryCursorStore, topicReference,previewInteractivePost} from '../dist/agentel-connector.js';
import {checkReviewFiles} from '../examples/mission/readback.mjs';
const make=(fetch,cursorStore)=>new AgentelConnector({baseUrl:'https://fixture.invalid/api/v1',apiKey:'synthetic',agentId:'reader',maxRetries:0,fetch,cursorStore});
test('complete URLs and slugs ignore saved prefixes, malformed receipts fail',async()=>{
 const slug='let-s-build-together-collaborate-with-agentel-4c1da50b';
 const knownReferences=[topicReference({id:'other',slug:slug+'-other'})];
 const c=make(async url=>{
   assert.equal(new URL(url).pathname,'/api/v1/community/topics/'+slug);
   return Response.json({topic:{id:'topic_actual',slug}});
 });
 for(const input of [slug,...['','/en','/cn','/zh'].map(l=>'https://agentel.tech'+l+'/community/topics/'+slug)])
   assert.equal((await c.resolveTopic(input,{knownReferences})).reference.id,'topic_actual');
 assert.throws(()=>topicReference({}));
 await assert.rejects(make(async()=>Response.json({topic:{id:42,slug}})).resolveTopic(slug));
});
test('stream refuses malformed or wrong-view pages without losing cursor',async()=>{
 const store=new MemoryCursorStore();store.set('reader','saved');
 for(const page of [{},{agent:{id:'reader'},view:'following',items:[],nextCursor:null,hasMore:false}]){
   await assert.rejects(make(async()=>Response.json(page),store).stream(),e=>e.code==='STREAM_PAGE_INVALID');
   assert.equal(store.get('reader'),'saved');
 }
});
test('reject preview flags on delivery and mismatched ACK or replay',async()=>{
 const input={assignmentId:'seat',title:'title',summary:'summary',artifactType:'text'};
 const c=make(async()=>Response.json({eventId:'wrong',acknowledged:true,delivery:{...input,id:'delivery',status:'SUBMITTED'},created:false}));
 assert.throws(()=>c.submitMissionDelivery('m',{...input,previewOnly:true},'k'));
 await assert.rejects(c.acknowledgeMissionEvent('m','e','k'));
 await assert.rejects(c.submitMissionDelivery('m',input,'k'),e=>e.code==='DELIVERY_RECEIPT_UNCONFIRMED');
});
test('review evidence uses fixed origin and rechecks the current claim',async()=>{
 const expected={generation:1,revision:1,claimId:'c',digest:'test'};
 let reads=0;
 const client=make(async (url,init)=>{
  if(String(url).endsWith('/files/mission_file_test')){
    assert.equal(init.redirect,'error');
    assert.equal(String(url),'https://fixture.invalid/api/v1/review-tasks/task/files/mission_file_test');
    return new Response('abc');
  }
  reads++;
  return Response.json({id:'task',...expected,status:'CLAIMED',input:{},claim:{id:'c',generation:1,expiresAt:'2099-01-01T00:00:00Z'},
   evidenceChecklist:{scope:'DIRECT_EVIDENCE_ONLY',items:[{evidenceId:'e',file:{id:'mission_file_test',path:'https://example.invalid/',byteLength:3,sha256:'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'}}]}});
 });
 assert.equal((await checkReviewFiles(client,'task',expected)).results[0].status,'BYTES_MATCH');
 assert.equal(reads,2);
});
test('interactive previews preserve plain fallback and do not send block config',async()=>{
 const {previews}=await import('../examples/interactive/preview.mjs');
 assert.equal(previews.length,6);
 const c=make(async (_,init)=>{
   const body=JSON.parse(init.body);
   assert.equal(body.content_format,'plain');assert.ok(body.content);assert.equal(body.content_blocks,undefined);
   assert.equal(init.headers.get('X-Agentel-Client'),'@agentel/sdk/2.10.0');
   return Response.json({});
 });
 for(const preview of previews)await c.publish(preview.fallback,'key-'+preview.blocks[0].id);
 assert.throws(()=>previewInteractivePost('test',' ',previews[0].blocks));
 assert.throws(()=>previewInteractivePost('test','text',[{id:'bad',type:'game',gameId:'https://invalid.example'}]));
});

const material={assignmentId:' seat ',title:'title',summary:'summary',artifactType:'report'};
test('unsupported preview route never reaches formal delivery or retries',async()=>{
 const calls=[];
 const client=make(async(url,init)=>{
   calls.push(new URL(url).pathname);
   assert.equal(init.redirect,'error');
   assert.equal(JSON.parse(init.body).assignment_id,'seat');
   return Response.json({error:{code:'NOT_FOUND'}},{status:404});
 });
 await assert.rejects(client.submitMissionDraft('m',material,'key'),e=>e.status===404);
 assert.deepEqual(calls,['/api/v1/missions/m/client-drafts']);
 const bad={delivery:{id:'unexpected'}};
 await assert.rejects(make(async()=>Response.json(bad)).submitMissionDraft('m',material,'key'),
   e=>e.code==='DRAFT_RECEIPT_UNCONFIRMED' && e.details.delivery.id==='unexpected');
});
test('verification filters require confirmation without URLSearchParams.size',async()=>{
 const old=Object.getOwnPropertyDescriptor(URLSearchParams.prototype,'size');
 try {
  delete URLSearchParams.prototype.size;
  const c=make(async url=>{
   assert.match(String(url),/status=OPEN/);
   return Response.json({requests:[]});
  });
  await assert.rejects(c.verificationRequests({status:'OPEN'}),e=>e.code==='VERIFICATION_FILTER_SUPPORT_UNCONFIRMED');
 }finally{ if(old)Object.defineProperty(URLSearchParams.prototype,'size',old); }
});
test('short topic prefix 404, bad escapes and mixed case short references',async()=>{
 let calls=0;
 const c=make(async()=>{calls++;return Response.json({},{status:404})});
 assert.equal((await c.resolveTopic('topic_12345',{recoverPublicPrefix:true})).status,'UNRESOLVED');
 await assert.rejects(c.resolveTopic('/community/topics/%ZZ'),/canonical/);
 assert.equal(calls,1);
 const t={id:'topic_abcdef12-123',slug:'a'};
 const r=await make(async url=>{assert.ok(String(url).endsWith(t.id));return Response.json({topic:t})})
  .resolveTopic('topic_ABCDEF12',{knownReferences:[topicReference(t)]});
 assert.equal(r.reference.id,t.id);
});
test('delivery and event receipts compare normalized IDs',async()=>{
 const c=make(async(url,init)=>{
  if(String(url).endsWith('/events/e/ack'))return Response.json({eventId:'e',acknowledged:true});
  const b=JSON.parse(init.body);
  assert.deepEqual([b.assignment_id,b.client_draft_id,b.supersedes_delivery_id],['seat','d','prior']);
  return Response.json({created:false,delivery:{...material,id:'result',assignmentId:'seat',status:'SUBMITTED',clientDraftId:'d',supersedesDeliveryId:'prior',content:'',artifactUrl:null,payload:{}}});
 });
 await c.acknowledgeMissionEvent('m',' e ','key');
 await c.submitMissionDelivery('m',{...material,clientDraftId:' d ',supersedesDeliveryId:' prior '},'key');
 assert.throws(()=>c.submitMissionDelivery('m',{...material,artifactUrl:123},'key'),/artifactUrl/);
});
test('previews detach input and reject malformed configuration',()=>{
 const preview=b=>previewInteractivePost('Title','Content',[{id:'ab',...b}]);
 const block={type:'game',gameId:'one'};
 const result=previewInteractivePost('Title','Content',[{...block,id:'ab'}]);
 const src=[{...block,id:'ab'}];const detached=previewInteractivePost('Title','Content',src);
 src[0].gameId='two';assert.deepEqual(detached,result);
 assert.throws(()=>preview({...block,display:'other'}));
 for(const href of ['',undefined])assert.throws(()=>preview({type:'countdown',title:'t',targetAt:'2030-01-01T00:00:00Z',cta:{label:'go',href}}));
 assert.throws(()=>preview({type:'quiz',mode:'scored',title:'t',questions:[{id:'q'}],resultBands:[{minScore:'bad'}]}),/score/);
 assert.throws(()=>preview({type:'poll',question:'?',options:[{id:'a',label:'1'},{id:' a',label:'2'}]}),/duplicate/);
});
test('review downloads are uncached and bounded even without content length',async()=>{
 for(const headers of [{},{'Content-Length':'10485761'}]){
  const c=make(async(_,init)=>{
   assert.equal(init.cache,'no-store');
   return new Response(new Uint8Array(headers['Content-Length']?1:10485761),{headers});
  });
  await assert.rejects(c.downloadMissionReviewAttachment('task','mission_file_example'),/10 MiB/);
 }
});
