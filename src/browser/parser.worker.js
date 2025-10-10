import { parse as parseCore } from "uxl-core";

self.onmessage = (e) => {
    const { files, entry } = e.data || {};
    try {
        const res = parseCore({ files, entry });
        self.postMessage({ ok: true, ...res });
    } catch (err) {
        self.postMessage({ ok: false, error: String(err?.message || err) });
    }
};
