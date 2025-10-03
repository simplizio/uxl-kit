#!/usr/bin/env node
// src/cli.js — минималистичный раннер для UXL-проектов.
// Команды:
//   uxl build [--entry uxl/main.uxl] [--outDir dist] [--emit contract,ast] [--baseIndent 2] [--tabWidth 4] [--strictIndent]
//   uxl tokens [FILE]           → вывести поток токенов лексера для файла (без импорт-резолвинга)
//   uxl ast [FILE]              → распарсить один файл в AST (без импорт-резолвинга)
//
// Флаги CLI перекрывают значения из uxl.config.json (если он есть).

import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { buildProject } from "./runner.js";
import { parse, makeLexer } from "uxl-core";

function printHelp() {
    console.log(`UXL Kit

Usage:
  uxl build   [--entry uxl/main.uxl] [--outDir dist] [--emit contract,ast] [--baseIndent 2] [--tabWidth 4] [--strictIndent]
  uxl tokens  [FILE]
  uxl ast     [FILE]
  uxl --help

Flags:
  --entry <path>        Точка входа (по умолчанию: uxl/main.uxl)
  --outDir <path>       Директория вывода (по умолчанию: dist)
  --emit <list>         Список артефактов через запятую: contract,ast (по умолчанию: contract)
  --baseIndent <n>      Шаг отступа в пробелах (по умолчанию: 2)
  --tabWidth  <n>       Ширина таба в пробелах (по умолчанию: 4)
  --strictIndent        Требовать кратность baseIndent

Примеры:
  uxl build
  uxl build --emit contract,ast
  uxl tokens uxl/main.uxl
  uxl ast uxl/cart.uxl
`);
}

function loadConfig(cwd) {
    const cfgPath = path.join(cwd, "uxl.config.json");
    if (!fs.existsSync(cfgPath)) return {};
    try {
        const raw = fs.readFileSync(cfgPath, "utf8");
        return JSON.parse(raw);
    } catch (e) {
        throw new Error(`Invalid uxl.config.json: ${e.message}`);
    }
}

function parseArgv(argv) {
    const args = argv.slice(2);
    const cmd = args[0] || "build";
    const rest = args.slice(1);
    const opts = {};
    for (let i = 0; i < rest.length; i++) {
        const a = rest[i];
        if (a === "--entry") opts.entry = rest[++i];
        else if (a === "--outDir") opts.outDir = rest[++i];
        else if (a === "--emit") opts.emit = (rest[++i] || "").split(",").map(s => s.trim()).filter(Boolean);
        else if (a === "--baseIndent") opts.baseIndent = Number(rest[++i]);
        else if (a === "--tabWidth") opts.tabWidth = Number(rest[++i]);
        else if (a === "--strictIndent") opts.strictIndent = true;
        else if (a === "--trace") opts.trace = true;
        else if (a === "--help" || a === "-h") opts.help = true;
        else {
            // это positional аргумент для tokens/ast (путь к файлу)
            if (!opts._) opts._ = [];
            opts._.push(a);
        }
    }
    return { cmd, opts };
}

function mergeConfig(base, over) {
    const out = { ...base };
    for (const k of Object.keys(over)) {
        if (over[k] !== undefined) out[k] = over[k];
    }
    return out;
}

function getFileArg(cwd, cfg, opts) {
    const positional = (opts._ && opts._[0]) || null;
    const file = positional || cfg.entry || "uxl/main.uxl";
    return path.resolve(cwd, file);
}


function showLineWithCodes(s) {
    let out = '';
    for (const ch of s) {
        const code = ch.codePointAt(0).toString(16).padStart(4, '0');
        const vis = ch === '\t' ? '\\t' : ch === '\r' ? '\\r' : ch === '\n' ? '\\n' : /[ -~]/.test(ch) ? ch : '·';
        out += `${vis}{U+${code}}`;
    }
    return out;
}

async function main() {
    const cwd = process.cwd();
    const { cmd, opts } = parseArgv(process.argv);

    if (opts.help || cmd === "help" || cmd === "--help" || cmd === "-h") {
        printHelp();
        return;
    }

    const cfg = loadConfig(cwd);
    const config = mergeConfig(cfg, opts);

    if (cmd === "tokens") {
        const file = getFileArg(cwd, config, opts);
        if (!fs.existsSync(file)) {
            console.error(`No such file: ${path.relative(cwd, file)}`);
            process.exit(1);
        }
        const src = fs.readFileSync(file, "utf8");
        const lexer = makeLexer({
            tabWidth: typeof config.tabWidth === "number" ? config.tabWidth : 4,
            baseIndent: typeof config.baseIndent === "number" ? config.baseIndent : 2,
            strictIndent: !!config.strictIndent,
        });
        if (typeof lexer.has !== "function") lexer.has = () => true;

        lexer.reset(src);
        const out = [];
        for (;;) {
            const t = lexer.next();
            if (!t) break;
            // value может быть длинным — ограничим его для вывода
            const val = typeof t.value === "string" && t.value.length > 100 ? t.value.slice(0, 100) + "…" : t.value;
            out.push({ type: t.type, value: val, line: t.line, col: t.col });
        }
        console.log(JSON.stringify(out, null, 2));
        return;
    }

    if (cmd === "ast") {
        const file = getFileArg(cwd, config, opts);
        if (!fs.existsSync(file)) {
            console.error(`No such file: ${path.relative(cwd, file)}`);
            process.exit(1);
        }
        const src = fs.readFileSync(file, "utf8");
        // const ast = parse(src); // AST одного файла, без импорт-резолвинга
        // const ast = parse(src, { trace }); // проброс флага trace в uxl-core
        const ast = parse(src, { trace: !!opts.trace || !!process.env.UXL_TRACE });
        console.log(JSON.stringify(ast, null, 2));
        return;
    }

    if (cmd === "build") {
        // buildProject сам резолвит IMPORT’ы, транcпилирует и пишет dist/*
        const { outDir } = buildProject({ cwd, config });
        console.log(`UXL build done → ${path.relative(cwd, outDir) || outDir}`);
        return;
    }

    if (cmd === "inspect") {
        const file = getFileArg(cwd, config, opts);
        const src = fs.readFileSync(file, "utf8");
        const lines = src.split(/\r?\n/);

        // было: Number((opts._ && opts._[0]) || 1) — это цепляло имя файла.
        const pos = opts._ || [];
        const from = Number(pos[1]) || 1;               // после файла идут цифры
        const to   = Number(pos[2]) || lines.length;

        for (let i = Math.max(1, from); i <= Math.min(lines.length, to); i++) {
            const raw = lines[i - 1] + "\n";
            console.log(String(i).padStart(4), showLineWithCodes(raw));
        }
        return;
    }

    console.error(`Unknown command: ${cmd}\n`);
    printHelp();
    process.exit(2);
}

main().catch(err => {
    // стараемся печатать полезную ошибку от лексера/парсера без лишнего шума
    if (err && err.name === "IndentationError") {
        console.error(`${err.name}: ${err.message}`);
    } else {
        console.error(err.stack || err.message || String(err));
    }
    process.exit(1);
});
