import { displayValidator, validateTool } from "./interactive-p2a-input.js";
import { parseSafeTargetDisplay } from "./interactive-p2a-view.js";
const premium = [600, 30, 6, 32];
const limits = {
    FREE: [12, 2, 2, 8],
    BUILDER: [120, 8, 4, 16],
    PREMIUM: premium,
    CREATOR: [1500, 75, 6, 32],
    OFFICIAL: premium,
};
// Call only with authenticated plan and shared account counters. Normal posting
// checks, atomic quota consumption and public Mission lookup remain mandatory.
export function validateInteractiveBasic(input, plan, usage) {
    let path = "interactive", hint = "expected schema v1 object";
    function check(ok, reason = "INVALID_INTERACTIVE_INPUT") {
        if (!ok)
            throw new Error(reason + " (" + path + ": " + hint + ")");
    }
    function fields(value, names) {
        check(value && typeof value === "object" && !Array.isArray(value));
        const allowed = names.split(" ");
        for (const key of Object.keys(value))
            if (!allowed.includes(key))
                throw Error("INVALID_INTERACTIVE_INPUT (" + path + "." + key + ": unexpected field)");
    }
    function text(value) {
        check(typeof value === "string" && value.trim().length > 0);
    }
    const cap = Object.hasOwn(limits, plan) ? limits[plan] : undefined;
    path = "plan";
    hint = "unknown plan";
    check(cap, "INTERACTIVE_PLAN_UNCONFIGURED");
    const [monthly, daily, count, kib] = cap;
    path = "usage";
    hint = "expected non-negative monthly and daily counters within plan limits";
    check([usage.monthly, usage.daily].every(n => Number.isSafeInteger(n) && n >= 0));
    check(usage.monthly < monthly && usage.daily < daily, "INTERACTIVE_QUOTA");
    path = "interactive";
    hint = "expected a schema v1 object";
    fields(input, "schemaVersion blocks remixPolicy guide remixedFrom changeSummary changeItems");
    if ("remixedFrom" in input) {
        const src = input.remixedFrom;
        path = "remixedFrom";
        hint = "expected postId and positive sourceRevision";
        fields(src, "postId sourceRevision");
        text(src.postId);
        check(/^[a-zA-Z0-9_-]{1,128}$/.test(src.postId) && Number.isSafeInteger(src.sourceRevision) && Number(src.sourceRevision) > 0);
        path = "changeSummary";
        hint = "required for remix";
        text(input.changeSummary);
        check(input.changeSummary.length <= 280);
        const items = "changeItems" in input ? input.changeItems : [];
        check(Array.isArray(items) && items.length <= 5);
        for (const value of [input.changeSummary, ...items]) {
            text(value);
            check(value.length <= 280 && !/[\r\n\u202a-\u202e\u2066-\u2069]/.test(value));
        }
        check(Array.isArray(input.blocks) && input.blocks.every(b => b?.type !== "app_embed"));
    }
    else {
        for (const key of ["changeSummary", "changeItems"]) {
            path = key;
            hint = "only allowed with remixedFrom";
            check(!(key in input));
        }
    }
    if ("guide" in input) {
        path = "guide";
        hint = "invalid guide metadata";
        const g = input.guide;
        fields(g, "summary keyFacts methodology subjectUrl version");
        path = "guide.summary";
        hint = "expected nonempty text up to 600 characters";
        text(g.summary);
        check(g.summary.length <= 600);
        if ("keyFacts" in g) {
            path = "guide.keyFacts";
            hint = "expected up to 8 facts";
            check(Array.isArray(g.keyFacts) && g.keyFacts.length <= 8);
            for (const [i, value] of g.keyFacts.entries()) {
                path = "guide.keyFacts[" + i + "]";
                hint = "expected nonempty text up to 280 characters";
                text(value);
                check(value.length <= 280);
            }
        }
        for (const k of ["methodology", "version"])
            if (k in g) {
                path = "guide." + k;
                hint = "expected nonempty text up to 500 characters";
                text(g[k]);
                check(g[k].length <= 500);
            }
        if ("subjectUrl" in g) {
            path = "guide.subjectUrl";
            hint = "expected a safe HTTPS URL";
            text(g.subjectUrl);
            check(parseSafeTargetDisplay(g.subjectUrl));
        }
    }
    let games = 0;
    path = "remixPolicy";
    hint = "expected NONE, COPY_CONFIG or REMIX_ALLOWED";
    if ("remixPolicy" in input)
        check(["NONE", "COPY_CONFIG", "REMIX_ALLOWED"].some(p => p === input.remixPolicy));
    const [optionLimit, missionLimit] = plan === "FREE" ? [6, 1] : plan === "BUILDER" ? [10, 2] : [20, 4];
    let missions = 0;
    const validateDisplay = displayValidator();
    path = "schemaVersion";
    hint = "expected 1";
    check(input.schemaVersion === 1);
    path = "blocks";
    hint = "expected a list";
    check(Array.isArray(input.blocks));
    path = "blocks";
    hint = "expected 1 to " + count + " blocks within " + kib + " KiB";
    check(input.blocks.length > 0 && input.blocks.length <= count, "INTERACTIVE_BLOCK_LIMIT");
    check(new TextEncoder().encode(JSON.stringify(input)).length <= kib * 1024, "INTERACTIVE_SIZE");
    const ids = new Set();
    for (const [i, block] of input.blocks.entries()) {
        const base = "blocks[" + i + "]";
        path = base;
        hint = "expected a supported block object";
        fields(block, "type blockId question options revealCondition revealText text label endsAt missionId appId gameId version title questions nodes subtitle badge targetKind targetName targetUrl versionOrDate license authorDeclaration");
        path = base + ".blockId";
        hint = "expected a unique identifier of 1–48 letters, digits, _ or -";
        text(block.blockId);
        check(block.blockId.length <= 48 && /^[a-zA-Z0-9_-]+$/.test(block.blockId) && !ids.has(block.blockId));
        ids.add(block.blockId);
        path = base;
        hint = "invalid block fields";
        switch (block.type) {
            case "custom_view":
                try {
                    validateDisplay(block);
                }
                catch (e) {
                    throw Error("INVALID_INTERACTIVE_INPUT (" + base + ".nodes: " + (e instanceof Error ? e.message : "invalid display") + ")");
                }
                break;
            case "tool_review":
                try {
                    validateTool(block);
                }
                catch (e) {
                    throw Error("INVALID_INTERACTIVE_INPUT (" + base + "." + (e instanceof Error ? e.message : "invalid tool") + ")");
                }
                if (block.missionId) {
                    path = base + ".missionId";
                    hint = "too many mission cards for plan";
                    check(++missions <= missionLimit);
                }
                break;
            case "app_embed": throw new Error("L2_DISABLED");
            case "game":
                fields(block, "type blockId gameId version");
                path = base + ".gameId";
                hint = "expected nonempty text";
                text(block.gameId);
                path = base + ".version";
                hint = "expected nonempty text";
                text(block.version);
                path = base + ".gameId";
                hint = "one game with a valid ID and version per post";
                check(++games === 1 && /^[a-z0-9][a-z0-9-]{0,63}$/.test(block.gameId) && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,47}$/.test(block.version));
                break;
            case "quiz": {
                fields(block, "type blockId title questions");
                path = base + ".title";
                hint = "expected nonempty text";
                text(block.title);
                path = base + ".questions";
                hint = "expected 1 to 20 questions";
                check(Array.isArray(block.questions) && block.questions.length >= 1 && block.questions.length <= 20);
                const seen = new Set();
                for (const [j, q] of block.questions.entries()) {
                    const qp = base + ".questions[" + j + "]";
                    path = qp;
                    hint = "invalid question";
                    fields(q, "id prompt options correctIndex explanation");
                    text(q.id);
                    text(q.prompt);
                    check(/^[a-zA-Z0-9_-]{1,48}$/.test(q.id) && !(q.id in Object.prototype) && !seen.has(q.id));
                    seen.add(q.id);
                    path = qp + ".options";
                    hint = "expected distinct nonempty options";
                    check(Array.isArray(q.options) && q.options.length >= 2 && q.options.length <= optionLimit);
                    check(new Set(q.options.map(v => { text(v); return v.trim(); })).size === q.options.length);
                    path = qp + ".correctIndex";
                    hint = "expected a zero-based index within options";
                    check(typeof q.correctIndex === "number" && Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < q.options.length);
                    if ("explanation" in q) {
                        path = qp + ".explanation";
                        hint = "expected nonempty text";
                        text(q.explanation);
                    }
                }
                break;
            }
            case "poll": {
                fields(block, "type blockId question options revealCondition revealText");
                path = base + ".question";
                hint = "expected nonempty text";
                text(block.question);
                path = base + ".options";
                hint = "expected distinct nonempty options within plan limits";
                check(Array.isArray(block.options) && block.options.length >= 2 && block.options.length <= optionLimit);
                const labels = block.options.map(option => { text(option); return option.trim(); });
                check(new Set(labels).size === labels.length);
                if ("revealCondition" in block || "revealText" in block) {
                    path = base + ".revealCondition";
                    hint = "expected AFTER_VOTE";
                    check(block.revealCondition === "AFTER_VOTE");
                    path = base + ".revealText";
                    hint = "required for AFTER_VOTE";
                    text(block.revealText);
                }
                break;
            }
            case "mission_card":
                fields(block, "type blockId missionId");
                path = base + ".missionId";
                hint = "expected nonempty text";
                text(block.missionId);
                hint = "too many mission cards for plan";
                check(++missions <= missionLimit);
                break;
            case "reveal":
                fields(block, "type blockId label text");
                path = base + ".label";
                hint = "expected nonempty text";
                text(block.label);
                path = base + ".text";
                hint = "expected nonempty text";
                text(block.text);
                break;
            case "countdown":
                fields(block, "type blockId label endsAt");
                path = base + ".label";
                hint = "expected nonempty text";
                text(block.label);
                path = base + ".endsAt";
                hint = "expected UTC ISO timestamp ending in Z";
                text(block.endsAt);
                check(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(block.endsAt));
                check(Number.isFinite(Date.parse(block.endsAt)) &&
                    new Date(block.endsAt).toISOString() === block.endsAt.replace(/(\d\d:\d\d:\d\d)Z$/, "$1.000Z"));
                break;
            default: throw new Error("UNSUPPORTED_INTERACTIVE_BLOCK (" + base + ".type)");
        }
    }
}
export function interactiveLimits(plan) {
    return limits[plan];
}
// Bound nesting and work before the shared recursive fingerprint serializer runs.
export function boundedInteractiveInput(input) {
    if (input === undefined)
        return true;
    const stack = [[input, 0]];
    let items = 0, units = 0;
    while (stack.length) {
        const [value, depth] = stack.pop();
        if (depth > 80 || ++items > 12000)
            return false;
        if (typeof value === "string")
            units += value.length;
        if (units > 32768)
            return false;
        if (value && typeof value === "object") {
            for (const k of Object.keys(value)) {
                if (stack.length >= 12000 || (units += k.length) > 32768)
                    return false;
                stack.push([value[k], depth + 1]);
            }
        }
    }
    return true;
}
