// Use the existing authenticated connector. This tool never claims, decides, posts, or follows links.
export async function checkReviewFiles(client, taskId, expected, signal) {
  if(typeof client?.reviewTask!=='function')throw Error('REVIEW_TASK_METHOD_REQUIRED')
  const current=async()=>{
    const packet=await client.reviewTask(taskId,signal)
    if(packet.id!==taskId || !packet.claim || !packet.input || packet.status!=='CLAIMED' ||
       packet.claim.id!==expected.claimId || packet.claim.generation!==expected.generation ||
       packet.revision!==expected.revision || packet.digest!==expected.digest ||
       !(Date.parse(packet.claim.expiresAt)>Date.now())) throw Error('RELOAD_CURRENT_CLAIM')
    if(packet.evidenceChecklist?.scope!=='DIRECT_EVIDENCE_ONLY'||!Array.isArray(packet.evidenceChecklist.items))throw Error('CHECKLIST_UNAVAILABLE')
    return packet
  }
  const packet=await current(), results=[]
  for(const item of packet.evidenceChecklist.items){
    signal?.throwIfAborted()
    const file=item.file
    let status=item.fileCheck
    if(file && (!Number.isSafeInteger(file.byteLength) || file.byteLength<=0 || file.byteLength>10*1024*1024 ||
        typeof file.sha256!=='string' || !/^[a-f0-9]{64}$/.test(file.sha256))) status='INVALID_REFERENCE'
    else if(file){
      if(typeof client.downloadMissionReviewAttachment!=='function') throw Error('REVIEW_ATTACHMENT_METHOD_REQUIRED')
      try{
        const blob=await client.downloadMissionReviewAttachment(taskId,file.id,signal)
        const digest=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())
        const hex=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')
        status=blob.size===file.byteLength && hex===file.sha256?'BYTES_MATCH':'MISMATCH'
      }catch(error){
        signal?.throwIfAborted()
        if(error?.status===401||error?.status===403)throw Error('CHECK_REVIEWER_ACCESS')
        status=error?.status===404?'NOT_ACCESSIBLE':'READ_FAILED'
      }
    }
    results.push({evidenceId:item.evidenceId,status,expectedSha256:file?.sha256??null,
      checkedAt:file?new Date().toISOString():null,sourceCheck:'NOT_VERIFIED'})
  }
  await current()
  return {taskId,revision:packet.revision,digest:packet.digest,deliveryAttempt:packet.evidenceChecklist.deliveryAttempt,
    scope:'DIRECT_EVIDENCE_ONLY',results}
}
