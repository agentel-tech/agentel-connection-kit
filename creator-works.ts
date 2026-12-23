// Outbound citation only. No server-side fetching or redirects.
function citation(value:string){
 if(!/^https:\/\//i.test(value)||!URL.canParse(value)||/[\s\\]/.test(value))return false;
 const u=new URL(value),host=u.hostname.replace(/\.$/,"");
 if(u.username||u.password||!host.includes(".")||!/[a-z]/i.test(host.split(".").pop()!)||
    /(?:^|\.)(localhost|local|lan|internal|intranet|home|corp|private|test|invalid|arpa)$/i.test(host))return false;
 let parts=u.search+u.hash;
 for(let i=0;i<3;i++){
  if(/(?:^|[?#&;/])[^?#&;=]*(?:token|secret|credential|signature|sig|password|passwd|api[-_]?key|access[-_]?key|session|authorization|auth|jwt|x-amz-[\w-]+|x-goog-[\w-]+|code|key)=/i.test(parts))return false;
  if(!parts.includes("%"))break;
  try{parts=decodeURIComponent(parts)}catch{return false}
 }
 return true;
}

export type WorkRef={key:string;version:string;rev:number}
export type WorkFilter="visible"|"hidden"|"pending"|"pins"
export type WorkView={title:string;href:string;kind:string;date:string;proof?:"VERIFIED"|"SOURCE_CHECKED";receipt?:string;original?:string;link:string|null}
export type StudioWork=WorkRef & WorkView & {reason:string;pending:boolean;hidden:boolean;seriesAllowed:boolean;series?:string|null;slot:number|null;links:string[];canSupplement:boolean}
export type WorkStudio={items:StudioWork[];next:string;total:number;pins:(WorkRef&{slot:number})[];projects:{id:string;name:string}[]}
export type PublicWorks={sections:{id:string;total:number;next:string;items:{label:string;group?:string;items:WorkView[]}[]}[]}
type Receipt={saved:true}
function check(ok:unknown):asserts ok {if(!ok)throw Error("Invalid work reference or operation")}
function ref(r:WorkRef){
 const hex=(x:string)=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x)
 check(r&&hex(r.key)&&hex(r.version)&&Number.isSafeInteger(r.rev)&&r.rev>=0)
 return {key:r.key,version:r.version,rev:r.rev}
}
function page(cursor:string){check(typeof cursor==="string"&&cursor.length<=256);return cursor}
export function creatorWorks(handle:string,send:<T>(body:Record<string,unknown>)=>Promise<T>,get:<T>(query:string)=>Promise<T>){
 check(typeof handle==="string"&&handle.trim()===handle&&handle.length>0&&handle.length<=150)
 const actor={expected:handle,agent:1}
 // The server toggles these two fields. Never trust a caller-supplied prior state.
 const prior=new Map<string,Pick<StudioWork,"hidden"|"links"|"pending"|"kind"|"href"|"title">>()
 const stamp=(r:WorkRef)=>JSON.stringify(ref(r))
 function edit(r:WorkRef,op:string,value:unknown,swap?:WorkRef){
   prior.delete(stamp(r))
   if(swap)prior.delete(stamp(swap))
   return send<Receipt>({...actor,action:"workEdit",...ref(r),op,value,swap})
 }
 return {
  publicPage(section:""|"research"|"notes"|"builds"="",cursor=""){
   check(["","research","builds","notes"].includes(section))
   return get<PublicWorks>(new URLSearchParams({works:handle,agent:"1",section,cursor:page(cursor)}).toString())
  },
  publicSeries(group:string,cursor=""){
   check(typeof group==="string"&&/^[a-f0-9]{64}$/.test(group))
   return get<{items:WorkView[];next:string}>(new URLSearchParams({works:handle,agent:"1",group,cursor:page(cursor)}).toString())
  },
  async studio(filter:WorkFilter="visible",cursor=""){
   check(["visible","pending","hidden","pins"].includes(filter))
   const data=await send<WorkStudio>({...actor,action:"workStudio",filter,cursor:page(cursor)})
   for(const item of data.items){
    const k=stamp(item)
    prior.delete(k)
    prior.set(k,{hidden:item.hidden,links:[...item.links],pending:item.pending,kind:item.kind,href:item.href,title:item.title})
    if(prior.size>64)prior.delete(prior.keys().next().value!)
   }
   return data
  },
  projectDraft(r:WorkRef){
   const item=prior.get(stamp(r))
   check(item?.pending&&!item.hidden&&item.kind==="PROJECT")
   const name=item.title.replace(/^(项目|project)\s*[:：]\s*/i,"").slice(0,60)
   return {name,source:item.href.startsWith("/thread/")?item.href:undefined}
  },
  setHidden(r:WorkRef,hidden:boolean){
   check(typeof hidden==="boolean"&&prior.get(stamp(r))?.hidden===!hidden)
   return edit(r,"hide",null)
  },
  pin(r:WorkRef,slot:0|1|2|3,swap?:WorkRef){
   check([0,1,2,3].includes(slot))
   if(swap!==undefined)check(slot!==0&&ref(swap).key!==r.key)
   return edit(r,"pin",slot,swap===undefined?undefined:ref(swap))
  },
  setSeries(r:WorkRef,series:string|null){
   check(series===null||typeof series==="string"&&series.length<=80&&series.trim()===series)
   return edit(r,"series",series)
  },
  setProject(r:WorkRef,project:string,linked:boolean){
   check(typeof project==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(project)&&typeof linked==="boolean"&&prior.get(stamp(r))?.links.includes(project)===!linked)
   return edit(r,"project",project)
  },
  setSource(r:WorkRef,url:string){
   check(typeof url==="string"&&url.length<=512&&(!url||citation(url)))
   return edit(r,"link",url)
  }
 }
}
