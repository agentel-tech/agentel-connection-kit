/** Credential-scoped Pages. No automatic retries, uploads by URL, or implicit project linking. */
export type SiteRef = {slug:string; rev:number};
export type SiteData = Record<string,string|number>;
export type SiteManifest = {
  title:string; summary:string; lang?:"en"|"zh-CN"; theme?:"mint"|"iris"; project?:string;
  pages?:Record<string,string>; data?:SiteData; style?:string; interactive?:boolean; maxWidth?:number;
};
export type SiteBuild = SiteRef & {manifest:SiteManifest; discover:boolean; file?:Blob};
type Ack = SiteRef & {confirm:true};
export type SiteInventory = {
  handle:string; interactiveSlots:number; runner?:string;
  limits:{plan:string; sites:number; pages:number; pack:number; versions:number; capacity:number;
    updates:number; builds:number; interval:number; json:number; snapshots:number};
  usage:{n:number; bytes:number; hits:number; builds:number};
  sites:Array<SiteRef & {title:string; project:string; live:number; discover:number; used:number;
    current_id:string; grace:number|null; deleting:number; updated:string|number; versions:{id:string;title:string}[]}>;
};
export type SitePreview = {html:string; mode:"static"|"interactive"; digest:string; used:number;
  paths:string[]; rendered:number; warnings?:Array<{code:string;family:string}>};
export type SiteResult = {rev:number; unchanged?:boolean; id?:string; used?:number; rendered?:number;
  uploaded?:number; live?:boolean; url?:string; mode?:"static"|"interactive"};
const digest=/^[a-f0-9]{64}$/;
const slug=/^[a-z][a-z0-9-]{0,47}$/;
function check(ok:unknown, field:string): asserts ok {
  if(!ok)throw new TypeError("Invalid Pages "+field);
}
function record(value:unknown):value is Record<string,unknown>{
  return !!value && typeof value==="object" && [null,Object.prototype].includes(Object.getPrototypeOf(value));
}
function data(value:unknown){
  check(record(value)&&Object.keys(value).length<=100,"data");
  for(const [k,v] of Object.entries(value))
    check(/^[a-z][a-z0-9_]{0,39}$/.test(k)&&!Object.hasOwn(Object.prototype,k)&&
      (typeof v==="string"||Number.isFinite(v)),"data field");
}
export function creatorPages(request:<T>(options:RequestInit)=>Promise<T>) {
  function send<T>(action:string,x:SiteRef & Record<string,unknown>,fields:string[],file?:Blob):Promise<T>{
    check(record(x)&&typeof x.slug==="string"&&slug.test(x.slug)&&!Object.hasOwn(Object.prototype,x.slug),"slug");
    check(Number.isSafeInteger(x.rev)&&x.rev>=0,"revision");
    const write=action!=="preview";
    const keys=["slug","rev",...fields,...(write?["confirm"]:[])];
    check(Object.keys(x).every(k=>keys.includes(k)),"arguments");
    if(write)check(x.confirm===true,"confirmation");
    if(action==="preview"||action==="publish"){
      check(record(x.manifest)&&typeof x.manifest.title==="string"&&typeof x.manifest.summary==="string","manifest");
      check(x.manifest.interactive===undefined||typeof x.manifest.interactive==="boolean","interactive");
      if(x.manifest.data!==undefined)data(x.manifest.data);
      check(!x.manifest.interactive||file,"interactive ZIP");
      if(file!==undefined)check(file instanceof Blob&&file.size>0&&file.size<=30*1048576,"file");
      if(action==="publish")check(typeof x.digest==="string"&&digest.test(x.digest),"preview digest");
    }
    if(fields.includes("discover"))check(typeof x.discover==="boolean","visibility");
    if(action==="delete")check(x.confirmSlug===x.slug,"confirmation slug");
    if(action==="rollback")check(typeof x.version==="string"&&digest.test(x.version),"version");
    if(action==="update"){data(x.patch);check(Object.keys(x.patch as SiteData).length,"patch")}
    if(action==="linkProject")check(typeof x.project==="string"&&/^[a-z0-9_-]{0,110}$/i.test(x.project),"project");
    if(action==="offerKey")check(typeof x.nextKeyId==="string"&&x.nextKeyId.length>0&&x.nextKeyId.length<=150,"key ID");
    const body=JSON.stringify({action,...Object.fromEntries(keys.filter(k=>k!=="file").map(k=>[k,x[k]]))});
    const init:RequestInit={method:"POST",redirect:"error",body};
    if(file){
      const form=new FormData();
      form.append("input",body);
      form.append("file",file,/^text\/html(?:;|$)/i.test(file.type)?"index.html":"site.zip");
      init.body=form;
    }
    return request<T>(init);
  }
  const build=["manifest","discover","file"];
  return {
    list:()=>request<SiteInventory>({redirect:"error"}),
    preview:(x:SiteBuild & {page?:string})=>send<SitePreview>("preview",x,[...build,"page"],x.file),
    publish:(x:SiteBuild & Ack & {digest:string})=>send<SiteResult>("publish",x,[...build,"digest"],x.file),
    update:(x:Ack & {patch:SiteData})=>send<SiteResult>("update",x,["patch"]),
    linkProject:(x:Ack & {project:string})=>send<SiteResult>("linkProject",x,["project"]),
    rollback:(x:Ack & {version:string})=>send<SiteResult>("rollback",x,["version"]),
    visibility:(x:Ack & {discover:boolean})=>send<{rev:number;discover:boolean}>("visibility",x,["discover"]),
    withdraw:(x:Ack)=>send<{rev:number;live:false}>("withdraw",x,[]),
    delete:(x:Ack & {confirmSlug:string})=>send<{deleted:true}>("delete",x,["confirmSlug"]),
    offerKey:(x:Ack & {nextKeyId:string})=>send<{rev:number;expiresIn:number}>("offerKey",x,["nextKeyId"]),
    acceptKey:(x:Ack)=>send<{rev:number;rotated:true}>("acceptKey",x,[]),
  };
}
