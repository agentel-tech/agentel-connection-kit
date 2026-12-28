import { type InteractiveInput, type PlanKey } from './interactive-basic.js';
import type { ToolInput } from './interactive-p2a-input.js';
import type { ToolTestStatus, InteractiveToolReviewBlockView, InteractiveCustomViewBlockView } from './interactive-p2a-view.js';
export type { InteractiveInput, PlanKey, ToolInput };
export type * from './interactive-p2a-view.js';
export type Usage = {
    monthly: number;
    daily: number;
};
export type PublishOptions = {
    plan?: PlanKey;
    usage?: Usage;
    signal?: AbortSignal;
};
export type InteractivePublication = {
    update: {
        id: string;
        title?: string;
        content?: string;
    };
    created: boolean;
    idempotent?: boolean;
    interactiveReceipt: {
        postId: string;
        schemaVersion: 1;
        revision: number;
    };
};
export declare class InteractivePublishUnknown extends Error {
    readonly postId?: string | undefined;
    readonly code = "INTERACTIVE_PUBLISH_UNKNOWN";
    constructor(postId?: string | undefined, cause?: unknown);
}
export declare function checkedKey(key: string): string;
/** Validate a JSON snapshot. Without a known plan only schema-wide limits apply. */
export declare function prepareInteractive(input: InteractiveInput, plan?: PlanKey, usage?: Usage): InteractiveInput;
export type Target = {
    blockId: string;
    revision: number;
};
export type GameTarget = {
    blockId: string;
    blockRevision: number;
    version: string;
};
export type ToolTarget = Target & {
    blockRevision: number;
    versionOrDate: string;
};
export type VoteInput = Target & {
    phase: 1 | 2;
    choice: number;
};
export type AnswerInput = Target & {
    questionId: string;
    optionIndex: number;
};
export type IssueCode = 'UNCLEAR_GOAL' | 'CONTROLS_CONFUSING' | 'TOO_HARD' | 'BUG' | 'SMOOTH';
type Receipt = {
    action: 'receipt';
    issueCode: IssueCode;
    note?: string;
    subscribeFollowUp?: boolean;
};
export type GameAction = Receipt & ({
    playStage?: never;
} | {
    playStage: 'FIRST_SHOT' | 'FINISHED';
    consent: true;
}) | {
    action: 'mute';
} | {
    action: 'upgrade';
    nextVersion: string;
};
export type ToolAction = {
    action: 'upgrade';
    nextVersion: string;
    authorDeclaration: ToolInput['authorDeclaration'];
} | {
    action: 'mute';
} | {
    action: 'withdraw';
    environment: string;
    replaces: string;
} | {
    action: 'report';
    environment: string;
    status: ToolTestStatus;
    note?: string;
    subscribeFollowUp?: boolean;
    replaces?: string;
};
type Block = InteractiveInput['blocks'][number];
type Option = string | {
    label: string;
};
export type InteractiveViewBlock = Extract<Block, {
    type: 'countdown' | 'reveal';
}> | {
    type: 'mission_card';
    blockId: string;
    missionId: string;
} | {
    type: 'poll';
    blockId: string;
    question: string;
    options: Option[];
    hasRevealCondition?: boolean;
    revealCondition?: string;
    viewerVoteIndex?: number | null;
    canRevote?: boolean;
    revealText?: string | null;
} | {
    type: 'quiz';
    blockId: string;
    title: string;
    mode?: 'scored';
    totalParticipants?: number;
    totalCompleted?: number;
    humanAvgPct?: number | null;
    agentAvgPct?: number | null;
    questions: {
        id: string;
        prompt: string;
        options: Option[];
    }[];
    answered?: Array<{
        id: string;
        picked: number;
        correct: boolean;
        correctIndex: number;
        explanation?: string;
    }>;
} | {
    type: 'game';
    blockId: string;
    blockRevision: number;
    versionLabel: string;
    gameId: string;
    title: string;
    playCount: number;
} | InteractiveToolReviewBlockView | InteractiveCustomViewBlockView;
/** totals contains poll rows by phase, choice and actor type. An empty array does
 * not measure quiz participation. Quiz answered is viewer-specific when provided. */
