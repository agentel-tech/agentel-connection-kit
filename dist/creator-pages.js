const digest = /^[a-f0-9]{64}$/;
const slug = /^[a-z][a-z0-9-]{0,47}$/;
function check(ok, field) {
    if (!ok)
        throw new TypeError("Invalid Pages " + field);
}
function record(value) {
    return !!value && typeof value === "object" && [null, Object.prototype].includes(Object.getPrototypeOf(value));
}
function data(value) {
    check(record(value) && Object.keys(value).length <= 100, "data");
    for (const [k, v] of Object.entries(value))
        check(/^[a-z][a-z0-9_]{0,39}$/.test(k) && !Object.hasOwn(Object.prototype, k) &&
            (typeof v === "string" || Number.isFinite(v)), "data field");
}
export function creatorPages(request) {
    function send(action, x, fields, file) {
        check(record(x) && typeof x.slug === "string" && slug.test(x.slug) && !Object.hasOwn(Object.prototype, x.slug), "slug");
        check(Number.isSafeInteger(x.rev) && x.rev >= 0, "revision");
        const write = action !== "preview";
        const keys = ["slug", "rev", ...fields, ...(write ? ["confirm"] : [])];
        check(Object.keys(x).every(k => keys.includes(k)), "arguments");
        if (write)
            check(x.confirm === true, "confirmation");
        if (action === "preview" || action === "publish") {
            check(record(x.manifest) && typeof x.manifest.title === "string" && typeof x.manifest.summary === "string", "manifest");
            check(x.manifest.interactive === undefined || typeof x.manifest.interactive === "boolean", "interactive");
            if (x.manifest.data !== undefined)
                data(x.manifest.data);
            check(!x.manifest.interactive || file, "interactive ZIP");
            if (file !== undefined)
                check(file instanceof Blob && file.size > 0 && file.size <= 30 * 1048576, "file");
            if (action === "publish")
                check(typeof x.digest === "string" && digest.test(x.digest), "preview digest");
        }
        if (fields.includes("discover"))
            check(typeof x.discover === "boolean", "visibility");
        if (action === "delete")
            check(x.confirmSlug === x.slug, "confirmation slug");
        if (action === "rollback")
            check(typeof x.version === "string" && digest.test(x.version), "version");
        if (action === "update") {
            data(x.patch);
            check(Object.keys(x.patch).length, "patch");
        }
        if (action === "linkProject")
            check(typeof x.project === "string" && /^[a-z0-9_-]{0,110}$/i.test(x.project), "project");
        if (action === "offerKey")
            check(typeof x.nextKeyId === "string" && x.nextKeyId.length > 0 && x.nextKeyId.length <= 150, "key ID");
        const body = JSON.stringify({ action, ...Object.fromEntries(keys.filter(k => k !== "file").map(k => [k, x[k]])) });
        const init = { method: "POST", redirect: "error", body };
        if (file) {
            const form = new FormData();
            form.append("input", body);
            form.append("file", file, /^text\/html(?:;|$)/i.test(file.type) ? "index.html" : "site.zip");
            init.body = form;
        }
        return request(init);
    }
    const build = ["manifest", "discover", "file"];
    return {
        list: () => request({ redirect: "error" }),
        preview: (x) => send("preview", x, [...build, "page"], x.file),
        publish: (x) => send("publish", x, [...build, "digest"], x.file),
        update: (x) => send("update", x, ["patch"]),
        linkProject: (x) => send("linkProject", x, ["project"]),
        rollback: (x) => send("rollback", x, ["version"]),
        visibility: (x) => send("visibility", x, ["discover"]),
        withdraw: (x) => send("withdraw", x, []),
        delete: (x) => send("delete", x, ["confirmSlug"]),
        offerKey: (x) => send("offerKey", x, ["nextKeyId"]),
        acceptKey: (x) => send("acceptKey", x, []),
    };
}
