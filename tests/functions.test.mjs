// The Edge Functions must run exactly the same safety code as the browser.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { SHARED } from "../tools/sync_shared.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
test("supabase/functions/_shared is in sync with js/ (run `npm run sync:functions`)", () => {
  for (const [from, to] of SHARED) {
    assert.ok(fs.existsSync(path.join(root, to)), `${to} missing`);
    assert.equal(fs.readFileSync(path.join(root, to), "utf8"), fs.readFileSync(path.join(root, from), "utf8"), `${to} is out of date`);
  }
});
