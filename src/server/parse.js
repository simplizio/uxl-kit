import { parse as parseCore } from "uxl-core";
export function parseOnServer({ files, entry }) {
    return parseCore({ files, entry });
}
