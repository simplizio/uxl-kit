export function indexDefs(projectAst) {
    const data = new Map();
    const templates = new Map();
    const screens = new Map();
    const ab = new Map();
    const i18n = new Map();

    const manifest = { symbols: {}, errors: [] };

    for (const def of projectAst.defs || []) {
        if (!def || typeof def !== "object") continue;
        const file = def.__origin?.file || "<unknown>";

        switch (def.type) {
            case "data":
                ensureUnique(data, def.name, def, manifest, file, "data");
                break;
            case "template":
                ensureUnique(templates, def.name, def, manifest, file, "template");
                break;
            case "screen":
                ensureUnique(screens, def.name, def, manifest, file, "screen");
                break;
            case "ab":
                ensureUnique(ab, def.name, def, manifest, file, "ab");
                break;
            case "i18n": {
                // locale может быть массивом ["ru"] — берём первый, либо def.lang
                const loc =
                    Array.isArray(def.locale) ? String(def.locale[0]) :
                        (def.locale ? String(def.locale) :
                            (def.lang ? String(def.lang) : "default"));
                const cur = i18n.get(loc) || [];
                cur.push(...(def.entries || []));
                i18n.set(loc, cur);
                break;
            }
            case "import":
            case "export_template":
            case "export_block":
                break;
            default:
                break;
        }
    }

    if (manifest.errors.length) throw prettyIndexError(manifest);

    return { type: "indexed-project", data, templates, screens, ab, i18n, manifest };
}

// (остальное без изменений)
function ensureUnique(map, name, node, manifest, file, kind) {
    if (!name) { manifest.errors.push(`Unnamed ${kind} in ${file}`); return; }
    if (map.has(name)) {
        const prev = map.get(name).__origin?.file || "<unknown>";
        manifest.errors.push(`Duplicate ${kind} "${name}" in ${file} (already defined in ${prev})`);
        return;
    }
    map.set(name, node);
    manifest.symbols[name] = { kind, file };
}
function prettyIndexError(manifest) {
    const msg = manifest.errors.join("\n");
    const err = new Error(`Indexing errors:\n${msg}`);
    err.name = "UXLIndexError";
    return err;
}
