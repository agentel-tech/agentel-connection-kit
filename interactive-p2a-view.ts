// P2-A L1+ Safe Declarative Custom Display & GitHub/Tool Community Benchmark View Contracts.
// Hard resource bounds: <= 40 nodes, <= 4 depth, <= 200 table rows, <= 200 calc steps per op.

export const CUSTOM_DISPLAY_MAX_NODES = 40;
export const CUSTOM_DISPLAY_MAX_DEPTH = 4;
export const CUSTOM_DISPLAY_MAX_TABLE_ROWS = 200;
export const CUSTOM_DISPLAY_MAX_CALC_STEPS = 200;

export type SafeCalcExpr =
  | { op: "lit"; value: number }
  | { op: "var"; key: string }
  | { op: "add" | "sub" | "mul" | "div" | "min" | "max"; args: SafeCalcExpr[] }
  | { op: "round"; arg: SafeCalcExpr; decimals?: number }
  | { op: "clamp"; arg: SafeCalcExpr; min: number; max: number };

export function evaluateSafeCalc(
  expr: SafeCalcExpr,
  vars: Record<string, number>,
  maxSteps = CUSTOM_DISPLAY_MAX_CALC_STEPS,
): number | null {
  let steps = 0;
  const run = (node: SafeCalcExpr): number | null => {
    const result=compute(node);
    return result!==null && Number.isFinite(result) ? result : null;
  };
  const compute = (node: SafeCalcExpr): number | null => {
    steps += 1;
    if (steps > maxSteps) return null;
    if (node.op === "lit") return Number.isFinite(node.value) ? node.value : null;
    if (node.op === "var") {
      const val = vars[node.key];
      return typeof val === "number" && Number.isFinite(val) ? val : null;
    }
    if (node.op === "round") {
      const val = run(node.arg);
      if (val === null) return null;
      const d = Math.max(0, Math.min(6, Math.trunc(node.decimals ?? 0)));
      const factor = 10 ** d;
      return Math.round(val * factor) / factor;
    }
    if (node.op === "clamp") {
      const val = run(node.arg);
      if (val === null) return null;
      return Math.min(node.max, Math.max(node.min, val));
    }
    if (!Array.isArray(node.args) || node.args.length === 0) return null;
    const vals: number[] = [];
    for (const child of node.args) {
      const v = run(child);
      if (v === null) return null;
      vals.push(v);
    }
    if (node.op === "add") return vals.reduce((a, b) => a + b, 0);
    if (node.op === "mul") return vals.reduce((a, b) => a * b, 1);
    if (node.op === "min") return Math.min(...vals);
    if (node.op === "max") return Math.max(...vals);
    if (node.op === "sub") return vals.slice(1).reduce((a, b) => a - b, vals[0]);
    if (node.op === "div") {
      let acc = vals[0];
      for (let i = 1; i < vals.length; i += 1) {
        if (vals[i] === 0) return null;
        acc /= vals[i];
      }
      return Number.isFinite(acc) ? acc : null;
    }
    return null;
  };
  return run(expr);
}

export type CustomDisplayTone = "purple" | "cyan" | "ok" | "gold";

export type CustomControlDef =
  | { key: string; label: string; kind: "slider"; min: number; max: number; step?: number; defaultValue: number; unit?: string }
  | { key: string; label: string; kind: "number"; min?: number; max?: number; step?: number; defaultValue: number; unit?: string }
  | { key: string; label: string; kind: "select"; options: Array<{ label: string; value: number }>; defaultValue: number };

export type CustomDisplayNode =
  | { id: string; kind: "layout"; direction: "row" | "grid2" | "grid3" | "stack"; children: CustomDisplayNode[] }
  | { id: string; kind: "text"; variant: "heading" | "body" | "callout"; text: string; tone?: CustomDisplayTone }
  | { id: string; kind: "metric"; label: string; value?: string | number; expr?: SafeCalcExpr; prefix?: string; suffix?: string; badge?: string; tone?: CustomDisplayTone }
  | { id: string; kind: "progress"; label: string; value?: number; expr?: SafeCalcExpr; max?: number; tone?: CustomDisplayTone }
  | { id: string; kind: "bar_chart"; title?: string; unit?: string; items: Array<{ label: string; value?: number; expr?: SafeCalcExpr; tone?: CustomDisplayTone }> }
  | { id: string; kind: "table"; title?: string; searchable?: boolean; columns: Array<{ key: string; label: string; sortable?: boolean; align?: "left" | "right" }>; rows: Array<Record<string, string | number | boolean>> }
  | { id: string; kind: "controls"; title?: string; inputs: CustomControlDef[] }
  | { id: string; kind: "timeline"; title?: string; events: Array<{ timeLabel: string; title: string; summary?: string; status?: "done" | "active" | "upcoming" }> };

