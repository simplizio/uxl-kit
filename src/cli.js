#!/usr/bin/env node
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";
import { buildProject } from "./runner.js";
import { parse as parseUx } from "uxl-core";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function help() {
    console.log(`
Usage:
  uxl build [--entry uxl/main.uxl] [--outDir dist]
             [--emit ast,ir,contract,manifest,i18n]
             [--cwd <dir>] [--verbose]
             [--strict-refs|--no-strict-refs]
             [--allow-i18n-refs|--no-allow-i18n-refs]
             [--debugDir .uxl-debug/raw] [--no-debug]

  uxl ast <file.uxl> [--trace] [--pretty 2] [--cwd <dir>] [--verbose] [--debugDir .uxl-debug/raw] [--no-debug]

Options:
  --entry                Entry file for build (default: uxl/main.uxl)
  --outDir               Output directory (default: dist)
  --emit                 Comma-separated emit list (default: contract)
  --cwd                  Working directory (default: process.cwd())
  --verbose              Verbose logs (or env UXL_VERBOSE=1)
  --strict-refs          Treat unknown ref domains as errors (default)
  --no-strict-refs       Demote unknown ref domains to warnings
  --allow-i18n-refs      Allow i18n.* in refs without data nodes (default)
  --no-allow-i18n-refs   Forbid i18n.* as ref domain
  --debugDir             Where to write raw AST dumps (default: ./.uxl-debug/raw)
  --no-debug             Disable raw AST dumps even with --verbose
  --trace                (ast) Pass {trace:true} to parser
  --pretty               (ast) JSON indentation (default: 2)
`);
}

function parseArgs(argv) {
    const args = {
        cmd: "build",
        emit: ["contract"],
        entry: "uxl/main.uxl",
        outDir: "dist",
        cwd: process.cwd(),
        astFile: null,
        trace: false,
        pretty: 2,
        verbose: process.env.UXL_VERBOSE === "1",
        strictRefs: true,
        allowI18nRefs: true,
        debugDir: null,      // если null — runner подставит ./.uxl-debug/raw
        debugDumps: true,
    };

    if (argv.length <= 2 || argv.includes("-h") || argv.includes("--help")) return { ...args, cmd: "help" };

    for (let i = 2; i < argv.length; i++) {
        const a = argv[i];

        // commands
        if (a === "build") { args.cmd = "build"; continue; }
        if (a === "ast") {
            args.cmd = "ast";
            const next = argv[i + 1];
            if (next && !next.startsWith("--")) { args.astFile = next; i++; }
            continue;
        }

        // flags
        if (a === "--emit")  { args.emit = argv[++i].split(",").map(s => s.trim()).filter(Boolean); continue; }
        if (a === "--entry") { args.entry = argv[++i]; continue; }
        if (a === "--outDir"){ args.outDir = argv[++i]; continue; }
        if (a === "--cwd")   { args.cwd = argv[++i]; continue; }
        if (a === "--trace") { args.trace = true; continue; }
        if (a === "--pretty"){ args.pretty = Number(argv[++i] ?? 2) || 2; continue; }
        if (a === "--verbose"){ args.verbose = true; continue; }

        if (a === "--strict-refs") { args.strictRefs = true; continue; }
        if (a === "--no-strict-refs") { args.strictRefs = false; continue; }
        if (a === "--allow-i18n-refs") { args.allowI18nRefs = true; continue; }
        if (a === "--no-allow-i18n-refs") { args.allowI18nRefs = false; continue; }
        if (a === "--debugDir") { args.debugDir = argv[++i]; continue; }
        if (a === "--no-debug") { args.debugDumps = false; continue; }

        // fallback: `uxl ast --trace file.uxl`
        if (args.cmd === "ast" && !a.startsWith("--") && !args.astFile) {
            args.astFile = a; continue;
        }
    }

    return args;
}

async function runBuild(args) {
    const { outDir } = buildProject({
        cwd: args.cwd,
        config: {
            entry: args.entry,
            outDir: args.outDir,
            emit: args.emit,
            verbose: args.verbose,
            strictRefs: args.strictRefs,
            allowI18nRefs: args.allowI18nRefs,
            debugDir: args.debugDir,
            debugDumps: args.debugDumps,
        }
    });
    console.log(`✔ build done → ${outDir}`);
}

async function runAst(args) {
    const v = (...m) => { if (args.verbose) console.log("[uxl][ast]", ...m); };
    if (!args.astFile) { console.error("Error: missing <file.uxl>\n"); help(); process.exit(2); }
    const abs = path.resolve(args.cwd, args.astFile);
    if (!fs.existsSync(abs)) { console.error(`Error: file not found: ${abs}`); process.exit(2); }
    const src = fs.readFileSync(abs, "utf8");
    v("parsing", abs, args.trace ? "(trace on)" : "");
    let ast;
    try { ast = parseUx(src, { file: abs, trace: !!args.trace }); }
    catch (e) { console.error("Parse error:\n" + (e?.stack || e)); process.exit(1); }

    if (args.verbose && args.debugDumps !== false) {
        const debugDir = path.resolve(args.cwd, args.debugDir || ".uxl-debug/raw");
        fs.mkdirSync(debugDir, { recursive: true });
        const base = path.basename(abs).replace(/\.[^.]+$/, "");
        fs.writeFileSync(path.join(debugDir, `${base}.raw.json`), JSON.stringify(ast, null, 2), "utf8");
        v("raw dump:", path.join(debugDir, `${base}.raw.json`));
    }

    v("parsed defs:", Array.isArray(ast?.defs) ? ast.defs.length : 0);
    const json = JSON.stringify(ast, null, args.pretty);
    process.stdout.write(json + "\n");
}

async function main() {
    const args = parseArgs(process.argv);
    if (args.cmd === "help") { help(); return; }
    try {
        if (args.cmd === "build") await runBuild(args);
        else if (args.cmd === "ast") await runAst(args);
        else { help(); process.exit(2); }
    } catch (e) { console.error(e?.stack || e); process.exit(1); }
}

if (import.meta.url === `file://${__filename}`) {
    if (!fs.existsSync(process.cwd())) process.chdir(__dirname);
    main();
}
