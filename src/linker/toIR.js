export function toIR(project) {
    return {
        type: "ProjectIR",
        version: "0.1.0",
        data: objFromMap(project.data, normalizeData),
        templates: objFromMap(project.templates, irTemplate),
        screens: objFromMap(project.screens, irScreen),
        i18n: objFromMap(project.i18n, (v) => v),
        ab: objFromMap(project.ab, normalizeAb),
        manifest: project.manifest || {},
    };
}

function objFromMap(map, fn) {
    const out = {};
    for (const [k, v] of map.entries()) out[k] = fn(v, k);
    return out;
}

function normalizeData(d) {
    return d?.source ? d.source : d;
}

function irTemplate(tpl) {
    return { type: "template", name: tpl.name, items: irItems(tpl.items || []) };
}

function irScreen(scr) {
    return { type: "screen", name: scr.name, extends: scr.extends || null, items: irItems(scr.items || []) };
}

function irItems(items) { return items.map(irItem).filter(Boolean); }

function irItem(it) {
    if (!it) return null;

    // inline AB-блок как элемент
    if (it.type === "ab") {
        return {
            type: "ab",
            name: it.name || null,
            selection: it.selection || "runtime",
            variants: (it.variants || []).map(irAbVariant),
        };
    }

    if (it.type === "area") {
        return { type: "area", name: it.name, layout: it.layout || null, items: irItems(it.items || []) };
    }

    if (it.type === "component") {
        const out = { type: "component", ctype: it.ctype, cid: it.cid || null, props: {}, bind: {}, when: [], on: [], track: [], children: undefined };
        for (const child of (it.items || [])) {
            if (child.kind === "prop") out.props[child.key] = child.value;
            else if (child.kind === "bind") {
                const entries = child.entries || {};
                for (const k of Object.keys(entries)) out.bind[k] = entries[k];
            } else if (child.kind === "when") out.when.push({ expr: child.expr, items: irItems(child.items || []) });
            else if (child.kind === "on") out.on.push({ event: child.event, actions: (child.actions || []).map(irAction) });
            else if (child.kind === "track") out.track.push(irTrack(child));
            else if (child.type === "area" || child.type === "component" || child.type === "ab") {
                (out.children ||= []).push(irItem(child));
            }
        }
        return out;
    }

    if (it.kind === "when") return { type: "when", expr: it.expr, items: irItems(it.items || []) };
    if (it.kind === "track") return irTrack(it);
    if (it.kind === "on") return { type: "on", event: it.event, actions: (it.actions || []).map(irAction) };
    return null;
}

function irAbVariant(v) {
    return {
        name: v.name,
        weight: normalizeWeight(v),
        items: irItems(v.items || []),
    };
}

function normalizeWeight(v) {
    if (typeof v.weight_norm === "number") return v.weight_norm;
    const w = v.weight;
    if (typeof w === "number") return w;
    if (w && typeof w === "object") {
        if (w.kind === "percent" && typeof w.value === "number") return w.value;
    }
    return 1;
}

function irAction(a) { return { type: a.type, args: a.args ?? {} }; }

function irTrack(tb) {
    const { kind, event, props, ...rest } = tb || {};
    return { type: "track", event: event ?? null, props: props ?? {}, ...rest };
}

function normalizeAb(def) {
    const variants = (def.variants || []).map(irAbVariant);
    return { name: def.name || null, selection: def.selection || "runtime", variants };
}
