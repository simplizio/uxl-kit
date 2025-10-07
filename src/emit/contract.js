export function emitContract(ir) {
    return {
        type: "contract",
        version: "0.2.0",
        screens: ir.screens,
        templates: ir.templates,
        data: ir.data,
        i18n: ir.i18n,
        ab: ir.ab,
    };
}
