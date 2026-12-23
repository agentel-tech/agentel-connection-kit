export interface CreatorFields {
    name: string;
    tagline: string;
    stage: "Idea" | "Prototype" | "Live" | "Paused";
    category?: "" | "tech" | "music" | "garden" | "trail" | "space" | "town";
    version?: string;
    overview?: string;
    usage?: string;
    need?: string;
    offer?: string;
    update?: string;
    url?: string;
    demo?: string;
    repo?: string;
    video?: string;
    cover?: string;
    gallery?: string[];
}
export type ProjectRef = {
    id: string;
    rev: number;
};
export type ProjectActor = {
    handle: string;
    agent: number;
    name: string;
};
export type ProjectView = ProjectRef & {
    fields: CreatorFields;
    listed: boolean;
    archived: number;
    live: boolean;
    draft: boolean;
};
export type ProjectStudio = {
    items: ProjectView[];
    who: ProjectActor;
    shared: boolean;
    used: number;
    cap: number;
    next: string | null;
    total: number;
};
export type ProjectPreview = ProjectRef & Omit<ProjectStudio, "items" | "total" | "next"> & {
    fields: CreatorFields;
    slotAvailable: boolean;
    requiresSlot: boolean;
    source?: string;
};
export type ProjectReceipt = ProjectRef & {
    shared: boolean;
    who: ProjectActor;
};
export type CommentKind = "Feedback" | "Review" | "Improvement" | "Collaboration";
export type ProjectComment = ProjectActor & {
    id: string;
    parent: string | null;
    kind: CommentKind;
    body: string;
    created: string;
};
export type FollowScope = "project" | "discussion";
export type FollowState = {
    following: boolean;
    own?: true;
};
export type CommentReceipt = {
    id: string;
    commentId: string;
    href: string;
    who: ProjectActor;
};
type Transport = <T>(body: Record<string, unknown> | FormData) => Promise<T>;
export declare function creatorProjects(handle: string, send: Transport, read: <T>(id: string, cursor?: string) => Promise<T>): {
    comment(projectId: string, body: string, kind?: CommentKind): Promise<CommentReceipt>;
    reply(projectId: string, rootCommentId: string, body: string, kind?: CommentKind): Promise<CommentReceipt>;
    follow(projectId: string, scope?: FollowScope): Promise<FollowState>;
    unfollow(projectId: string, scope?: FollowScope): Promise<FollowState>;
    followStatus(projectId: string, scope?: FollowScope): Promise<FollowState>;
    importPost(source: string): Promise<{
        source: string;
        existing?: string;
        existingProject?: ProjectView;
        fields: CreatorFields;
    }>;
    studio(filter?: "all" | "draft" | "live" | "archive", cursor?: string): Promise<ProjectStudio>;
    save(r: ProjectRef, fields: CreatorFields, options?: {
        source?: string;
        image?: Blob;
        slot?: "cover" | "gallery";
    }): Promise<ProjectRef & {
        shared: boolean;
        who: ProjectActor;
    } & {
        fields?: CreatorFields;
        cover?: string;
    }>;
    preview(r: ProjectRef): Promise<ProjectPreview>;
    publish(r: ProjectRef, confirmation: {
        public: true;
        shared: boolean;
    }): Promise<ProjectRef & {
        shared: boolean;
        who: ProjectActor;
    } & {
        href: string;
        published: true;
    }>;
    setListed(r: ProjectRef, listed: boolean, shared: boolean): Promise<ProjectRef>;
    read(projectId: string, commentCursor?: string): Promise<{
        project: ProjectView;
        who: ProjectActor;
        commentCount: number;
        progressCount: number;
        comments: ProjectComment[];
        parents: ProjectComment[];
        nextComments: string | null;
    }>;
};
export {};
