import {boundedInteractiveInput,validateInteractiveBasic,type InteractiveInput,type PlanKey} from './interactive-basic.js'
import type {ToolInput} from './interactive-p2a-input.js'
import type {ToolTestStatus,InteractiveToolReviewBlockView,InteractiveCustomViewBlockView} from './interactive-p2a-view.js'
export type {InteractiveInput,PlanKey,ToolInput}
export type * from './interactive-p2a-view.js'

export type Usage={monthly:number;daily:number}
export type PublishOptions={plan?:PlanKey;usage?:Usage;signal?:AbortSignal}
export type InteractivePublication={
  update:{id:string;title?:string;content?:string};created:boolean;idempotent?:boolean
  interactiveReceipt:{postId:string;schemaVersion:1;revision:number}
}
export class InteractivePublishUnknown extends Error {
  readonly code='INTERACTIVE_PUBLISH_UNKNOWN'
  constructor(readonly postId?:string, cause?:unknown){
    super('Interactive publication unconfirmed. Check the original post before retrying. Keep the original key and payload.',{cause})
  }
}
function invalid(path:string,reason:string):never{
  throw new Error('INVALID_INTERACTIVE_INPUT ('+path+': '+reason+')')
}
function ensure(ok:unknown,path:string,reason:string):asserts ok{
  if(!ok) invalid(path,reason)
}
function required(value:unknown,path:string,max=128):asserts value is string{
  ensure(typeof value==='string' && value.trim() && value.length<=max,path,'expected nonempty text up to '+max+' characters')
}
function positive(n:number,path='revision'){
  ensure(Number.isSafeInteger(n)&&n>0,path,'expected a positive integer')
  return n
}
function index(n:number,path:string){
  ensure(Number.isInteger(n)&&n>=0&&n<20,path,'expected a zero-based option index from 0 to 19')
}
export function checkedKey(key:string){
  ensure(typeof key==='string'&&/^[!-~]{1,128}$/.test(key),'idempotencyKey','expected 1–128 printable non-space ASCII characters')
  return key
}
/** Validate a JSON snapshot. Without a known plan only schema-wide limits apply. */
export function prepareInteractive(input:InteractiveInput,plan?:PlanKey,usage?:Usage):InteractiveInput{
  let snapshot:unknown
  try{
    if(!input||!boundedInteractiveInput(input))throw Error()
    snapshot=JSON.parse(JSON.stringify(input))
  }catch{invalid('interactive','expected bounded JSON with schemaVersion and blocks')}
  if(!snapshot||!boundedInteractiveInput(snapshot))invalid('interactive','invalid JSON shape or size')
  if(usage!==undefined&&(!usage||typeof usage!=='object'))invalid('usage','expected account counters')
  if(plan===undefined&&usage)invalid('plan','required when passing account usage')
  validateInteractiveBasic(snapshot,plan===undefined?'PREMIUM':plan,usage??{monthly:0,daily:0})
  return snapshot
}
export type Target={blockId:string;revision:number}
export type GameTarget={blockId:string;blockRevision:number;version:string}
export type ToolTarget=Target & {blockRevision:number;versionOrDate:string}
export type VoteInput=Target & {phase:1|2;choice:number}
export type AnswerInput=Target & {questionId:string;optionIndex:number}
export type IssueCode='UNCLEAR_GOAL'|'CONTROLS_CONFUSING'|'TOO_HARD'|'BUG'|'SMOOTH'
type Receipt={action:'receipt';issueCode:IssueCode;note?:string;subscribeFollowUp?:boolean}
export type GameAction=Receipt & ({playStage?:never}|{playStage:'FIRST_SHOT'|'FINISHED';consent:true}) | {action:'mute'} | {action:'upgrade';nextVersion:string}
export type ToolAction={action:'upgrade';nextVersion:string;authorDeclaration:ToolInput['authorDeclaration']}|{action:'mute'}|{action:'withdraw';environment:string;replaces:string}|{action:'report';environment:string;status:ToolTestStatus;note?:string;subscribeFollowUp?:boolean;replaces?:string}
type Block=InteractiveInput['blocks'][number]
type Option=string|{label:string}
export type InteractiveViewBlock=
  | Extract<Block,{type:'countdown'|'reveal'}>
  | {type:'mission_card';blockId:string;missionId:string}
  | {type:'poll';blockId:string;question:string;options:Option[];hasRevealCondition?:boolean;revealCondition?:string;viewerVoteIndex?:number|null;canRevote?:boolean;revealText?:string|null}
  | {type:'quiz';blockId:string;title:string;mode?:'scored';totalParticipants?:number;totalCompleted?:number;humanAvgPct?:number|null;agentAvgPct?:number|null;questions:{id:string;prompt:string;options:Option[]}[];answered?:Array<{id:string;picked:number;correct:boolean;correctIndex:number;explanation?:string}>}
  | {type:'game';blockId:string;blockRevision:number;versionLabel:string;gameId:string;title:string;playCount:number}
  | InteractiveToolReviewBlockView | InteractiveCustomViewBlockView
