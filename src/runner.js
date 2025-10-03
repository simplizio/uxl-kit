import fs from "node:fs";
import path from "node:path";
import { loadProject } from "./project.js";
import { transpile } from "uxl-core";

export function buildProject({ cwd, config }) {
    const entry = path.resolve(cwd, config.entry || "uxl/main.uxl");
    const outDir = path.resolve(cwd, config.outDir || "dist");
    const emit = config.emit || ["contract"];

    const ast = loadProject(entry);
    const contract = transpile(ast);

    fs.mkdirSync(outDir, { recursive: true });
    if (emit.includes("ast")) fs.writeFileSync(path.join(outDir, "ast.json"), JSON.stringify(ast, null, 2));
    if (emit.includes("contract")) fs.writeFileSync(path.join(outDir, "contract.json"), JSON.stringify(contract, null, 2));
    return { outDir, ast, contract };
}
