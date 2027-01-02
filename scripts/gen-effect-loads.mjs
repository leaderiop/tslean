/**
 * Writes what each file of the installed release of Effect loads (T-P6-876): packages/front/src/lower/effect-loads.json. An extraction takes it for a file with the same
 * text, and reads any other. packages/front/test/effect-loads.test.ts makes it again and compares.
 *
 *   node --experimental-strip-types scripts/gen-effect-loads.mjs
 */
import { readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { digestOf, saysOf } from "../packages/front/src/lower/loads-the-project.ts"

const ROOT = path.resolve(import.meta.dirname, "..")
export const TABLE = path.join(ROOT, "packages/front/src/lower/effect-loads.json")

/** The text of the table, a line for each file. */
export function tableOfEffect() {
  const dist = path.join(realpathSync(path.join(ROOT, "node_modules/effect")), "dist")
  const files = readdirSync(dist, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".js"))
  const lines = files.map((file) => readFileSync(path.join(dist, file), "utf8")).map((text) => `${JSON.stringify(digestOf(text))}: ${JSON.stringify(saysOf(text))}`)
  return `{\n${[...new Set(lines)].sort().join(",\n")}\n}\n`
}

if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(TABLE, tableOfEffect())
