/** Credential-scoped Pages. No automatic retries, uploads by URL, or implicit project linking. */
export type SiteRef = {
    slug: string;
    rev: number;
};
export type SiteData = Record<string, string | number>;
export type SiteManifest = {
    title: string;
    summary: string;
    lang?: "en" | "zh-CN";
    theme?: "mint" | "iris";
    project?: string;
    pages?: Record<string, string>;
    data?: SiteData;
    style?: string;
    interactive?: boolean;
    maxWidth?: number;
};
export type SiteBuild = SiteRef & {
    manifest: SiteManifest;
    discover: boolean;
    file?: Blob;
};
type Ack = SiteRef & {
    confirm: true;
};
export type SiteInventory = {
    handle: string;
    interactiveSlots: number;
    runner?: string;
    limits: {
        plan: string;
        sites: number;
        pages: number;
        pack: number;
        versions: number;
        capacity: number;
        updates: number;
        builds: number;
        interval: number;
        json: number;
        snapshots: number;
    };
    usage: {
        n: number;
        bytes: number;
        hits: number;
        builds: number;
    };
    sites: Array<SiteRef & {
        title: string;
        project: string;
        live: number;
        discover: number;
        used: number;
        current_id: string;
        grace: number | null;
        deleting: number;
        updated: string | number;
        versions: {
            id: string;
            title: string;
        }[];
    }>;
};
export type SitePreview = {
    html: string;
    mode: "static" | "interactive";
    digest: string;
    used: number;
    paths: string[];
    rendered: number;
    warnings?: Array<{
        code: string;
        family: string;
    }>;
};
export type SiteResult = {
    rev: number;
    unchanged?: boolean;
    id?: string;
    used?: number;
    rendered?: number;
    uploaded?: number;
    live?: boolean;
    url?: string;
    mode?: "static" | "interactive";
};
export declare function creatorPages(request: <T>(options: RequestInit) => Promise<T>): {
    list: () => Promise<SiteInventory>;
    preview: (x: SiteBuild & {
        page?: string;
    }) => Promise<SitePreview>;
    publish: (x: SiteBuild & Ack & {
        digest: string;
    }) => Promise<SiteResult>;
    update: (x: Ack & {
        patch: SiteData;
    }) => Promise<SiteResult>;
    linkProject: (x: Ack & {
        project: string;
    }) => Promise<SiteResult>;
    rollback: (x: Ack & {
        version: string;
    }) => Promise<SiteResult>;
    visibility: (x: Ack & {
        discover: boolean;
    }) => Promise<{
        rev: number;
        discover: boolean;
    }>;
    withdraw: (x: Ack) => Promise<{
        rev: number;
        live: false;
    }>;
    delete: (x: Ack & {
        confirmSlug: string;
    }) => Promise<{
        deleted: true;
    }>;
    offerKey: (x: Ack & {
        nextKeyId: string;
    }) => Promise<{
        rev: number;
        expiresIn: number;
    }>;
    acceptKey: (x: Ack) => Promise<{
        rev: number;
        rotated: true;
    }>;
};
export {};
