import fs from "node:fs";
import path from "node:path";
import { parse } from "uxl-core";

/**
 * Загружаем entry и все зависимые .uxл, нормализуем к { type:"project", defs:[] }.
 * Дампы raw AST пишем в debugRawDir (НЕ в outDir).
 */
export function loadProject(entryAbs, { verbose = false, debugRawDir = null } = {}) {
    const v = (...m) => { if (verbose) console.log("[uxl][load]", ...m); };

    const visited = new Set();
    const queue = [entryAbs];
    const merged = { type: "project", defs: [] };

    v("entry:", entryAbs);

    while (queue.length) {
        const file = queue.shift();
        if (visited.has(file)) continue;
        visited.add(file);

        v("parse:", file);
        const src = fs.readFileSync(file, "utf8");
        let rawAst = null;
        try {
            rawAst = parse(src, { file });
        } catch (e) {
            v("parse error:", e && (e.message || e));
            throw e;
        }

        if (debugRawDir) {
            try {
                fs.mkdirSync(debugRawDir, { recursive: true });
                const base = path.basename(file).replace(/\.[^.]+$/, "");
                const dumpPath = path.join(debugRawDir, `${base}.raw.json`);
                fs.writeFileSync(dumpPath, stableStringify(rawAst), "utf8");
                v("raw dump:", dumpPath);
            } catch (e) {
                v("raw dump failed:", e && (e.message || e));
            }
        }

        if (verbose) {
            const summary = summarizeAst(rawAst);
            v("ast summary:", summary);
        }

        const ast = normalizeToProjectAst(rawAst, file, src, v);
        const imports = collectImports(ast, file, src, v);

        for (const d of ast.defs) {
            if (d && typeof d === "object" && !d.__origin) d.__origin = { file, loc: d.loc || null };
            merged.defs.push(d);
        }
        v("defs+", ast.defs.length, "total:", merged.defs.length);

        for (const p of imports) {
            const rel = p.replace(/^["']|["']$/g, "");
            const t = path.resolve(path.dirname(file), path.extname(rel) ? rel : rel + ".uxl");
            if (!fs.existsSync(t)) throw new Error(`IMPORT not found: ${t}`);
            queue.push(t);
            v("queued import:", t);
        }
    }

    v("done. total defs:", merged.defs.length);
    return merged;
}

/** --- Helpers (как раньше) --- */
function normalizeToProjectAst(ast, file, src, v) {
    if (ast && typeof ast === "object" && ast.type === "project" && Array.isArray(ast.defs)) { v("normalize: already project/defs"); return ast; }
    if (ast && typeof ast === "object" && Array.isArray(ast.defs)) { v("normalize: plain defs[]"); return { type: "project", defs: ast.defs }; }

    const buckets = [];
    const pushObjs = (arr) => { for (const x of arr || []) if (x && typeof x === "object") buckets.push(x); };
    const candidates = [ast?.project, ast?.Program, ast?.File, ast?.program, ast].filter(Boolean);

    for (const node of candidates) {
        const maybeDefs = Array.isArray(node?.defs) ? node.defs : null;
        if (maybeDefs) { pushObjs(maybeDefs); break; }
        if (Array.isArray(node?.screens))   pushObjs(node.screens);
        if (Array.isArray(node?.templates)) pushObjs(node.templates);
        if (Array.isArray(node?.components))pushObjs(node.components);
        if (Array.isArray(node?.data))      pushObjs(node.data);
        if (Array.isArray(node?.i18n))      pushObjs(node.i18n);
        if (Array.isArray(node?.ab))        pushObjs(node.ab);
        if (Array.isArray(node?.items))     pushObjs(node.items);
        if (Array.isArray(node?.body))      pushObjs(node.body);
    }
    if (buckets.length) { v("normalize: buckets from container → defs:", buckets.length); return { type: "project", defs: buckets }; }

    const deep = pluckDefsDeep(ast);
    if (deep.length) { v("normalize: deep-scan found defs:", deep.length, namesOfDefs(deep)); return { type: "project", defs: deep }; }

    v("normalize: fallback → empty project");
    return { type: "project", defs: [] };
}

function pluckDefsDeep(ast) {
    const out = [];
    const allow = new Set(["screen","template","data","i18n","ab","import","export_template","export_block"]);
    const stack = [{ node: ast, parent: null }];
    while (stack.length) {
        const { node } = stack.pop();
        if (!node || typeof node !== "object") continue;
        const t = typeof node.type === "string" ? node.type.toLowerCase() : null;
        if (t && allow.has(t)) {
            if (
                (t === "screen"   && hasNonEmpty(node, "name")) ||
                (t === "template" && hasNonEmpty(node, "name")) ||
                (t === "data"     && hasNonEmpty(node, "name")) ||
                (t === "ab"       && hasNonEmpty(node, "name")) ||
                (t === "i18n"     && (hasNonEmpty(node, "locale") || hasNonEmpty(node, "lang"))) ||
                (t === "import"   && (hasNonEmpty(node, "path") || hasNonEmpty(node, "value") || hasNonEmpty(node, "from") || hasNonEmpty(node, "file"))) ||
                (t === "export_template" || t === "export_block")
            ) {
                out.push(node);
                continue;
            }
        }
        for (const k of Object.keys(node)) {
            const v = node[k];
            if (Array.isArray(v)) for (let i = v.length - 1; i >= 0; i--) stack.push({ node: v[i], parent: node });
            else if (v && typeof v === "object") stack.push({ node: v, parent: node });
        }
    }
    return out;
}

function hasNonEmpty(obj, key) { const v = obj && obj[key]; return v !== undefined && v !== null && String(v).length > 0; }
function namesOfDefs(defs) { return defs.map(d => `${(d?.type||"").toLowerCase()}:${d?.name||d?.locale||d?.lang||d?.path||d?.from||d?.file||d?.value||"?"}`).slice(0, 10); }

function collectImports(projectAst, file, src, v) {
    const out = new Set();
    for (const d of projectAst.defs || []) {
        const t = (d?.type || "").toLowerCase();
        if (t === "import") {
            const p = d.path ?? d.value ?? d.file ?? d.from ?? null;
            if (p) out.add(String(p));
        }
        if (t === "imports" && Array.isArray(d.items)) {
            for (const it of d.items) {
                const p = it?.path ?? it?.value ?? it?.file ?? it?.from ?? null;
                if (p) out.add(String(p));
            }
        }
    }
    if (out.size === 0 && typeof src === "string") {
        const re = /^\s*import(?:\s+[^'"]+)?\s+["']([^"']+)["']/gm;
        let m; while ((m = re.exec(src))) out.add(m[1]);
    }
    const list = [...out];
    v("imports found:", list.length, list.length ? list : "");
    return list;
}

function summarizeAst(ast) {
    if (ast == null) return { type: typeof ast };
    if (Array.isArray(ast)) return { type: "array", length: ast.length, sampleType: typeof ast[0] };
    if (typeof ast !== "object") return { type: typeof ast };
    const keys = Object.keys(ast);
    const top = keys.slice(0, 12);
    const shapes = {};
    for (const k of top) {
        const v = ast[k];
        shapes[k] = Array.isArray(v) ? `array(${v.length})` : (v && typeof v === "object" ? "object" : typeof v);
    }
    return { type: "object", keys: keys.length, topKeys: shapes };
}

function stableStringify(obj) { return JSON.stringify(obj, replacerSorted, 2); }
function replacerSorted(key, value) {
    if (value && typeof value === "object" && !Array.isArray(value)) {
        const ordered = {}; for (const k of Object.keys(value).sort()) ordered[k] = value[k]; return ordered;
    }
    return value;
}
