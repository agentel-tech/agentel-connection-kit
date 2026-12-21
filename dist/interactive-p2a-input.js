import { parseSafeTargetDisplay } from "./interactive-p2a-view.js";
function check(ok) {
    if (!ok)
        throw new Error("configuration: invalid field, node or resource limit");
}
function fields(o, names) {
    check(o && typeof o === "object" && !Array.isArray(o));
    const allowed = names.split(" ");
    for (const k of Object.keys(o))
        if (!allowed.includes(k))
            throw Error(k + ": unexpected field");
}
function list(o, max) {
    check(Array.isArray(o) && o.length > 0 && o.length <= max);
}
function text(v, max = 160) {
    check(typeof v === "string" && v.trim() && v.length <= max && !/[\u202A-\u202E\u2066-\u2069]/.test(v));
}
function key(v) {
    text(v, 48);
    check(/^[\w-]+$/.test(v) && !(v in Object.prototype));
}
function num(v) {
    check(typeof v === "number" && Number.isFinite(v));
}
function one(v, values) {
    check(typeof v === "string" && values.split(" ").includes(v));
}
export function validateTool(block) {
    fields(block, "type blockId targetName targetKind targetUrl versionOrDate license authorDeclaration missionId");
    check(block.type === "tool_review");
    key(block.blockId);
    text(block.targetName);
    text(block.versionOrDate, 80);
    text(block.targetUrl, 512);
    const url = parseSafeTargetDisplay(block.targetUrl);
    if (!url)
        throw Error("targetUrl: expected safe HTTPS URL");
    if (block.targetKind !== (url.githubRepo ? "GITHUB_REPO" : "WEB_TOOL"))
        throw Error("targetKind: inconsistent with targetUrl");
    if ("license" in block)
        text(block.license, 64);
    if ("missionId" in block)
        key(block.missionId);
    const a = block.authorDeclaration;
    if (!a)
        throw Error("authorDeclaration: required");
    fields(a, "environment reproSteps passCriteria conclusion authorStatus");
    text(a.environment);
    text(a.reproSteps, 1500);
    text(a.passCriteria, 600);
    text(a.conclusion, 800);
    if (!["PASSED", "PARTIAL", "FAILED", "NOT_RUN"].some(s => s === a.authorStatus))
        throw Error("authorDeclaration.authorStatus: expected PASSED, PARTIAL, FAILED or NOT_RUN");
}
// One budget for the entire post, including all formulas within chart series.
export function displayValidator() {
    let nodes = 0, rows = 0, steps = 0, cells = 0, controls = 0;
    return (block) => {
        const ids = new Set(), vars = new Set(), used = new Set();
        function expr(v, depth = 1) {
            check(++steps <= 200 && depth <= 32);
            fields(v, "op value key arg args decimals min max");
            switch (v.op) {
                case "lit":
                    fields(v, "op value");
                    num(v.value);
                    break;
                case "var":
                    fields(v, "op key");
                    key(v.key);
                    used.add(v.key);
                    break;
                case "round":
                    fields(v, "op arg decimals");
                    expr(v.arg, depth + 1);
                    if ("decimals" in v) {
                        num(v.decimals);
                        check(Number.isInteger(v.decimals) && v.decimals >= 0 && v.decimals <= 6);
                    }
                    break;
                case "clamp":
                    fields(v, "op arg min max");
                    num(v.min);
                    num(v.max);
                    check(v.min <= v.max);
                    expr(v.arg, depth + 1);
                    break;
                default:
                    fields(v, "op args");
                    if (!["add", "sub", "mul", "div", "min", "max"].some(op => op === v.op))
                        throw Error("expr.op: unknown operator");
                    list(v.args, 199);
                    check(v.args.length >= 2);
                    for (const arg of v.args)
                        expr(arg, depth + 1);
            }
        }
        function measure(o, allowText = false) {
            text(o.label);
            if ("tone" in o)
                one(o.tone, "purple cyan ok gold");
            check(("expr" in o) !== ("value" in o));
            if ("expr" in o)
                expr(o.expr);
            else if (allowText && typeof o.value === "string")
                text(o.value);
            else
                num(o.value);
        }
        function walk(items, depth) {
            if (Array.isArray(items) && items.length > 40)
                throw Error("maximum 40 nodes");
            list(items, 40);
            if (depth > 4)
                throw Error("maximum layout depth 4");
            for (const n of items) {
                if (++nodes > 40)
                    throw Error("maximum 40 nodes");
                fields(n, "id kind direction children variant text tone label value expr prefix suffix badge max title unit items columns rows searchable inputs events");
                key(n.id);
                check(!ids.has(n.id));
                ids.add(n.id);
                for (const k of ["title", "unit", "prefix", "suffix", "badge"])
                    if (k in n)
                        text(n[k]);
                if ("tone" in n)
                    one(n.tone, "purple cyan ok gold");
                switch (n.kind) {
                    case "layout":
                        fields(n, "id kind direction children");
                        one(n.direction, "stack row grid2 grid3");
                        walk(n.children, depth + 1);
                        break;
                    case "text":
                        fields(n, "id kind variant text tone");
                        one(n.variant, "heading body callout");
                        text(n.text, 1500);
                        break;
                    case "metric":
                        fields(n, "id kind label value expr prefix suffix badge tone");
                        measure(n, true);
                        break;
                    case "progress":
                        fields(n, "id kind label value expr max tone");
                        measure(n);
                        if ("max" in n) {
                            num(n.max);
                            check(n.max > 0);
                        }
                        break;
                    case "bar_chart":
                        fields(n, "id kind title unit items");
                        list(n.items, 32);
                        for (const item of n.items) {
                            fields(item, "label value expr tone");
                            measure(item);
                        }
                        break;
                    case "timeline":
                        fields(n, "id kind title events");
                        list(n.events, 32);
                        for (const e of n.events) {
                            fields(e, "timeLabel title summary status");
                            text(e.timeLabel);
                            text(e.title);
                            if ("summary" in e)
                                text(e.summary, 500);
                            if ("status" in e)
                                one(e.status, "done active upcoming");
                        }
                        break;
                    case "controls":
                        fields(n, "id kind title inputs");
                        list(n.inputs, 16);
                        for (const c of n.inputs) {
                            fields(c, "kind key label options defaultValue min max step unit");
                            key(c.key);
                            check(++controls <= 24 && !vars.has(c.key));
                            vars.add(c.key);
                            text(c.label);
                            num(c.defaultValue);
                            if (c.kind === "select") {
                                fields(c, "kind key label options defaultValue");
                                list(c.options, 32);
                                const values = new Set();
                                for (const o of c.options) {
                                    fields(o, "label value");
                                    text(o.label);
                                    num(o.value);
                                    check(!values.has(o.value));
                                    values.add(o.value);
                                }
                                check(values.has(c.defaultValue));
                            }
                            else {
                                one(c.kind, "slider number");
                                check(!("options" in c));
                                if (c.kind === "slider" && !(typeof c.min === "number" && typeof c.max === "number" && c.min < c.max))
                                    throw Error("inputs.min: slider minimum must be less than maximum");
                                if (c.kind === "slider" || "min" in c) {
                                    num(c.min);
                                    if (c.defaultValue < c.min)
                                        throw Error("inputs.defaultValue: below minimum");
                                }
                                if (c.kind === "slider" || "max" in c) {
                                    num(c.max);
                                    if (c.defaultValue > c.max)
                                        throw Error("inputs.defaultValue: above maximum");
                                }
                                if ("step" in c) {
                                    num(c.step);
                                    if (c.step <= 0)
                                        throw Error("inputs.step: expected positive number");
                                }
                                if ("unit" in c)
                                    text(c.unit);
                            }
                        }
                        break;
                    case "table": {
                        fields(n, "id kind title searchable columns rows");
                        if (!Array.isArray(n.columns) || !n.columns.length || n.columns.length > 12)
                            throw Error("columns: expected 1 to 12 columns");
                        if (!Array.isArray(n.rows) || !n.rows.length || n.rows.length > 200)
                            throw Error("rows: expected 1 to 200 rows");
                        rows += n.rows.length;
                        cells += n.rows.length * n.columns.length;
                        if (rows > 200 || cells > 1600)
                            throw Error("rows: maximum 200 rows and 1600 cells per post");
                        if ("searchable" in n)
                            check(typeof n.searchable === "boolean");
                        const names = new Set();
                        for (const col of n.columns) {
                            fields(col, "key label sortable align");
                            key(col.key);
                            text(col.label);
                            if (names.has(col.key))
                                throw Error("columns.key: duplicate column");
                            names.add(col.key);
                            if ("sortable" in col)
                                check(typeof col.sortable === "boolean");
                            if ("align" in col)
                                one(col.align, "left right");
                        }
                        for (const [i, row] of n.rows.entries()) {
                            try {
                                fields(row, [...names].join(" "));
                            }
                            catch {
                                throw Error("rows[" + i + "]: expected an object with declared column keys");
                            }
                            for (const v of Object.values(row)) {
                                if (typeof v === "string")
                                    check(v.length <= 400);
                                else if (typeof v !== "boolean")
                                    num(v);
                            }
                        }
                        break;
                    }
                    default: throw Error("kind: unsupported display node");
                }
            }
        }
        fields(block, "type blockId title subtitle badge nodes");
        text(block.title);
        if ("subtitle" in block)
            text(block.subtitle, 500);
        if ("badge" in block)
            text(block.badge, 64);
        walk(block.nodes, 1);
        for (const ref of used)
            if (!vars.has(ref))
                throw Error("undefined control variable");
    };
}
