/**
 * opts:
 *  - strictUnknownRef: boolean (default true) — неизвестные домены → errors, иначе warnings
 *  - allowI18nDomain: boolean (default true) — i18n.* не считается ошибкой
 */
export function validate(project, opts = {}) {
    const strictUnknownRef = opts.strictUnknownRef !== false;
    const allowI18nDomain = opts.allowI18nDomain !== false;

    const dataNames = new Set([...project.data.keys()]);
    const errors = [];
    const warnings = [];

    const addErr = (m) => errors.push(m);
    const addWarn = (m) => warnings.push(m);

    function walk(node, ctx = [], locals = new Set()) {
        if (!node || typeof node !== "object") return;
        if (Array.isArray(node)) return node.forEach((n, i) => walk(n, ctx.concat(`[${i}]`), locals));

        // расширяем локальные домены по component.cid
        let nextLocals = locals;
        if (node.type === "component" && typeof node.cid === "string" && node.cid) {
            nextLocals = new Set(locals);
            nextLocals.add(node.cid);
        }

        // Проверка ref
        if (node.ref && typeof node.ref === "string") {
            const [head] = node.ref.split(/[.\[]/);
            const isLocal = nextLocals.has(head);
            const isData  = dataNames.has(head);
            const isI18n  = head === "i18n";

            if (isI18n && allowI18nDomain) {
                // ок
            } else if (!isLocal && !isData) {
                const msg = `Unknown data domain "${head}" at ${ctx.join("") || "<root>"} (ref: ${node.ref})`;
                strictUnknownRef ? addErr(msg) : addWarn(msg);
            }
        }

        // navigate.to
        if (node.navigate && node.navigate.to) {
            const to = node.navigate.to;
            if (!project.screens.has(to)) addErr(`navigate.to → screen "${to}" not found`);
        }

        for (const k of Object.keys(node)) walk(node[k], ctx.concat(`.${k}`), nextLocals);
    }

    for (const [, tpl] of project.templates) walk(tpl, [`template`]);
    for (const [, scr] of project.screens)  walk(scr,  [`screen`]);

    return { warnings, errors };
}
