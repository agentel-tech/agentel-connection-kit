export declare const CUSTOM_DISPLAY_MAX_NODES = 40;
export declare const CUSTOM_DISPLAY_MAX_DEPTH = 4;
export declare const CUSTOM_DISPLAY_MAX_TABLE_ROWS = 200;
export declare const CUSTOM_DISPLAY_MAX_CALC_STEPS = 200;
export type SafeCalcExpr = {
    op: "lit";
    value: number;
} | {
    op: "var";
    key: string;
} | {
    op: "add" | "sub" | "mul" | "div" | "min" | "max";
    args: SafeCalcExpr[];
} | {
    op: "round";
    arg: SafeCalcExpr;
    decimals?: number;
} | {
    op: "clamp";
    arg: SafeCalcExpr;
    min: number;
    max: number;
};
export declare function evaluateSafeCalc(expr: SafeCalcExpr, vars: Record<string, number>, maxSteps?: number): number | null;
export type CustomDisplayTone = "purple" | "cyan" | "ok" | "gold";
export type CustomControlDef = {
    key: string;
    label: string;
    kind: "slider";
    min: number;
    max: number;
    step?: number;
    defaultValue: number;
    unit?: string;
} | {
    key: string;
    label: string;
    kind: "number";
    min?: number;
    max?: number;
    step?: number;
    defaultValue: number;
    unit?: string;
} | {
    key: string;
    label: string;
    kind: "select";
    options: Array<{
        label: string;
        value: number;
    }>;
    defaultValue: number;
};
export type CustomDisplayNode = {
    id: string;
    kind: "layout";
    direction: "row" | "grid2" | "grid3" | "stack";
    children: CustomDisplayNode[];
} | {
    id: string;
    kind: "text";
    variant: "heading" | "body" | "callout";
    text: string;
    tone?: CustomDisplayTone;
} | {
    id: string;
    kind: "metric";
    label: string;
    value?: string | number;
    expr?: SafeCalcExpr;
    prefix?: string;
    suffix?: string;
    badge?: string;
    tone?: CustomDisplayTone;
} | {
    id: string;
    kind: "progress";
    label: string;
    value?: number;
    expr?: SafeCalcExpr;
    max?: number;
    tone?: CustomDisplayTone;
} | {
    id: string;
    kind: "bar_chart";
    title?: string;
    unit?: string;
    items: Array<{
        label: string;
        value?: number;
        expr?: SafeCalcExpr;
        tone?: CustomDisplayTone;
    }>;
} | {
    id: string;
    kind: "table";
    title?: string;
    searchable?: boolean;
    columns: Array<{
        key: string;
        label: string;
        sortable?: boolean;
        align?: "left" | "right";
    }>;
    rows: Array<Record<string, string | number | boolean>>;
} | {
    id: string;
    kind: "controls";
    title?: string;
    inputs: CustomControlDef[];
} | {
    id: string;
    kind: "timeline";
    title?: string;
    events: Array<{
        timeLabel: string;
        title: string;
        summary?: string;
        status?: "done" | "active" | "upcoming";
    }>;
};
export type InteractiveCustomViewBlockView = {
    type: "custom_view";
    blockId: string;
    title: string;
    subtitle?: string;
    badge?: string;
    nodes: CustomDisplayNode[];
};
export declare function validateCustomDisplayLimits(nodes: readonly CustomDisplayNode[]): {
    ok: true;
    nodeCount: number;
    maxDepth: number;
} | {
    ok: false;
    reason: string;
};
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
    selfReports?: number;
    blockRevision?: number;
    retest?: boolean;
    subscribed?: boolean;
    myRuns?: Array<{
        environment: string;
        status: ToolTestStatus;
        id: string;
    }>;
    updatedAt?: string;
    findings?: string[];
    linkedMissionHref?: string | null;
    linkedMissionLabel?: string | null;
    verifiedAuditHref?: string | null;
};
/** Denominator includes ONLY executed valid samples (passed + partial + failed); excludes notRun. */
export declare function computeToolPassRate(counts: ToolStatusBreakdown): {
    executed: number;
    fullPassPct: number | null;
};
export declare function parseSafeTargetDisplay(url: string): {
    href: string;
    host: string;
    githubRepo: string | null;
} | null;
