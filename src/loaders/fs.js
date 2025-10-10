import fs from "node:fs/promises";
import path from "node:path";

export async function fromFs({ root, exts = [".uxl"] }) {
    const files = {};
    async function walk(dir) {
        const ents = await fs.readdir(dir, { withFileTypes: true });
        for (const it of ents) {
            const p = path.join(dir, it.name);
            if (it.isDirectory()) await walk(p);
            else if (exts.includes(path.extname(it.name))) {
                const rel = path.relative(root, p).replace(/\\/g, "/");
                files[rel] = await fs.readFile(p, "utf8");
            }
        }
    }
    await walk(root);
    return files;
}
