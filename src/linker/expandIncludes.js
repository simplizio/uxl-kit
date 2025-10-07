export function expandIncludes(indexed) {
    const templates = indexed.templates;
    const clone = (x) => JSON.parse(JSON.stringify(x));

    function normalizeLocals(locals) {
        if (!locals || typeof locals !== "object") return {};
        const out = {};
        const REF_RE = /^[A-Za-z_]\w*(?:\.(?:[A-Za-z_]\w*|\$item)|\[\d+\])*$/; // простая проверка "a.b[0].c"

        for (const k of Object.keys(locals)) {
            const v = locals[k];

            if (v && typeof v === "object" && typeof v.ref === "string") {
                // явная форма { ref: "a.b" } — оставляем как есть
                out[k] = { ref: v.ref };

            } else if (typeof v === "string" && REF_RE.test(v)) {
                // БЕЗ скобок: product: cart.items[0] → { ref:"cart.items[0]" }
                out[k] = { ref: v };

            } else {
                // всё остальное считаем литералом: числа, булевы, строки-не-ключпути и т.п.
                out[k] = { value: v };
            }
        }
        return out;
    }

    function expandList(items, stack) {
        const out = [];
        for (const it of items || []) {
            if (it?.type === "include") {
                const ref = String(it.ref);
                const key = `include:${ref}`;
                if (stack.includes(key)) {
                    throw new Error(`Include cycle detected: ${[...stack, key].join(" -> ")}`);
                }
                if (!templates.has(ref)) {
                    throw new Error(`Unknown include "${ref}" (expected template name)`);
                }
                const tpl = templates.get(ref);
                const expanded = expandList(clone(tpl.items || []), [...stack, key]);
                const locals = normalizeLocals(it.locals || it.with || it.args);
                if (Object.keys(locals).length) {
                    // Оборачиваем в скоуп, чтобы resolveRefs видел алиасы
                    out.push({ type: "scope", locals, items: expanded });
                } else {
                    out.push(...expanded);
                }
                continue;
            }

            // углубление
            const copy = clone(it);
            if (copy.type === "area" && copy.items) copy.items = expandList(copy.items, stack);
            if (copy.type === "component" && copy.items) copy.items = expandList(copy.items, stack);
            if (copy.type === "ab" && copy.variants) {
                copy.variants = (copy.variants || []).map(v => ({ ...v, items: expandList(v.items || [], stack) }));
            }
            if (copy.kind === "when" && copy.items) copy.items = expandList(copy.items, stack);
            out.push(copy);
        }
        return out;
    }

    const res = {
        ...indexed,
        templates: new Map(indexed.templates),
        screens: new Map(indexed.screens),
    };

    for (const [name, tpl] of res.templates.entries()) {
        res.templates.set(name, { ...tpl, items: expandList(tpl.items || [], [`template:${name}`]) });
    }
    for (const [name, scr] of res.screens.entries()) {
        res.screens.set(name, { ...scr, items: expandList(scr.items || [], [`screen:${name}`]) });
    }
    return res;
}
