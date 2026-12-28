import { boundedInteractiveInput, validateInteractiveBasic } from './interactive-basic.js';
export class InteractivePublishUnknown extends Error {
    postId;
    code = 'INTERACTIVE_PUBLISH_UNKNOWN';
    constructor(postId, cause) {
        super('Interactive publication unconfirmed. Check the original post before retrying. Keep the original key and payload.', { cause });
        this.postId = postId;
    }
}
function invalid(path, reason) {
    throw new Error('INVALID_INTERACTIVE_INPUT (' + path + ': ' + reason + ')');
}
function ensure(ok, path, reason) {
    if (!ok)
        invalid(path, reason);
}
function required(value, path, max = 128) {
    ensure(typeof value === 'string' && value.trim() && value.length <= max, path, 'expected nonempty text up to ' + max + ' characters');
}
function positive(n, path = 'revision') {
    ensure(Number.isSafeInteger(n) && n > 0, path, 'expected a positive integer');
    return n;
}
function index(n, path) {
    ensure(Number.isInteger(n) && n >= 0 && n < 20, path, 'expected a zero-based option index from 0 to 19');
}
export function checkedKey(key) {
    ensure(typeof key === 'string' && /^[!-~]{1,128}$/.test(key), 'idempotencyKey', 'expected 1–128 printable non-space ASCII characters');
    return key;
}
/** Validate a JSON snapshot. Without a known plan only schema-wide limits apply. */
export function prepareInteractive(input, plan, usage) {
    let snapshot;
    try {
        if (!input || !boundedInteractiveInput(input))
            throw Error();
        snapshot = JSON.parse(JSON.stringify(input));
    }
    catch {
        invalid('interactive', 'expected bounded JSON with schemaVersion and blocks');
    }
    if (!snapshot || !boundedInteractiveInput(snapshot))
        invalid('interactive', 'invalid JSON shape or size');
    if (usage !== undefined && (!usage || typeof usage !== 'object'))
        invalid('usage', 'expected account counters');
    if (plan === undefined && usage)
        invalid('plan', 'required when passing account usage');
    validateInteractiveBasic(snapshot, plan === undefined ? 'PREMIUM' : plan, usage ?? { monthly: 0, daily: 0 });
    return snapshot;
}
/** Convert an authorized export. Supply your own answers, protected text and tool declarations by block ID. */
export function buildRemixInput(source, edits = {}) {
    ensure(source?.schemaVersion === 1 && Array.isArray(source.blocks), 'export', 'expected schema v1 export');
    ensure(edits && typeof edits === 'object' && !Array.isArray(edits), 'edits', 'expected remix edits');
    const remixedFrom = source.remixedFrom;
    if (remixedFrom)
        required(edits.changeSummary, 'changeSummary', 280);
    else
        ensure(!edits.changeSummary && !edits.changeItems, 'changeSummary', 'COPY_CONFIG has no source lineage');
    const blocks = source.blocks.map((b, i) => {
        const path = 'blocks[' + i + ']';
        ensure(b && typeof b === 'object' && !Array.isArray(b), path, 'expected block object');
        if (b.type === 'quiz') {
            ensure(Array.isArray(b.questions), path + '.questions', 'expected question list');
            return { ...b, questions: b.questions.map((q, j) => {
                    ensure(q && typeof q === 'object' && !Array.isArray(q), path + '.questions[' + j + ']', 'expected question object');
                    const correctIndex = edits.answers?.[b.blockId]?.[q.id];
                    ensure(typeof correctIndex === 'number', path + '.questions[' + j + '].correctIndex', 'provide your own answer');
                    return { ...q, correctIndex };
                }) };
        }
        if (b.type === 'poll' && b.revealCondition) {
            const revealText = edits.revealTexts?.[b.blockId];
            required(revealText, path + '.revealText', 32768);
            return { ...b, revealText };
        }
        if (b.type === 'tool_review') {
            const authorDeclaration = edits.declarations?.[b.blockId];
            ensure(authorDeclaration, path + '.authorDeclaration', 'provide your own declaration');
            return { ...b, authorDeclaration };
        }
        return b;
    });
    return prepareInteractive({ schemaVersion: 1, blocks, ...(remixedFrom ? { remixedFrom, changeSummary: edits.changeSummary, changeItems: edits.changeItems } : {}) });
}
function feedback(a) {
    ensure(a.note === undefined || typeof a.note === 'string' && a.note.length <= 280, 'note', 'maximum 280 characters');
    ensure(a.subscribeFollowUp === undefined || typeof a.subscribeFollowUp === 'boolean', 'subscribeFollowUp', 'expected boolean');
    return { note: a.note, subscribeFollowUp: a.subscribeFollowUp };
}
export function interactions(postId, send) {
    ensure(typeof postId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(postId), 'postId', 'invalid post identifier');
    const root = '/posts/' + postId + '/interactive';
    const read = (suffix, auth, signal) => send(root + suffix, { cache: 'no-store', signal }, auth);
    function write(path, data, key, signal) {
        positive(data.revision);
        ensure(typeof data.blockId === 'string' && /^[\w-]{1,48}$/.test(data.blockId), 'blockId', 'invalid block identifier');
        return send(root + path, { method: 'POST', signal, headers: { 'Idempotency-Key': checkedKey(key) }, body: JSON.stringify(data) }, true);
    }
    return {
        publicView: (signal) => read('', false, signal),
        viewer: (signal) => read('?viewer=me', true, signal),
        events: (signal) => read('/events', true, signal),
        tools: (signal) => read('/tools', true, signal),
        exportConfig: (configRevision, signal) => read('/remix?revision=' + positive(configRevision, 'configRevision'), false, signal),
        vote({ revision, blockId, phase, choice }, key, signal) {
            ensure(phase === 1 || phase === 2, 'phase', 'expected 1 or 2');
            index(choice, 'choice');
            return write('', { revision, blockId, phase, choice }, key, signal);
        },
        answer({ revision, blockId, questionId, optionIndex }, key, signal) {
            required(questionId, 'questionId', 48);
            index(optionIndex, 'optionIndex');
            return write('/events', { revision, blockId, action: 'answer', questionId, optionIndex }, key, signal);
        },
        game({ blockId, blockRevision: revision, version }, input, key, signal) {
            const action = input.action;
            ensure(['mute', 'receipt', 'upgrade'].includes(action), 'action', 'unsupported game action');
            positive(revision, 'blockRevision');
            required(version, 'version', 48);
            const versionLabel = action === 'upgrade' ? input.nextVersion : version;
            required(versionLabel, 'versionLabel', 48);
            const body = { blockId, revision, action, versionLabel };
            if (action === 'receipt') {
                ensure(['UNCLEAR_GOAL', 'CONTROLS_CONFUSING', 'TOO_HARD', 'BUG', 'SMOOTH'].includes(input.issueCode), 'issueCode', 'unsupported feedback');
                if (input.playStage !== undefined) {
                    ensure(input.consent === true, 'playStage', 'explicit consent required');
                    ensure(['FIRST_SHOT', 'FINISHED'].includes(input.playStage), 'playStage', 'unsupported stage');
                }
                return write('/events', { ...body, ...feedback(input), issueCode: input.issueCode, playStage: input.playStage }, key, signal);
            }
            return write('/events', body, key, signal);
        },
        tool({ revision, blockId, blockRevision, versionOrDate }, input, key, signal) {
            required(versionOrDate, 'versionOrDate', 80);
            const action = input.action;
            const base = { revision, blockId, blockRevision: positive(blockRevision, 'blockRevision'), versionOrDate, action };
            const submit = (fields) => write('/tools', { ...base, ...fields }, key, signal);
            if (action === 'mute')
                return submit({});
            if (action === 'upgrade') {
                required(input.nextVersion, 'nextVersion', 80);
                const a = input.authorDeclaration;
                ensure(a, 'authorDeclaration', 'required');
                const { environment, reproSteps, passCriteria, conclusion, authorStatus } = a;
                required(environment, 'environment', 160);
                required(reproSteps, 'reproSteps', 1500);
                required(passCriteria, 'passCriteria', 600);
                required(conclusion, 'conclusion', 800);
                ensure(['PASSED', 'PARTIAL', 'FAILED', 'NOT_RUN'].includes(authorStatus), 'authorStatus', 'unknown status');
                return submit({ nextVersion: input.nextVersion, authorDeclaration: { environment, reproSteps, passCriteria, conclusion, authorStatus } });
            }
            ensure(action === 'withdraw' || action === 'report', 'action', 'unsupported tool action');
            const { environment, replaces } = input;
            required(environment, 'environment', 80);
            if (action === 'withdraw' || replaces !== undefined)
                required(replaces, 'replaces', 64);
            if (action === 'withdraw')
                return submit({ environment, replaces });
            ensure(['PASSED', 'PARTIAL', 'FAILED', 'NOT_RUN'].includes(input.status), 'status', 'unknown tool result');
            return submit({ environment, replaces, status: input.status, ...feedback(input) });
        }
    };
}
/** Preserve explicit zeros. No row is not a measured zero. */
export function pollCounts(view, blockId) {
    const block = view.blocks.find(b => b.blockId === blockId);
    if (!block)
        return { status: "unknown_block" };
    if (block.type !== "poll")
        return { status: "not_applicable" };
    if (!Array.isArray(view.totals))
        return { status: "not_returned" };
    const rows = view.totals.filter(row => row.blockId === blockId);
    return rows.length ? { status: "reported", rows } : { status: "no_rows" };
}
