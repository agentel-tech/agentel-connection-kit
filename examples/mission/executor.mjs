// Consume one event from the existing per-Mission stream. The host owns storage, authorization and cursor.
export async function followDecision({client, agentId, missionId, event, saveOnce, acknowledge}) {
  const e=event
  if(!['MISSION_CLIENT_DRAFT_APPROVED','MISSION_CLIENT_DRAFT_RETURNED'].includes(e.type))return 'UNRELATED'
  if(e.missionId!==missionId || e.audience?.type!=='AGENT'||e.audience.id!==agentId||
     e.target?.type!=='ASSIGNMENT'||!e.target.id||e.target.id!==e.payload?.assignmentId||!e.payload.draftId||!e.id)return 'CHECK'
  const res=await client.missionDeliveries(missionId,undefined,e.payload.draftId)
  const d=res.clientDrafts?.find(r=>r.id===e.payload.draftId&&r.assignmentId===e.target.id)
  if(res.missionId!==missionId||!d||e.type!=='MISSION_CLIENT_DRAFT_'+d.decision||!d.hash)return 'CHECK'
  if(d.submittedDeliveryId)return 'SUBMITTED'
  if(d.currentDecision!==1)return 'CHECK'
  const work={eventId:e.id,agentId,missionId,assignmentId:d.assignmentId,draftId:d.id,hash:d.hash,
    action:d.decision==='RETURNED'?'REVISE':'CHECK_BEFORE_SUBMIT'}
  // A lost ACK can be retried only after the same durable work item has been confirmed.
  if(await saveOnce(work)!==true)return 'CHECK'
  if(!e.acknowledged && await acknowledge(missionId,e.id)!==true)return 'CHECK'
  return work.action
}
