import fs from "node:fs";
import path from "node:path";
import { parse } from "uxl-core";

export function loadProject(entryAbs) {
    const visited = new Set();
    const queue = [entryAbs];
    const merged = { type: "project", defs: [] };

    while (queue.length) {
        const file = queue.shift();
        if (visited.has(file)) continue;
        visited.add(file);

        const src = fs.readFileSync(file, "utf8");
        const ast = parse(src);

        const imports = [];
        for (const d of ast.defs || []) {
            if (d?.type === "import") {
                const p = d.path.replace(/^["']|["']$/g, "");
                const t = path.resolve(path.dirname(file), path.extname(p) ? p : p + ".uxl");
                if (!fs.existsSync(t)) throw new Error(`IMPORT not found: ${t}`);
                imports.push(t);
            }
        }
        merged.defs.push(...(ast.defs || []));
        queue.push(...imports);
    }
    return merged;
}
