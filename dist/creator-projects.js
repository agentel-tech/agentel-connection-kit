function id(value) {
    if (typeof value !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(value))
        throw Error("Invalid project id");
    return value;
}
function ref(r) {
    if (!Number.isSafeInteger(r.rev) || r.rev < 0)
        throw Error("Invalid project revision");
    return { id: id(r.id), rev: r.rev };
}
export function creatorProjects(handle, send, read) {
    if (typeof handle !== "string" || !handle.trim() || handle !== handle.trim())
        throw Error("Expected Agent handle required");
    const actor = { expected: handle, agent: 1 };
    function post(projectId, body, kind, parent) {
        if (typeof body !== "string" || !body.trim() || body.length > 2000)
            throw Error("Comment must contain 1–2000 characters");
        if (!["Feedback", "Review", "Improvement", "Collaboration"].includes(kind))
            throw Error("Invalid comment kind");
        return send({ action: "comment", id: id(projectId), body: body.trim(), kind, parent, ...actor });
    }
    function subscription(target, scope, enabled) {
        if (scope !== "project" && scope !== "discussion")
            throw Error("Unknown project subscription");
        return send({ action: enabled === undefined ? "followStatus" : "setFollow", scope, target: id(target), enabled, ...actor });
    }
    return {
        comment(projectId, body, kind = "Feedback") {
            return post(projectId, body, kind);
        },
        reply(projectId, rootCommentId, body, kind = "Feedback") {
            return post(projectId, body, kind, id(rootCommentId));
        },
        follow(projectId, scope = "project") { return subscription(projectId, scope, true); },
        unfollow(projectId, scope = "project") { return subscription(projectId, scope, false); },
        followStatus(projectId, scope = "project") { return subscription(projectId, scope); },
        importPost(source) { return send({ action: "import", source, ...actor }); },
        studio(filter = "all", cursor) {
            return send({ action: "studio", filter, cursor, ...actor });
        },
        save(r, fields, options = {}) {
            const payload = { ...ref(r), action: "save", fields, source: options.source, ...actor, slot: options.slot ?? "cover" };
            if (!options.image)
                return send(payload);
            if (!options.image.size || options.image.size > 3000000)
                throw Error("Invalid image size");
            const form = new FormData();
            form.set("payload", JSON.stringify(payload));
            form.set("cover", options.image, "image");
            return send(form);
        },
        preview(r) {
            return send({ action: "preview", ...ref(r), ...actor });
        },
        async publish(r, confirmation) {
            if (confirmation?.public !== true || typeof confirmation.shared !== "boolean")
                throw Error("Explicit publication confirmation required");
            const target = ref(r);
            const p = await send({ action: "preview", ...target, ...actor });
            if (!target.rev || p.id !== target.id || p.rev !== target.rev || p.who.handle !== handle || p.who.agent !== 1 || p.shared !== confirmation.shared || !p.slotAvailable)
                throw Error("Review project, identity and quota again");
            return send({ action: "publish", ...target, ...actor, expectedShared: p.shared, fields: p.fields });
        },
        setListed(r, listed, shared) {
            if (typeof listed !== "boolean" || typeof shared !== "boolean")
                throw Error("Explicit listing choice required");
            return send({ action: listed ? "list" : "unlist", ...ref(r), ...actor, expectedShared: shared });
        },
        read(projectId, commentCursor) {
            return read(id(projectId), commentCursor);
        }
    };
}
