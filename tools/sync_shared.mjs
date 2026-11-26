// Copies the browser's safety checks and name generators into supabase/functions/_shared so the server runs the
// exact same code. Run after editing js/safety/*, js/forum/words.js or js/vendor/obscenity.mjs:  npm run sync:functions
// (tests/functions.test.mjs fails if the copies are out of date.)
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
export const SHARED = [
  ["js/safety/index.js", "supabase/functions/_shared/safety/index.js"],
  ["js/safety/text-filter.js", "supabase/functions/_shared/safety/text-filter.js"],
  ["js/safety/shape-check.js", "supabase/functions/_shared/safety/shape-check.js"],
  ["js/safety/validate.js", "supabase/functions/_shared/safety/validate.js"],
  ["js/safety/allowlist.js", "supabase/functions/_shared/safety/allowlist.js"],
  ["js/vendor/obscenity.mjs", "supabase/functions/_shared/vendor/obscenity.mjs"],
  ["js/vendor/LICENSE-obscenity.txt", "supabase/functions/_shared/vendor/LICENSE-obscenity.txt"],
  ["js/forum/words.js", "supabase/functions/_shared/words.js"],
];
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [from, to] of SHARED) {
    fs.mkdirSync(path.dirname(path.join(root, to)), { recursive: true });
    fs.copyFileSync(path.join(root, from), path.join(root, to));
  }
  console.log(`copied ${SHARED.length} shared files into supabase/functions/_shared`);
}
