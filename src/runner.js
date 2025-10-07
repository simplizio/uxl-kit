import fs from "node:fs";
import path from "node:path";
import { loadProject } from "./project.js";
import { indexDefs } from "./linker/indexDefs.js";
import { expandIncludes } from "./linker/expandIncludes.js";
import { resolveRefs } from "./linker/resolveRefs.js";
import { mergeI18n } from "./linker/mergeI18n.js";
import { validate } from "./linker/validate.js";
import { toIR } from "./linker/toIR.js";
import { emitContract } from "./emit/contract.js";
import { checkProjectIR } from "./linker/checkProjectIR.js"; // опционально

export function buildProject({ cwd, config }) {
    const entry = path.resolve(cwd, config.entry || "uxl/main.uxl");
    const outDir = path.resolve(cwd, config.outDir || "dist");
    const emit = config.emit || ["contract"];
    const verbose = !!config.verbose || process.env.UXL_VERBOSE === "1";
    const devMode = process.env.NODE_ENV === "development";
    const t0 = Date.now();
    const v = (...m) => { if (verbose) console.log("[uxl][build]", ...m); };

    // Где писать дебаг-дампы raw AST (НЕ в outDir!)
    const debugRawDir = (verbose && config.debugDumps !== false)
        ? path.resolve(cwd, config.debugDir || ".uxl-debug/raw")
        : null;

    v("start", {
        entry, outDir,
        emit: emit.join(","),
        strictRefs: config.strictRefs !== false,
        allowI18nRefs: config.allowI18nRefs !== false,
        debugRawDir: debugRawDir || "(disabled)"
    });

    // 1) загрузка (дампы уходят в debugRawDir)
    const ast = loadProject(entry, { verbose, debugRawDir });
    v("loaded project defs:", (ast.defs || []).length);

    // 2) индексация
    const idx = indexDefs(ast);
    v("indexed:", {
        data: idx.data.size,
        templates: idx.templates.size,
        screens: idx.screens.size,
        ab: idx.ab.size,
        i18nLocales: idx.i18n.size
    });

    // 3) раскрутка include
    const noIncludes = expandIncludes(idx);
    v("includes expanded");

    // 4) i18n
    const withI18n = mergeI18n(noIncludes);
    let i18nKeys = 0;
    for (const [, dict] of withI18n.i18n) i18nKeys += Object.keys(dict).length;
    v("i18n merged:", { locales: withI18n.i18n.size, keys: i18nKeys });

    // 5) refs
    const withRefs = resolveRefs(withI18n);
    v("refs resolved (basic)");

    // 6) validate (даёт и warnings, и errors)
    const { warnings, errors } = validate(withRefs, {
        strictUnknownRef: config.strictRefs !== false,
        allowI18nDomain: config.allowI18nRefs !== false,
    });

    if (warnings.length) {
        v("warnings:", "\n" + warnings.map(w => " - " + w).join("\n"));
    }
    if (errors.length) {
        v("validation FAILED with", errors.length, "error(s)");
        const e = new Error("Validation errors:\n" + errors.map(s => " - " + s).join("\n"));
        e.name = "UXLValidationError";
        throw e; // НИЧЕГО не пишем в outDir — выходим
    }
    v("validation OK");

    // 7) IR
    const ir = toIR(withRefs);
    v("IR stats:", {
        screens: Object.keys(ir.screens || {}).length,
        templates: Object.keys(ir.templates || {}).length,
        data: Object.keys(ir.data || {}).length,
        ab: Object.keys(ir.ab || {}).length
    });

    // dev check
    if (devMode && emit.includes("ir") && typeof checkProjectIR === "function") {
        const errs = checkProjectIR(ir);
        if (errs.length) {
            const msg = "ProjectIR validation failed:\n" + errs.map(e => " - " + e).join("\n");
            const err = new Error(msg);
            err.name = "UXLProjectIRValidationError";
            throw err;
        }
        v("IR schema check passed (dev)");
    }

    // 8) emit (создаём outDir только сейчас, после валидации)
    fs.mkdirSync(outDir, { recursive: true });
    if (emit.includes("ast")) fs.writeFileSync(path.join(outDir, "ast.json"), JSON.stringify(ast, null, 2));
    if (emit.includes("ir"))  fs.writeFileSync(path.join(outDir, "ir.json"),  JSON.stringify(ir,  null, 2));
    if (emit.includes("contract")) {
        const contract = emitContract(ir);
        fs.writeFileSync(path.join(outDir, "contract.json"), JSON.stringify(contract, null, 2));
    }
    if (emit.includes("manifest")) {
        fs.writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify(ir.manifest || {}, null, 2));
    }
    if (emit.includes("i18n")) {
        const i18nDir = path.join(outDir, "i18n");
        fs.mkdirSync(i18nDir, { recursive: true });
        for (const loc of Object.keys(ir.i18n || {})) {
            fs.writeFileSync(path.join(i18nDir, `${loc}.json`), JSON.stringify(ir.i18n[loc], null, 2));
        }
    }

    v("done in", `${Date.now() - t0}ms`);
    return { outDir, ast, ir };
}
