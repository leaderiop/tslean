import { cpSync, mkdtempSync, rmSync, symlinkSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { extractProgram, type ExtractResult } from "../src/extract.ts"
import { PROTOTYPE_PREFIX } from "../src/no-prototype.ts"
import { discoverAreaEntries, LibraryRegistry, type LibraryModelEntry } from "../src/registry/index.ts"

/** T-P6-421 (EL-COMP-007 §10): a package can answer an object without a prototype. Its call shows no body, so what it answers is
 * assumed where it can get to an `in` of an unknown value. A program of files, read by the front as a user's is; `no-prototype.test.ts`
 * has the ways of such a value on hand-made TSIR. */
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const FIXTURE = join(ROOT, "packages/front/test/fixtures/no-prototype-package")
const declared = (name: string): LibraryModelEntry => ({ id: `pkg:tsl-parser/tsl-parser#${name}`, kind: "fn", status: "opaque", contract: { modifies: [], captures: [] }, deterministic: true })

let dir!: string
let result!: ExtractResult
let js!: Readonly<Record<string, (text: string) => unknown>>
beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "tsl-no-prototype-"))
  cpSync(FIXTURE, dir, { recursive: true })
  cpSync(join(FIXTURE, "pkg-src"), join(dir, "node_modules/tsl-parser"), { recursive: true })
  symlinkSync(join(ROOT, "node_modules/effect"), join(dir, "node_modules/effect"))
  const registry = new LibraryRegistry([...(await discoverAreaEntries()), ...["asked", "parse", "parseAny", "count"].map(declared)])
  result = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir, registry })
  js = (await import(pathToFileURL(join(dir, "input.ts")).href)) as typeof js
}, 120_000)
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const outcome = (name: string): readonly unknown[] => {
  const found = result.outcomes.find((o) => o.decl === `v:input.ts#${name}`)
  return [found?.status, found?.codes]
}
const notes = (name: string): readonly string[] =>
  result.program.modules.flatMap((m) => m.assumptions).filter((a) => a.id.startsWith(`${PROTOTYPE_PREFIX}${name}.`)).map((a) => a.note)

describe("an object without a prototype that a package answers (T-P6-421)", () => {
  it.each([["ofText", 5], ["ofAny", 5], ["inConst", 12]] as const)("%s: one entry at the call, and Node breaks it", (name, line) => {
    expect(outcome(name)).toEqual(["extracted", []])
    expect(notes(name)).toHaveLength(1)
    expect(notes(name)[0]).toContain(`what a library function answers can get to the \`in\` at input.ts:${line};`)
    expect([js[name]!("a=1"), js["ofParsed"]!("{}")]).toEqual([false, true])
  })
  it.each(["owned", "kind", "ofCount", "ofParsed"])("%s: no entry", (name) => {
    expect(outcome(name)).toEqual(["extracted", []])
    expect(notes(name)).toEqual([])
  })
  it("byKey: one entry for the read by key, which no object without a prototype breaks (T-P6-432)", () => {
    expect(outcome("byKey")).toEqual(["extracted", []])
    expect(notes("byKey")).toHaveLength(1)
    expect(notes("byKey")[0]).toContain("what a library function answers can get to the read by key at input.ts:16; ")
    expect([js["byKey"]!("a=1"), js["byKey"]!("b=1")]).toEqual(["1", ""])
  })
  it("no other declaration has one but `strIn`, which a refused caller can hand something to", () => {
    const ids = result.program.modules.flatMap((m) => m.assumptions).filter((a) => a.id.startsWith(PROTOTYPE_PREFIX)).map((a) => a.id)
    expect(ids).toEqual(["a:prototype.byKey.1", "a:prototype.inConst.1", "a:prototype.ofAny.1", "a:prototype.ofText.1", "a:prototype.strIn.1"])
  })
  it.each([
    ["ofDefaults", "TSL-E213"],
    // What the package hands to a function it is given has no entry (`#library`): the call itself is refused, whatever its contract says.
    ["ofCallback", "TSL-E214"],
    // The headers of `effect` as it is installed: the type has a symbol key beside its index signature.
    ["ofHeaders", "TSL-E104"],
  ])("%s: refused before the question, %s", (name, code) => {
    expect(outcome(name)).toEqual(["refused", [code]])
    expect(js[name]!("a")).toBe(false)
  })
})
