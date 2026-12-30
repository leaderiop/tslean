import { spawnSync } from "node:child_process"
import { qadiInputs } from "../lib/qadi-snapshot.mjs"

export const title = "legacy extraction and emission determinism"

/** What the result depends on (scripts/lib/step-record.mjs), from the trace of a run: the old front end in `src`, the programs it extracts, the
 * census of qadi, and qadi itself. No package of the workspace. Throws under a variable that leads to files nobody declares. */
export function inputs({ root, env }) {
  if (env.EL_PARSER !== undefined) throw new Error("EL_PARSER is set")
  if (env.QADI_SRC !== undefined) throw new Error("QADI_SRC is set")
  if (env.QADI_PIN !== undefined) throw new Error("QADI_PIN is set")
  const qadi = qadiInputs({ root, env })
  return {
    files: [
      "package.json",
      "src",
      "fixtures/apps",
      "node_modules/effect",
      "node_modules/typescript",
      ...["@typescript+*", "effect@*", "typescript@*"].map((name) => `node_modules/.pnpm/${name}`),
      "scripts/check-determinism.mjs",
      "scripts/qadi-census.mjs",
      "scripts/qadi-pin.json",
      "scripts/lib/check-pool.mjs",
      "scripts/lib/handed-over.mjs",
      "scripts/lib/qadi-snapshot.mjs",
      "scripts/lib/worker-result.mjs",
      ...qadi.files,
    ],
    optional: ["scripts", "scripts/lib", "fixtures"].flatMap((dir) => [`${dir}/package.json`, `${dir}/node_modules`]),
    tools: ["git"],
    values: qadi.values,
  }
}

export function run() {
  const result = spawnSync(process.execPath, ["scripts/check-determinism.mjs"], { stdio: "inherit" })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