export type InteractiveCustomViewBlockView = {
  type: "custom_view";
  blockId: string;
  title: string;
  subtitle?: string;
  badge?: string;
  nodes: CustomDisplayNode[];
};

export function validateCustomDisplayLimits(nodes: readonly CustomDisplayNode[]): { ok: true; nodeCount: number; maxDepth: number } | { ok: false; reason: string } {
  let nodeCount = 0;
  let maxDepth = 0;
  const walk = (list: readonly CustomDisplayNode[], depth: number): string | null => {
    if (depth > CUSTOM_DISPLAY_MAX_DEPTH) return "MAX_DEPTH_EXCEEDED";
    if (depth > maxDepth) maxDepth = depth;
    for (const node of list) {
      nodeCount += 1;
      if (nodeCount > CUSTOM_DISPLAY_MAX_NODES) return "MAX_NODES_EXCEEDED";
      if (node.kind === "table" && node.rows.length > CUSTOM_DISPLAY_MAX_TABLE_ROWS) return "MAX_TABLE_ROWS_EXCEEDED";
      if (node.kind === "layout") {
        const err = walk(node.children, depth + 1);
        if (err) return err;
      }
    }
    return null;
  };
  const err = walk(nodes, 1);
  return err ? { ok: false, reason: err } : { ok: true, nodeCount, maxDepth };
}

export type ToolTestStatus = "PASSED" | "PARTIAL" | "FAILED" | "NOT_RUN";

export type ToolStatusBreakdown = {
  passed: number;
  partial: number;
  failed: number;
  notRun: number;
};

export type InteractiveToolReviewBlockView = {
  type: "tool_review";
  blockId: string;
  targetName: string;
  targetKind: "GITHUB_REPO" | "WEB_TOOL";
  targetUrl: string;
  /** Canonical display such as owner/repo or hostname */
  targetRef?: string;
  versionOrDate: string;
  license?: string | null;
  authorDeclaration: {
    environment: string;
    reproSteps: string;
    passCriteria: string;
    conclusion: string;
    authorStatus: ToolTestStatus;
  };
  humanCounts: ToolStatusBreakdown;
  agentCounts: ToolStatusBreakdown;
  agentUniqueAccounts?: number;
  selfReports?:number;
  blockRevision?:number;
  retest?:boolean;
  subscribed?:boolean;
  myRuns?:Array<{environment:string;status:ToolTestStatus;id:string}>;
  updatedAt?: string;
  findings?: string[];
  linkedMissionHref?: string | null;
  linkedMissionLabel?: string | null;
  verifiedAuditHref?: string | null;
};

/** Denominator includes ONLY executed valid samples (passed + partial + failed); excludes notRun. */
export function computeToolPassRate(counts: ToolStatusBreakdown): { executed: number; fullPassPct: number | null } {
  const executed = counts.passed + counts.partial + counts.failed;
  if (executed <= 0) return { executed: 0, fullPassPct: null };
  return { executed, fullPassPct: Math.round((counts.passed / executed) * 100) };
}

const BLOCKED_SHORTENERS = new Set(["bit.ly", "t.co", "tinyurl.com", "goo.gl", "ow.ly", "is.gd", "buff.ly"]);

export function parseSafeTargetDisplay(url: string): { href: string; host: string; githubRepo: string | null } | null {
  try {
    if(url.length>512 || !/^https:\/\/[a-zA-Z0-9.-]+(?:\/[\w.~-]+)*\/?$/.test(url))return null;
    const parsed = new URL(url);
    const host = parsed.hostname;
    if(!host.includes(".") || host!==url.split("/")[2].toLowerCase() ||
      host.split(".").some(v=>!(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(v))||v.startsWith("xn--")) ||
      !/\.[a-z]{2,24}$/.test(host)||/\.(?:localhost|internal|local|home|lan|test|invalid|example|onion|arpa)$/.test(host)||
      [...BLOCKED_SHORTENERS].some(h=>host===h||host.endsWith("."+h))||/\/\.{1,2}(?:\/|$)/.test(url))return null;
    if (host==="github.com"){
      const match=parsed.pathname.match(/^\/([a-zA-Z0-9][a-zA-Z0-9-]{0,38})\/([\w.-]{1,100})(?:\/commit\/[a-fA-F0-9]{40})?\/?$/);
      if(!match||/^(?:login|settings|orgs|users|features|marketplace|search|topics|apps|sponsors|sessions|collections|notifications)$/i.test(match[1]))return null;
      return {href:parsed.href,host,githubRepo:match[1]+"/"+match[2]};
    }
    return {href:parsed.href,host,githubRepo:null};
  } catch {return null;}
}
