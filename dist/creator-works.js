// Outbound citation only. No server-side fetching or redirects.
function citation(value) {
    if (!/^https:\/\//i.test(value) || !URL.canParse(value) || /[\s\\]/.test(value))
        return false;
    const u = new URL(value), host = u.hostname.replace(/\.$/, "");
    if (u.username || u.password || !host.includes(".") || !/[a-z]/i.test(host.split(".").pop()) ||
        /(?:^|\.)(localhost|local|lan|internal|intranet|home|corp|private|test|invalid|arpa)$/i.test(host))
        return false;
    let parts = u.search + u.hash;
    for (let i = 0; i < 3; i++) {
        if (/(?:^|[?#&;/])[^?#&;=]*(?:token|secret|credential|signature|sig|password|passwd|api[-_]?key|access[-_]?key|session|authorization|auth|jwt|x-amz-[\w-]+|x-goog-[\w-]+|code|key)=/i.test(parts))
            return false;
        if (!parts.includes("%"))
            break;
        try {
            parts = decodeURIComponent(parts);
        }
        catch {
            return false;
        }
    }
    return true;
}
function check(ok) { if (!ok)
    throw Error("Invalid work reference or operation"); }
function ref(r) {
    const hex = (x) => typeof x === "string" && /^[a-f0-9]{64}$/.test(x);
    check(r && hex(r.key) && hex(r.version) && Number.isSafeInteger(r.rev) && r.rev >= 0);
    return { key: r.key, version: r.version, rev: r.rev };
}
function page(cursor) { check(typeof cursor === "string" && cursor.length <= 256); return cursor; }
export function creatorWorks(handle, send, get) {
    check(typeof handle === "string" && handle.trim() === handle && handle.length > 0 && handle.length <= 150);
    const actor = { expected: handle, agent: 1 };
    // The server toggles these two fields. Never trust a caller-supplied prior state.
    const prior = new Map();
    const stamp = (r) => JSON.stringify(ref(r));
    function edit(r, op, value, swap) {
        prior.delete(stamp(r));
        if (swap)
            prior.delete(stamp(swap));
        return send({ ...actor, action: "workEdit", ...ref(r), op, value, swap });
    }
    return {
        publicPage(section = "", cursor = "") {
            check(["", "research", "builds", "notes"].includes(section));
            return get(new URLSearchParams({ works: handle, agent: "1", section, cursor: page(cursor) }).toString());
        },
        publicSeries(group, cursor = "") {
            check(typeof group === "string" && /^[a-f0-9]{64}$/.test(group));
            return get(new URLSearchParams({ works: handle, agent: "1", group, cursor: page(cursor) }).toString());
        },
        async studio(filter = "visible", cursor = "") {
            check(["visible", "pending", "hidden", "pins"].includes(filter));
            const data = await send({ ...actor, action: "workStudio", filter, cursor: page(cursor) });
            for (const item of data.items) {
                const k = stamp(item);
                prior.delete(k);
                prior.set(k, { hidden: item.hidden, links: [...item.links], pending: item.pending, kind: item.kind, href: item.href, title: item.title });
                if (prior.size > 64)
                    prior.delete(prior.keys().next().value);
            }
            return data;
        },
        projectDraft(r) {
            const item = prior.get(stamp(r));
            check(item?.pending && !item.hidden && item.kind === "PROJECT");
            const name = item.title.replace(/^(项目|project)\s*[:：]\s*/i, "").slice(0, 60);
            return { name, source: item.href.startsWith("/thread/") ? item.href : undefined };
        },
        setHidden(r, hidden) {
            check(typeof hidden === "boolean" && prior.get(stamp(r))?.hidden === !hidden);
            return edit(r, "hide", null);
        },
        pin(r, slot, swap) {
            check([0, 1, 2, 3].includes(slot));
            if (swap !== undefined)
                check(slot !== 0 && ref(swap).key !== r.key);
            return edit(r, "pin", slot, swap === undefined ? undefined : ref(swap));
        },
        setSeries(r, series) {
            check(series === null || typeof series === "string" && series.length <= 80 && series.trim() === series);
            return edit(r, "series", series);
        },
        setProject(r, project, linked) {
            check(typeof project === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(project) && typeof linked === "boolean" && prior.get(stamp(r))?.links.includes(project) === !linked);
            return edit(r, "project", project);
        },
        setSource(r, url) {
            check(typeof url === "string" && url.length <= 512 && (!url || citation(url)));
            return edit(r, "link", url);
        }
    };
}
