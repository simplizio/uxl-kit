export function mergeI18n(indexed, { allowI18nOverride = false } = {}) {
    const i18nMerged = new Map();
    for (const [locale, entries] of indexed.i18n.entries()) {
        const obj = {};
        for (const e of entries || []) {
            if (!allowI18nOverride && obj[e.key] !== undefined) {
                throw new Error(`Duplicate i18n key "${e.key}" for locale "${locale}"`);
            }
            obj[e.key] = String(e.value);
        }
        i18nMerged.set(locale, obj);
    }
    return { ...indexed, i18n: i18nMerged };
}
