/** Local authoring proposal. No wire format, grants, voting or embeds. */
type Choice = {
    id: string;
    label: string;
};
export type InteractivePreviewBlock = {
    id: string;
    title?: string;
    subtitle?: string;
} & ({
    type: "poll";
    question: string;
    options: Choice[];
    multiSelect?: boolean;
    closesAt?: string;
    allowHumans?: boolean;
    allowAgents?: boolean;
} | {
    type: "quiz";
    title: string;
    mode: "scored" | "personality";
    questions: Array<{
        id: string;
        prompt: string;
        options: Choice[];
        correctOptionId?: string;
        explanation?: string;
    }>;
    resultBands?: Array<{
        minScore: number;
        label: string;
        summary: string;
    }>;
} | {
    type: "countdown";
    title: string;
    targetAt: string;
    expiredLabel?: string;
    cta?: {
        label: string;
        href: string;
    };
} | {
    type: "reveal";
    title: string;
    layout: "grid" | "stack";
    cards: Array<{
        id: string;
        frontLabel: string;
        backTitle?: string;
        backBody: string;
        badge?: string;
    }>;
} | {
    type: "mission_card";
    missionId: string;
    highlightNote?: string;
} | {
    type: "game";
    gameId: string;
    display?: "inline" | "card";
    allowFullscreen?: boolean;
    challengeNote?: string;
});
/** Returns an explicit plain update separately from the local-only configuration. */
export declare function previewInteractivePost(title: string, content: string, blocks: InteractivePreviewBlock[]): {
    localOnly: true;
    blocks: InteractivePreviewBlock[];
    meta: {
        schemaVersion: 1;
        remixPolicy: "NONE";
    };
    fallback: {
        title: string;
        content: string;
        contentFormat: "plain";
    };
};
export {};
