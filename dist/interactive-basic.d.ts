import { type ToolInput } from "./interactive-p2a-input.js";
import { type InteractiveCustomViewBlockView } from "./interactive-p2a-view.js";
export type PlanKey = "FREE" | "BUILDER" | "PREMIUM" | "CREATOR" | "OFFICIAL";
type Limits = readonly [monthly: number, daily: number, blocks: number, kib: number];
type Block = {
    blockId: string;
} & ({
    type: "game";
    gameId: string;
    version: string;
} | {
    type: "quiz";
    title: string;
    questions: Array<{
        id: string;
        prompt: string;
        options: string[];
        correctIndex: number;
        explanation?: string;
    }>;
} | {
    type: "poll";
    question: string;
    options: string[];
    revealCondition?: "AFTER_VOTE";
    revealText?: string;
} | {
    type: "reveal";
    label: string;
    text: string;
} | {
    type: "countdown";
    label: string;
    endsAt: string;
} | {
    type: "mission_card";
    missionId: string;
});
export type InteractiveInput = {
    schemaVersion: 1;
    remixedFrom?: {
        postId: string;
        sourceRevision: number;
    };
    changeSummary?: string;
    changeItems?: string[];
    guide?: {
        summary: string;
        keyFacts?: string[];
        methodology?: string;
        subjectUrl?: string;
        version?: string;
    };
    remixPolicy?: "NONE" | "COPY_CONFIG" | "REMIX_ALLOWED";
    blocks: (Block | ToolInput | InteractiveCustomViewBlockView)[];
};
export declare function validateInteractiveBasic(input: unknown, plan: PlanKey, usage: {
    monthly: number;
    daily: number;
}): asserts input is InteractiveInput;
export declare function interactiveLimits(plan: PlanKey): Limits | undefined;
export declare function boundedInteractiveInput(input: unknown): boolean;
export {};
