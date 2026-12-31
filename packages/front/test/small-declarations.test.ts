import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { extractCached } from "./support/extract-cache.ts"

/** T-P6-325: five declarations that were refused although they do no harm, and beside each the neighbour that has to stay refused. The values of Node are
 * compared in packages/translate/test/small-declarations.test.ts, and the names of files in packages/translate/test/layout-problems.test.ts. */

const REPO = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/small-declarations"

const outcomesOf = async (dir: string, file: string): Promise<Readonly<Record<string, string>>> => {
  const { outcomes } = await extractCached(`${dir}/tsconfig.json`, REPO)
  const rows = outcomes.filter((o) => o.decl.slice(2).startsWith(`${dir}/${file}#`))
  return Object.fromEntries(rows.map((o) => [o.decl.slice(o.decl.indexOf("#") + 1), o.status === "refused" ? o.codes.join(",") : o.status]))
}

const made: string[] = []
afterAll(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true })
})
/** The outcomes of a program of one file, and what is said of it. */
const ofText = async (text: string) => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-small-"))
  made.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true, noEmit: true, module: "nodenext", target: "es2022", types: [], allowImportingTsExtensions: true }, files: ["a.ts"] }))
  writeFileSync(join(dir, "a.ts"), text)
  const { outcomes, program } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
  return { module: program.modules[0], messages: program.diagnostics.map((d) => d.message), codes: Object.fromEntries(outcomes.map((o) => [o.decl.slice(o.decl.indexOf("#") + 1), o.status === "refused" ? o.codes.join(",") : o.status])) }
}

describe("a type declared in a body (T-P6-325)", () => {
  it("has no effect; an enum, a class or a function there has one and is refused", async () => {
    expect(await outcomesOf(DIR, "bodies.ts")).toEqual({
      withType: "extracted", withEnum: "TSL-E230", withConstEnum: "TSL-E230", withClass: "TSL-E230", withFunction: "TSL-E232", withAny: "TSL-E100",
    })
  })
})

describe("a default of a parameter of a constructor (T-P6-325)", () => {
  it("is read as in a function; overloads, a parameter property and a type that cannot tell `undefined` stay refused", async () => {
    expect(await outcomesOf(DIR, "defaults.ts")).toEqual({
      Plain: "extracted", "Plain.constructor": "extracted",
      Overloaded: "TSL-E121", Property: "TSL-E121",
      Unknown: "TSL-E101", "Unknown.constructor": "TSL-E230",
    })
  })
})
