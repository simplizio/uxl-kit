import { parse as parseCore } from "uxl-core"; // для inline-фоллбэка

export function createParserClient({ workerFactory, inline = false } = {}) {
    if (inline || typeof Worker === "undefined") {
        return {
            async parse(files, entry) { return parseCore({ files, entry }); },
            dispose() {}
        };
    }

    const worker = workerFactory();
    let seq = 0;
    const pending = new Map();

    function onMessage(ev) {
        const { id, ok, error, ...rest } = ev.data || {};
        const p = pending.get(id);
        if (!p) return;
        pending.delete(id);
        ok ? p.resolve(rest) : p.reject(new Error(error || "Parse error"));
    }
    worker.addEventListener("message", onMessage);

    function parse(files, entry) {
        return new Promise((resolve, reject) => {
            const id = ++seq;
            pending.set(id, { resolve, reject });
            worker.postMessage({ id, cmd: "parse", files, entry });
        });
    }

    function dispose() {
        try { worker.terminate?.(); } catch {}
        worker.removeEventListener?.("message", onMessage);
        pending.forEach(({ reject }) => reject(new Error("Parser client disposed")));
        pending.clear();
    }

    return { parse, dispose };
}
