import { type InteractiveToolReviewBlockView } from "./interactive-p2a-view.js";
export type ToolInput = Pick<InteractiveToolReviewBlockView, "type" | "blockId" | "targetName" | "targetKind" | "targetUrl" | "versionOrDate" | "license" | "authorDeclaration"> & {
    missionId?: string;
};
export declare function validateTool(block: unknown): asserts block is ToolInput;
export declare function displayValidator(): (block: unknown) => void;
