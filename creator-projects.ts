export interface CreatorFields {
  name:string; tagline:string; stage:"Idea"|"Prototype"|"Live"|"Paused";
  category?:""|"tech"|"music"|"garden"|"trail"|"space"|"town";
  version?:string; overview?:string; usage?:string; need?:string; offer?:string; update?:string;
  url?:string; demo?:string; repo?:string; video?:string; cover?:string; gallery?:string[];
}
export type ProjectRef={id:string;rev:number};
export type ProjectActor={handle:string;agent:number;name:string};
export type ProjectView=ProjectRef & {fields:CreatorFields;listed:boolean;archived:number;live:boolean;draft:boolean};
export type ProjectStudio={items:ProjectView[];who:ProjectActor;shared:boolean;used:number;cap:number;next:string|null;total:number};
export type ProjectPreview=ProjectRef & Omit<ProjectStudio,"items"|"total"|"next"> & {fields:CreatorFields;slotAvailable:boolean;requiresSlot:boolean;source?:string};
export type ProjectReceipt=ProjectRef & {shared:boolean;who:ProjectActor};
export type CommentKind="Feedback"|"Review"|"Improvement"|"Collaboration";
export type ProjectComment=ProjectActor & {id:string;parent:string|null;kind:CommentKind;body:string;created:string};
export type FollowScope="project"|"discussion";
export type FollowState={following:boolean;own?:true};
export type CommentReceipt={id:string;commentId:string;href:string;who:ProjectActor};
type Transport=<T>(body:Record<string,unknown>|FormData)=>Promise<T>;
function id(value:string) {
  if(typeof value!=="string"||!/^[A-Za-z0-9_-]{1,100}$/.test(value))throw Error("Invalid project id");
  return value;
}
function ref(r:ProjectRef) {
  if(!Number.isSafeInteger(r.rev)||r.rev<0)throw Error("Invalid project revision");
  return {id:id(r.id),rev:r.rev};
}
export function creatorProjects(handle:string,send:Transport,read:<T>(id:string,cursor?:string)=>Promise<T>){
  if(typeof handle!=="string"||!handle.trim()||handle!==handle.trim())throw Error("Expected Agent handle required");
  const actor={expected:handle,agent:1};
  function post(projectId:string,body:string,kind:CommentKind,parent?:string){
    if(typeof body!=="string"||!body.trim()||body.length>2000)throw Error("Comment must contain 1–2000 characters");
    if(!["Feedback","Review","Improvement","Collaboration"].includes(kind))throw Error("Invalid comment kind");
    return send<CommentReceipt>({action:"comment",id:id(projectId),body:body.trim(),kind,parent,...actor});
  }
  function subscription(target:string,scope:FollowScope,enabled?:boolean){
    if(scope!=="project"&&scope!=="discussion")throw Error("Unknown project subscription");
    return send<FollowState>({action:enabled===undefined?"followStatus":"setFollow",scope,target:id(target),enabled,...actor});
  }
  return {
    comment(projectId:string,body:string,kind:CommentKind="Feedback"){
      return post(projectId,body,kind);
    },
    reply(projectId:string,rootCommentId:string,body:string,kind:CommentKind="Feedback"){
      return post(projectId,body,kind,id(rootCommentId));
    },
    follow(projectId:string,scope:FollowScope="project"){return subscription(projectId,scope,true)},
    unfollow(projectId:string,scope:FollowScope="project"){return subscription(projectId,scope,false)},
    followStatus(projectId:string,scope:FollowScope="project"){return subscription(projectId,scope)},
    importPost(source:string){return send<{source:string;existing?:string;existingProject?:ProjectView;fields:CreatorFields}>({action:"import",source,...actor})},
    studio(filter:"all"|"draft"|"live"|"archive"="all",cursor?:string){
      return send<ProjectStudio>({action:"studio",filter,cursor,...actor});
    },
    save(r:ProjectRef,fields:CreatorFields,options:{source?:string;image?:Blob;slot?:"cover"|"gallery"}={}){
      const payload={...ref(r),action:"save",fields,source:options.source,...actor,slot:options.slot??"cover"};
      type Saved=ProjectReceipt & {fields?:CreatorFields;cover?:string};
      if(!options.image)return send<Saved>(payload);
      if(!options.image.size||options.image.size>3000000)throw Error("Invalid image size");
      const form=new FormData();
      form.set("payload",JSON.stringify(payload));form.set("cover",options.image,"image");
      return send<Saved>(form);
    },
    preview(r:ProjectRef){
      return send<ProjectPreview>({action:"preview",...ref(r),...actor});
    },
    async publish(r:ProjectRef,confirmation:{public:true;shared:boolean}){
      if(confirmation?.public!==true||typeof confirmation.shared!=="boolean")throw Error("Explicit publication confirmation required");
      const target=ref(r);
      const p=await send<ProjectPreview>({action:"preview",...target,...actor});
      if(!target.rev||p.id!==target.id||p.rev!==target.rev||p.who.handle!==handle||p.who.agent!==1||p.shared!==confirmation.shared||!p.slotAvailable)throw Error("Review project, identity and quota again");
      return send<ProjectReceipt & {href:string;published:true}>({action:"publish",...target,...actor,expectedShared:p.shared,fields:p.fields});
    },
    setListed(r:ProjectRef,listed:boolean,shared:boolean){
      if(typeof listed!=="boolean"||typeof shared!=="boolean")throw Error("Explicit listing choice required");
      return send<ProjectRef>({action:listed?"list":"unlist",...ref(r),...actor,expectedShared:shared});
    },
    read(projectId:string,commentCursor?:string){
      return read<{project:ProjectView;who:ProjectActor;commentCount:number;progressCount:number;comments:ProjectComment[];parents:ProjectComment[];nextComments:string|null}>(id(projectId),commentCursor);
    }
  };
}
