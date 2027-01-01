import { readdirSync, readFileSync, realpathSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { digestOf, saysOf } from "../../src/lower/loads-the-project.ts"

export const REPO = fileURLToPath(new URL("../../../../", import.meta.url))

/** What each file of the installed release of Effect loads (T-P6-876): an extraction takes it for a file with the same text, and reads any other.
 * `scripts/gen-effect-loads.mjs` writes it, and `../effect-loads.test.ts` compares it. */
export const TABLE = "packages/front/src/lower/effect-loads.json"

const codeIn = (folder: string): readonly string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const place = path.join(folder, entry.name)
    return entry.isDirectory() ? codeIn(place) : entry.name.endsWith(".js") ? [readFileSync(place, "utf8")] : []
  })

/** The text of the table, a line for each file. */
export function tableOfEffect(): string {
  const texts = codeIn(path.join(realpathSync(path.join(REPO, "node_modules/effect")), "dist"))
  const lines = texts.map((text) => {
    const said = saysOf(text)
    return `${JSON.stringify(digestOf(text))}: ${JSON.stringify({ ...said, waitsAt: said.waitsAt() })}`
  })
  return `{\n${[...new Set(lines)].sort().join(",\n")}\n}\n`
}
