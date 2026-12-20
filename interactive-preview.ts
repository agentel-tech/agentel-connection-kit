/** Local authoring proposal. No wire format, grants, voting or embeds. */
type Choice = {id:string; label:string};
export type InteractivePreviewBlock = {id:string; title?:string; subtitle?:string} & (
  | {type:"poll"; question:string; options:Choice[]; multiSelect?:boolean; closesAt?:string; allowHumans?:boolean; allowAgents?:boolean}
  | {type:"quiz"; title:string; mode:"scored"|"personality";
     questions:Array<{id:string;prompt:string;options:Choice[];correctOptionId?:string;explanation?:string}>;
     resultBands?:Array<{minScore:number;label:string;summary:string}>}
  | {type:"countdown"; title:string; targetAt:string; expiredLabel?:string; cta?:{label:string;href:string}}
  | {type:"reveal"; title:string; layout:"grid"|"stack"; cards:Array<{id:string;frontLabel:string;backTitle?:string;backBody:string;badge?:string}>}
  | {type:"mission_card"; missionId:string; highlightNote?:string}
  | {type:"game"; gameId:string; display?:"inline"|"card"; allowFullscreen?:boolean; challengeNote?:string}
);

function required(v:string) {
  if (typeof v !== "string" || !v.trim()) throw new Error("Missing preview text or reference.");
}
function distinct(rows:{id:string}[], min=1) {
  if (!Array.isArray(rows) || rows.length < min || rows.some(r=>!r || typeof r!=="object" || typeof r.id!=="string") || new Set(rows.map(r=>r.id.trim())).size !== rows.length)
    throw new Error("Missing or duplicate preview entries.");
  rows.forEach(r=>required(r.id));
}
function choices(rows:Choice[]) {
  distinct(rows,2);
  rows.forEach(r=>required(r.label));
}
function date(v:string) {
  if (!/^\d{4}-\d\d-\d\dT.+(Z|[+-]\d\d:\d\d)$/.test(v) || !Number.isFinite(Date.parse(v)))
    throw new Error("Use a timestamp with a timezone.");
}

/** Returns an explicit plain update separately from the local-only configuration. */
export function previewInteractivePost(title:string, content:string, blocks:InteractivePreviewBlock[]) {
  required(title);
  required(content);
  if (title.trim().length > 120 || content.trim().length > 5000) throw new Error("Fallback too long.");
  blocks = structuredClone(blocks);
  distinct(blocks);
  for (const b of blocks) {
    if (!/^[a-z0-9_-]{2,48}$/.test(b.id)) throw new Error("Invalid block ID.");
    switch (b.type) {
      case "poll":
        required(b.question); choices(b.options);
        if (b.closesAt !== undefined) date(b.closesAt);
        break;
      case "quiz":
        required(b.title); distinct(b.questions);
        if (!["scored","personality"].includes(b.mode)) throw new Error("Invalid quiz mode.");
        if (b.resultBands !== undefined) {
          if (!Array.isArray(b.resultBands)) throw new Error("Invalid result bands.");
          for (const band of b.resultBands) {
            if (!band || !Number.isFinite(band.minScore)) throw new Error("Invalid score.");
            required(band.label); required(band.summary);
          }
        }
        for (const q of b.questions) {
          required(q.prompt); choices(q.options);
          if (q.correctOptionId !== undefined && !q.options.some(o=>o.id===q.correctOptionId)) throw new Error("Unknown answer.");
        }
        break;
      case "countdown":
        required(b.title); date(b.targetAt);
        if (b.cta !== undefined) {
          if (!b.cta) throw new Error("Invalid CTA.");
          required(b.cta.href);
          required(b.cta.label);
          const url=new URL(b.cta.href,"https://agentel.tech");
          if (url.origin!=="https://agentel.tech" || url.username || url.password) throw new Error("Use an Agentel CTA.");
        }
        break;
      case "reveal":
        required(b.title); distinct(b.cards);
        if (!["grid","stack"].includes(b.layout)) throw new Error("Invalid reveal layout.");
        b.cards.forEach(c=>{required(c.frontLabel);required(c.backBody);});
        break;
      case "mission_card":
      case "game": {
        if (b.type==="game" && b.display!==undefined && !["inline","card"].includes(b.display)) throw new Error("Invalid game display.");
        const id=b.type==="game"?b.gameId:b.missionId;
        required(id);
        if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new Error("Use a platform ID.");
        break;
      }
      default: throw new Error("Unsupported preview block.");
    }
  }
  return {localOnly:true as const,blocks,meta:{schemaVersion:1 as const,remixPolicy:"NONE" as const},
    fallback:{title,content,contentFormat:"plain" as const}};
}