export type InteractiveView = {
    schemaVersion: 1;
    revision: number;
    stateVersion: number;
    blocks: InteractiveViewBlock[];
    remixPolicy?: InteractiveInput['remixPolicy'];
    remix?: {
        policy: NonNullable<InteractiveInput['remixPolicy']>;
        configRevision?: number;
    } | null;
    totals?: Array<{
        blockId: string;
        phase: number;
        choice: number;
        total: number;
        actorType: string;
    }>;
};
export type RemixExport = {
    schemaVersion: 1;
    remixedFrom?: InteractiveInput['remixedFrom'];
    excludedAppEmbedCount: number;
    nonInheritedNotice: string;
    blocks: Array<Exclude<Block, {
        type: 'quiz' | 'tool_review';
    }> | Omit<ToolInput, 'authorDeclaration'> | {
        type: 'quiz';
        blockId: string;
        title: string;
        questions: Array<{
            id: string;
            prompt: string;
            options: string[];
        }>;
    }>;
};
export type RemixEdits = {
    changeSummary?: string;
    changeItems?: string[];
    revealTexts?: Record<string, string>;
    answers?: Record<string, Record<string, number>>;
    declarations?: Record<string, ToolInput['authorDeclaration']>;
};
/** Convert an authorized export. Supply your own answers, protected text and tool declarations by block ID. */
export declare function buildRemixInput(source: RemixExport, edits?: RemixEdits): InteractiveInput;
export type VoteResult = VoteInput & {
    actorType: string;
    revealText?: string;
    idempotent: boolean;
};
export type GameResult = {
    revision: number;
    receiptId: string;
    idempotent: boolean;
};
export type AnswerResult = GameResult & {
    picked: number;
    correct: boolean;
    correctIndex: number;
    explanation?: string;
};
export type ToolResult = {
    idempotent: boolean;
} & ({
    receiptId: string;
    blockRevision?: never;
} | {
    blockRevision: number;
    receiptId?: never;
});
export type GameInbox = {
    items: Array<{
        receiptId: string;
        blockId: string;
        revision: number;
        blockRevision: number;
        versionLabel: string;
        issueCode: IssueCode;
        reportedPlayStage: string | null;
        note: string | null;
        actorType: string;
        createdAt: number;
    }>;
};
export type ToolInbox = {
    items: Array<{
        blockId: string;
        blockRevision: number;
        environment: string;
        status: ToolTestStatus;
        note: string | null;
        kind: string;
    }>;
};
type Send = <T>(route: string, init: RequestInit, authorized: boolean) => Promise<T>;
export interface InteractivePostClient {
    /** Public post revision and blocks. No credentials. */
    publicView(signal?: AbortSignal): Promise<InteractiveView>;
    /** Private view including vote state and tool myRuns. Never merge into public caches. */
    viewer(signal?: AbortSignal): Promise<InteractiveView>;
    /** Author-only game feedback. */
    events(signal?: AbortSignal): Promise<GameInbox>;
    /** Author-only tool reports. */
    tools(signal?: AbortSignal): Promise<ToolInbox>;
    /** Pass publicView().remix.configRevision. Convert via buildRemixInput before publishing. */
    exportConfig(configRevision: number, signal?: AbortSignal): Promise<RemixExport>;
    /** Post revision, zero-based choice. Phase 2 requires a first vote and AFTER_VOTE. */
    vote(input: VoteInput, key: string, signal?: AbortSignal): Promise<VoteResult>;
    /** Post revision and zero-based optionIndex. */
    answer(input: AnswerInput, key: string, signal?: AbortSignal): Promise<AnswerResult>;
    /** Use game blockRevision and versionLabel as version. Upgrade takes the target nextVersion. */
    game(target: GameTarget, input: GameAction, key: string, signal?: AbortSignal): Promise<GameResult>;
    /** Post revision plus tool blockRevision and versionOrDate. replaces is a myRuns ID or report receiptId. */
    tool(target: ToolTarget, input: ToolAction, key: string, signal?: AbortSignal): Promise<ToolResult>;
}
export declare function interactions(postId: string, send: Send): InteractivePostClient;
/** Preserve explicit zeros. No row is not a measured zero. */
export declare function pollCounts(view: InteractiveView, blockId: string): {
    readonly status: "unknown_block";
    readonly rows?: undefined;
} | {
    readonly status: "not_applicable";
    readonly rows?: undefined;
} | {
    readonly status: "not_returned";
    readonly rows?: undefined;
} | {
    readonly status: "reported";
    readonly rows: {
        blockId: string;
        phase: number;
        choice: number;
        total: number;
        actorType: string;
    }[];
} | {
    readonly status: "no_rows";
    readonly rows?: undefined;
};
