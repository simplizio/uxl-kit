export function checkProjectIR(ir) {
    const errors = [];
    if (!ir || ir.type !== "ProjectIR") errors.push('ir.type must be "ProjectIR"');
    if (ir.version !== "0.1.0") errors.push('ir.version must be "0.1.0"');
    if (!isObj(ir.data)) errors.push("ir.data must be an object");
    if (!isObj(ir.templates)) errors.push("ir.templates must be an object");
    if (!isObj(ir.screens)) errors.push("ir.screens must be an object");
    if (!isObj(ir.i18n)) errors.push("ir.i18n must be an object");
    if (!isObj(ir.ab)) errors.push("ir.ab must be an object");
    if (!isObj(ir.manifest) || !isObj(ir.manifest.symbols)) errors.push("ir.manifest.symbols must be an object");

    // точечно проверим парочку узлов
    for (const [name, t] of Object.entries(ir.templates || {})) {
        if (t.type !== "template") errors.push(`template "${name}" → type must be "template"`);
        if (!Array.isArray(t.items)) errors.push(`template "${name}" → items must be array`);
    }
    for (const [name, s] of Object.entries(ir.screens || {})) {
        if (s.type !== "screen") errors.push(`screen "${name}" → type must be "screen"`);
        if (!Array.isArray(s.items)) errors.push(`screen "${name}" → items must be array`);
    }

    return errors;
}

function isObj(x) { return !!x && typeof x === "object" && !Array.isArray(x); }
