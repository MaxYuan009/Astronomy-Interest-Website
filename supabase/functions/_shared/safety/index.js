// One entry point for checking a whole creation before it is saved or shared.
// The browser calls this for instant, friendly feedback; the server calls the same code again before storing,
// because anything running in a browser can be bypassed.
import { validateCreation } from "./validate.js";
import { checkText } from "./text-filter.js";
import { checkConstellation } from "./shape-check.js";

export { checkText } from "./text-filter.js";
export { checkConstellation } from "./shape-check.js";
export { validateCreation, PALETTE, GALAXY_TYPES, GALAXY_TINTS } from "./validate.js";

const FIELD_LABEL = { title: "Name", latin: "Latin name", myth: "Myth", shape: "Drawing" };

/**
 * @typedef {{ kind: string, title: string, latin: string, myth: string, data: any, remixOf: string | null }} Creation
 * @param {any} input
 * @returns {{ ok: boolean, value: Creation, blocked: {field: string, why: string, match?: string}[], flags: {field: string, why: string, level?: string}[] }}
 */
export function moderateCreation(input) {
  const v = validateCreation(input);
  const blocked = v.errors.map((why) => ({ field: "format", why }));
  const flags = [];
  const textFields = [["title", "title"], ["latin", "latin"], ["myth", "myth"]];
  for (const [field, kind] of textFields) {
    const r = checkText(v.value[field] || "", kind);
    v.value[field] = r.text;
    r.blocked.forEach((b) => blocked.push({ field, ...b }));
    r.flags.forEach((f) => flags.push({ field, ...f }));
  }
  if (v.value.kind === "system" && v.value.data) {
    v.value.data.planets.forEach((p, k) => {
      const r = checkText(p.name || "", "title");
      p.name = r.text;
      r.blocked.forEach((b) => blocked.push({ field: `planet ${k + 1} name`, ...b }));
      r.flags.forEach((f) => flags.push({ field: `planet ${k + 1} name`, ...f }));
    });
  }
  if (v.value.kind === "constellation" && v.ok) {
    const r = checkConstellation(v.value.data);
    r.blocked.forEach((b) => blocked.push({ field: "shape", ...b }));
    r.flags.forEach((f) => flags.push({ field: "shape", ...f }));
  }
  return { ok: blocked.length === 0, value: v.value, blocked, flags };
}

export const describe = (item) => `${FIELD_LABEL[item.field] || item.field[0].toUpperCase() + item.field.slice(1)} ${item.why}${item.match ? ` (“${item.match}”)` : ""}`;