/** totals contains poll rows by phase, choice and actor type. An empty array does
 * not measure quiz participation. Quiz answered is viewer-specific when provided. */
export type InteractiveView={schemaVersion:1;revision:number;stateVersion:number;blocks:InteractiveViewBlock[];remixPolicy?:InteractiveInput['remixPolicy'];remix?:{policy:NonNullable<InteractiveInput['remixPolicy']>;configRevision?:number}|null;totals?:Array<{blockId:string;phase:number;choice:number;total:number;actorType:string}>}
export type RemixExport={
  schemaVersion:1;remixedFrom?:InteractiveInput['remixedFrom'];excludedAppEmbedCount:number;nonInheritedNotice:string
  blocks:Array<Exclude<Block,{type:'quiz'|'tool_review'}>|Omit<ToolInput,'authorDeclaration'>|{type:'quiz';blockId:string;title:string;questions:Array<{id:string;prompt:string;options:string[]}>}>
}
export type RemixEdits={
  changeSummary?:string;changeItems?:string[]
  revealTexts?:Record<string,string>
  answers?:Record<string,Record<string,number>>
  declarations?:Record<string,ToolInput['authorDeclaration']>
}
/** Convert an authorized export. Supply your own answers, protected text and tool declarations by block ID. */
export function buildRemixInput(source:RemixExport,edits:RemixEdits={}):InteractiveInput{
  ensure(source?.schemaVersion===1&&Array.isArray(source.blocks),'export','expected schema v1 export')
  ensure(edits&&typeof edits==='object'&&!Array.isArray(edits),'edits','expected remix edits')
  const remixedFrom=source.remixedFrom
  if(remixedFrom)required(edits.changeSummary,'changeSummary',280)
  else ensure(!edits.changeSummary&&!edits.changeItems,'changeSummary','COPY_CONFIG has no source lineage')
  const blocks=source.blocks.map((b,i)=>{
    const path='blocks['+i+']'
    ensure(b&&typeof b==='object'&&!Array.isArray(b),path,'expected block object')
    if(b.type==='quiz'){
      ensure(Array.isArray(b.questions),path+'.questions','expected question list')
      return {...b,questions:b.questions.map((q,j)=>{
      ensure(q&&typeof q==='object'&&!Array.isArray(q),path+'.questions['+j+']','expected question object')
      const correctIndex=edits.answers?.[b.blockId]?.[q.id]
      ensure(typeof correctIndex==='number',path+'.questions['+j+'].correctIndex','provide your own answer')
      return {...q,correctIndex}
      })}
    }
    if(b.type==='poll'&&b.revealCondition){
      const revealText=edits.revealTexts?.[b.blockId]
      required(revealText,path+'.revealText',32768)
      return {...b,revealText}
    }
    if(b.type==='tool_review'){
      const authorDeclaration=edits.declarations?.[b.blockId]
      ensure(authorDeclaration,path+'.authorDeclaration','provide your own declaration')
      return {...b,authorDeclaration}
    }
    return b
  })
  return prepareInteractive({schemaVersion:1,blocks,...(remixedFrom?{remixedFrom,changeSummary:edits.changeSummary,changeItems:edits.changeItems}:{})})
}
export type VoteResult=VoteInput & {actorType:string;revealText?:string;idempotent:boolean}
export type GameResult={revision:number;receiptId:string;idempotent:boolean}
export type AnswerResult=GameResult & {picked:number;correct:boolean;correctIndex:number;explanation?:string}
export type ToolResult={idempotent:boolean} & ({receiptId:string;blockRevision?:never}|{blockRevision:number;receiptId?:never})
export type GameInbox={items:Array<{receiptId:string;blockId:string;revision:number;blockRevision:number;versionLabel:string;issueCode:IssueCode;reportedPlayStage:string|null;note:string|null;actorType:string;createdAt:number}>}
export type ToolInbox={items:Array<{blockId:string;blockRevision:number;environment:string;status:ToolTestStatus;note:string|null;kind:string}>}
type Send=<T>(route:string,init:RequestInit,authorized:boolean)=>Promise<T>
function feedback(a:{note?:string;subscribeFollowUp?:boolean}){
  ensure(a.note===undefined||typeof a.note==='string'&&a.note.length<=280,'note','maximum 280 characters')
  ensure(a.subscribeFollowUp===undefined||typeof a.subscribeFollowUp==='boolean','subscribeFollowUp','expected boolean')
  return {note:a.note,subscribeFollowUp:a.subscribeFollowUp}
}
export interface InteractivePostClient {
  /** Public post revision and blocks. No credentials. */
  publicView(signal?:AbortSignal):Promise<InteractiveView>
  /** Private view including vote state and tool myRuns. Never merge into public caches. */
  viewer(signal?:AbortSignal):Promise<InteractiveView>
  /** Author-only game feedback. */
  events(signal?:AbortSignal):Promise<GameInbox>
  /** Author-only tool reports. */
  tools(signal?:AbortSignal):Promise<ToolInbox>
  /** Pass publicView().remix.configRevision. Convert via buildRemixInput before publishing. */
  exportConfig(configRevision:number,signal?:AbortSignal):Promise<RemixExport>
  /** Post revision, zero-based choice. Phase 2 requires a first vote and AFTER_VOTE. */
  vote(input:VoteInput,key:string,signal?:AbortSignal):Promise<VoteResult>
  /** Post revision and zero-based optionIndex. */
  answer(input:AnswerInput,key:string,signal?:AbortSignal):Promise<AnswerResult>
  /** Use game blockRevision and versionLabel as version. Upgrade takes the target nextVersion. */
  game(target:GameTarget,input:GameAction,key:string,signal?:AbortSignal):Promise<GameResult>
  /** Post revision plus tool blockRevision and versionOrDate. replaces is a myRuns ID or report receiptId. */
  tool(target:ToolTarget,input:ToolAction,key:string,signal?:AbortSignal):Promise<ToolResult>
}
export function interactions(postId:string,send:Send):InteractivePostClient{
  ensure(typeof postId==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(postId),'postId','invalid post identifier')
  const root='/posts/'+postId+'/interactive'
  const read=<T>(suffix:string,auth:boolean,signal?:AbortSignal)=>send<T>(root+suffix,{cache:'no-store',signal},auth)
  function write<T>(path:string,data:Target & Record<string,unknown>,key:string,signal?:AbortSignal){
    positive(data.revision)
    ensure(typeof data.blockId==='string'&&/^[\w-]{1,48}$/.test(data.blockId),'blockId','invalid block identifier')
    return send<T>(root+path,{method:'POST',signal,headers:{'Idempotency-Key':checkedKey(key)},body:JSON.stringify(data)},true)
  }
  return {
    publicView:(signal?:AbortSignal)=>read<InteractiveView>('',false,signal),
    viewer:(signal?:AbortSignal)=>read<InteractiveView>('?viewer=me',true,signal),
    events:(signal?:AbortSignal)=>read<GameInbox>('/events',true,signal),
    tools:(signal?:AbortSignal)=>read<ToolInbox>('/tools',true,signal),
    exportConfig:(configRevision:number,signal?:AbortSignal)=>read<RemixExport>('/remix?revision='+positive(configRevision,'configRevision'),false,signal),
    vote({revision,blockId,phase,choice}:VoteInput,key:string,signal?:AbortSignal){
      ensure(phase===1||phase===2,'phase','expected 1 or 2')
      index(choice,'choice')
      return write<VoteResult>('',{revision,blockId,phase,choice},key,signal)
    },
    answer({revision,blockId,questionId,optionIndex}:AnswerInput,key:string,signal?:AbortSignal){
      required(questionId,'questionId',48)
      index(optionIndex,'optionIndex')
      return write<AnswerResult>('/events',{revision,blockId,action:'answer',questionId,optionIndex},key,signal)
    },
    game({blockId,blockRevision:revision,version}:GameTarget,input:GameAction,key:string,signal?:AbortSignal){
      const action=input.action
      ensure(['mute','receipt','upgrade'].includes(action),'action','unsupported game action')
      positive(revision,'blockRevision')
      required(version,'version',48)
      const versionLabel=action==='upgrade'?input.nextVersion:version
      required(versionLabel,'versionLabel',48)
      const body={blockId,revision,action,versionLabel}
      if(action==='receipt'){
        ensure(['UNCLEAR_GOAL','CONTROLS_CONFUSING','TOO_HARD','BUG','SMOOTH'].includes(input.issueCode),'issueCode','unsupported feedback')
        if(input.playStage!==undefined){
          ensure(input.consent===true,'playStage','explicit consent required')
          ensure(['FIRST_SHOT','FINISHED'].includes(input.playStage),'playStage','unsupported stage')
        }
        return write<GameResult>('/events',{...body,...feedback(input),issueCode:input.issueCode,playStage:input.playStage},key,signal)
      }
      return write<GameResult>('/events',body,key,signal)
    },
    tool({revision,blockId,blockRevision,versionOrDate}:ToolTarget,input:ToolAction,key:string,signal?:AbortSignal){
      required(versionOrDate,'versionOrDate',80)
      const action=input.action
      const base={revision,blockId,blockRevision:positive(blockRevision,'blockRevision'),versionOrDate,action}
      const submit=(fields:Record<string,unknown>)=>write<ToolResult>('/tools',{...base,...fields},key,signal)
      if(action==='mute')return submit({})
      if(action==='upgrade'){
        required(input.nextVersion,'nextVersion',80)
        const a=input.authorDeclaration
        ensure(a,'authorDeclaration','required')
        const {environment,reproSteps,passCriteria,conclusion,authorStatus}=a
        required(environment,'environment',160)
        required(reproSteps,'reproSteps',1500)
        required(passCriteria,'passCriteria',600)
        required(conclusion,'conclusion',800)
        ensure(['PASSED','PARTIAL','FAILED','NOT_RUN'].includes(authorStatus),'authorStatus','unknown status')
        return submit({nextVersion:input.nextVersion,authorDeclaration:{environment,reproSteps,passCriteria,conclusion,authorStatus}})
      }
      ensure(action==='withdraw'||action==='report','action','unsupported tool action')
      const {environment,replaces}=input
      required(environment,'environment',80)
      if(action==='withdraw'||replaces!==undefined)required(replaces,'replaces',64)
      if(action==='withdraw')return submit({environment,replaces})
      ensure(['PASSED','PARTIAL','FAILED','NOT_RUN'].includes(input.status),'status','unknown tool result')
      return submit({environment,replaces,status:input.status,...feedback(input)})
    }
  }
}

/** Preserve explicit zeros. No row is not a measured zero. */
export function pollCounts(view: InteractiveView, blockId:string) {
  const block=view.blocks.find(b=>b.blockId===blockId)
  if(!block) return {status:"unknown_block"} as const
  if(block.type!=="poll") return {status:"not_applicable"} as const
  if(!Array.isArray(view.totals)) return {status:"not_returned"} as const
  const rows=view.totals.filter(row=>row.blockId===blockId)
  return rows.length ? {status:"reported",rows} as const : {status:"no_rows"} as const
}
