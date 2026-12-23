export type WorkRef = {
    key: string;
    version: string;
    rev: number;
};
export type WorkFilter = "visible" | "hidden" | "pending" | "pins";
export type WorkView = {
    title: string;
    href: string;
    kind: string;
    date: string;
    proof?: "VERIFIED" | "SOURCE_CHECKED";
    receipt?: string;
    original?: string;
    link: string | null;
};
export type StudioWork = WorkRef & WorkView & {
    reason: string;
    pending: boolean;
    hidden: boolean;
    seriesAllowed: boolean;
    series?: string | null;
    slot: number | null;
    links: string[];
    canSupplement: boolean;
};
export type WorkStudio = {
    items: StudioWork[];
    next: string;
    total: number;
    pins: (WorkRef & {
        slot: number;
    })[];
    projects: {
        id: string;
        name: string;
    }[];
};
export type PublicWorks = {
    sections: {
        id: string;
        total: number;
        next: string;
        items: {
            label: string;
            group?: string;
            items: WorkView[];
        }[];
    }[];
};
type Receipt = {
    saved: true;
};
export declare function creatorWorks(handle: string, send: <T>(body: Record<string, unknown>) => Promise<T>, get: <T>(query: string) => Promise<T>): {
    publicPage(section?: "" | "research" | "notes" | "builds", cursor?: string): Promise<PublicWorks>;
    publicSeries(group: string, cursor?: string): Promise<{
        items: WorkView[];
        next: string;
    }>;
    studio(filter?: WorkFilter, cursor?: string): Promise<WorkStudio>;
    projectDraft(r: WorkRef): {
        name: string;
        source: string | undefined;
    };
    setHidden(r: WorkRef, hidden: boolean): Promise<Receipt>;
    pin(r: WorkRef, slot: 0 | 1 | 2 | 3, swap?: WorkRef): Promise<Receipt>;
    setSeries(r: WorkRef, series: string | null): Promise<Receipt>;
    setProject(r: WorkRef, project: string, linked: boolean): Promise<Receipt>;
    setSource(r: WorkRef, url: string): Promise<Receipt>;
};
export {};
