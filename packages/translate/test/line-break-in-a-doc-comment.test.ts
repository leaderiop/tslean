import { readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { expect, it } from "vitest"
import { buildSourceMap, translate, verifySourceMap } from "../src/index.ts"
import { recordings } from "./support/recorded-tsir.ts"

/** T-P6-359: a line break in a tag, a tag field, a string member or a field name stood as it is in a doc comment, and each
 * declaration below was one line lower than its `leanLine`. */

const recorded = recordings(import.meta.url)
const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/translate/test/fixtures/line-break-in-a-doc-comment"

async function run() {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.status !== "extracted" && o.status !== "typeOnly")).toEqual([])
  const translation = translate(program.modules)
  const mod = program.modules[0]!
  const identity = translation.modules.get(mod.path)!
  return { translation, mod, identity, text: translation.files[identity.file]! }
}

it("every declaration, of the types and of the values, is declared on its leanLine", async () => {
  const { translation, text } = await run()
  const lines = text.split("\n")
  const all = [...translation.declarations.values()]
  expect(all.filter((d) => d.status === "refused")).toEqual([])
  expect(all.filter((d) => d.kind !== "type").map((d) => d.id.split("#")[1]).sort()).toEqual(["LAST", "belowField", "belowMembers", "belowTag", "belowTagField", "belowTypeof"])
  const wrong = all.filter((d) => !/^(?:def|abbrev|structure|inductive) /.test(lines[d.leanLine - 1]!) || (d.kind !== "type" && !lines[d.leanLine - 1]!.startsWith(`def ${d.id.split("#")[1]!} `)))
  expect(wrong.map((d) => `${d.id} at ${d.leanLine}: ${lines[d.leanLine - 1]}`)).toEqual([])
})

it("the source map agrees with the text, and no comment goes over its line", async () => {
  const { translation, mod, identity, text } = await run()
  const source = readFileSync(join(REPO, DIR, "input.ts"), "utf8")
  expect(verifySourceMap(buildSourceMap(translation, mod.path, { refused: [] }), { prefix: identity.lean, leanFile: text, readSource: (file) => (file === mod.path ? source : undefined) })).toEqual([])
  // The tag field is shown above the shared shape of the union, in a file of its own.
  const files = Object.values(translation.files).join("\n")
  const docs = files.split("\n").filter((line) => line.includes("/--"))
  expect(docs.filter((line) => !line.endsWith("-/"))).toEqual([])
  // Each kind of break is shown.
  for (const shown of ["a\\nb", "a\\rb", "a\\r\\nb", "k\\nd", "m\\nn", "m\\rn", "m\\r\\nn"]) expect(docs.some((line) => line.includes(shown)), shown).toBe(true)
  expect(files).not.toContain("\r")
})
