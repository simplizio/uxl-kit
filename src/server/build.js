import { parse as parseCore, transpile, validate } from "uxl-core";

// базовый build: parse → (validate) → transpile → IR/contract
export function buildOnServer({ files, entry }) {
    const { ast, errors, index } = parseCore({ files, entry });
    if (errors?.length) return { ast, errors, index };

    const contract = transpile ? transpile(ast) : { ast };
    // TODO: здесь позже: нормализация в таблицы, артефакты, manifest/i18n
    if (validate) {
        const v = validate(contract);
        if (v?.errors?.length) return { ast, errors: v.errors, index, contract };
    }
    return { ast, errors: [], index, contract };
}
