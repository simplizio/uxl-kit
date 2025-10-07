export function resolveRefs(indexed) {
    const dataNames = new Set([...indexed.data.keys()]);

    // склеиваем "base.path" + ".rest"
    const rebaseRef = (baseRef, restPath) => {
        const base = typeof baseRef === "string" ? baseRef : (baseRef?.ref || "");
        if (!restPath) return { ref: base };
        // убираем возможную начальную точку у rest (".title" → "title")
        const cleanRest = restPath.replace(/^\./, "");
        return { ref: base ? `${base}.${cleanRest}` : cleanRest };
    };

    function annotate(node, localsSet = new Set(), aliases = {}) {
        if (!node || typeof node !== "object") return node;
        if (Array.isArray(node)) return node.map(n => annotate(n, localsSet, aliases));

        // Обработка scope: добавляем алиасы (locals) в текущую среду
        if (node.type === "scope") {
            const nextAliases = { ...aliases };
            const ls = node.locals || {};
            for (const k of Object.keys(ls)) {
                if (typeof ls[k] === "string") nextAliases[k] = { ref: ls[k] };
                else if (ls[k] && typeof ls[k] === "object" && typeof ls[k].ref === "string") nextAliases[k] = { ref: ls[k].ref };
            }
            const wrapped = { ...node, items: annotate(node.items || [], localsSet, nextAliases) };
            // сам scope в IR не нужен — вернём только его детей
            return wrapped.items;
        }

        // Захват локальных id из component.cid → локальный домен
        let nextLocals = localsSet;
        if (node.type === "component" && typeof node.cid === "string" && node.cid) {
            nextLocals = new Set(localsSet);
            nextLocals.add(node.cid);
        }

        // {ref:"..."} → __target и/или алиас-ребейс
        if (node.ref && typeof node.ref === "string") {
            const full = node.ref;
            const [head, rest] = splitHead(full); // "product.title" → "product", ".title"
            // 1) алиас из include with:
            if (aliases[head]) {
                const rebased = rebaseRef(aliases[head], rest);
                const target = detectTarget(rebased.ref, dataNames);
                return { ...rebased, __target: target };
            }
            // 2) локальные домены по cid:
            if (nextLocals.has(head)) {
                return { ...node, __target: { kind: "local", scope: "cid", name: head } };
            }
            // 3) data / i18n / unknown
            const target = detectTarget(full, dataNames);
            return { ...node, __target: target };
        }

        // Обход полей
        const out = {};
        for (const k of Object.keys(node)) {
            out[k] = annotate(node[k], nextLocals, aliases);
        }
        return out;
    }

    // utility: распил "a.b.c" → ["a", ".b.c"]
    function splitHead(path) {
        const m = /^([^\.\[]+)(.*)$/.exec(path);
        if (!m) return [path, ""];
        return [m[1], m[2] || ""];
    }

    function detectTarget(refStr, dataNamesSet) {
        const head = refStr.split(/[.\[]/, 1)[0];
        if (dataNamesSet.has(head)) return { kind: "data", name: head };
        if (head === "i18n") return { kind: "i18n", name: "i18n" };
        return { kind: "unknown", name: head };
    }

    // применяем к шаблонам/экранам
    const res = {
        ...indexed,
        templates: new Map(),
        screens: new Map(),
    };
    for (const [name, tpl] of indexed.templates.entries()) res.templates.set(name, annotate(tpl));
    for (const [name, scr] of indexed.screens.entries())  res.screens.set(name, annotate(scr));
    return res;
}
