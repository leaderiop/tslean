import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeEach, describe, expect, it } from "vitest"
import { extractProgram, type ExtractResult } from "../src/extract.ts"
import { discoverAreaEntries, LibraryRegistry, type LibraryModelEntry } from "../src/registry/index.ts"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P6-89 (EL-COMP-013 §3): an external is one Lean constant applied to its operands, so `Math.random() - Math.random()`
 * and `performance.now() - performance.now()` were 0 (or NaN) by a PROVEN theorem. A declaration that calls an external
 * whose result its operands do not fix is refused `TSL-E214`, located at the call. */
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/nondeterministic-externals"
const FILE = `${DIR}/input.ts`
const VARIES = "gives a result its arguments do not determine"
const UNKNOWN = "is an external the model knows nothing about: its result may differ between two calls with the same arguments"

const lineOf = (source: string, text: string): number => source.split("\n").findIndex((line) => line.includes(text)) + 1
const outcomeOf = (outcomes: Extraction["outcomes"], file: string, name: string) => {
  const o = outcomes.find((x) => x.decl === `v:${file}#${name}`)
  return { status: o?.status, codes: o?.codes }
}

describe("externals whose result their operands do not fix (T-P6-89)", () => {
  const source = readFileSync(`${ROOT}/${FILE}`, "utf8")
  let program!: Extraction["program"]
  let outcomes!: Extraction["outcomes"]
  beforeEach(async () => {
    ;({ program, outcomes } = await extractCached(`${DIR}/tsconfig.json`, ROOT))
  })

  it.each([
    // a listed library member that varies
    ["randomDelta", "es/Math#random", VARIES, "const randomDelta"],
    ["roll", "es/Math#random", VARIES, "const roll"],
    ["jitter", "es/Math#random", VARIES, "const jitter"],
    ["inLoop", "es/Math#random", VARIES, "total = total +"],
    ["SEED", "es/Math#random", VARIES, "const SEED"],
    // the first call that has no value is named, not a fixed one before it nor the next one
    ["second", "es/Math#random", VARIES, "? padded :"],
    // host globals, and an ES owner no row lists
    ["elapsed", "es/Performance#now", UNKNOWN, "const elapsed"],
    ["sameId", "es/Crypto#randomUUID", UNKNOWN, "const sameId"],
    ["logs", "es/Console#log", UNKNOWN, "console.log"],
    ["today", "es/DateTimeFormat#prototype.format", UNKNOWN, "const today"],
  ])("%s calls %s: refused TSL-E214 at the call", (name, external, why, at) => {
    expect(outcomeOf(outcomes, FILE, name)).toEqual({ status: "refused", codes: ["TSL-E214"] })
    const line = lineOf(source, at)
    expect(line).toBeGreaterThan(0)
    const found = program.diagnostics.filter((d) => d.code === "TSL-E214" && d.message.includes(`line ${line}: \`${external}\` ${why}`))
    expect(found).toHaveLength(1)
    expect(program.modules.flatMap((m) => [...m.functions, ...m.constants]).some((d) => d.name === name)).toBe(false)
  })

  it("a user of a refused declaration is refused with it", () => {
    for (const name of ["usesRoll", "usesSeed"]) expect(outcomeOf(outcomes, FILE, name), name).toEqual({ status: "refused", codes: ["TSL-E217"] })
  })

  it("a library member its operands fix stays an opaque external, in a function and in a constant", () => {
    for (const name of ["padded", "joined", "wave", "NEWLINE"]) expect(outcomeOf(outcomes, FILE, name), name).toEqual({ status: "extracted", codes: [] })
    expect(program.modules.find((m) => m.path === FILE)?.externals.map((e) => e.id).sort()).toEqual([
      "x:es/Math#sin", "x:es/ReadonlyArray#prototype.join", "x:es/String#prototype.padStart", "x:es/StringConstructor#fromCharCode",
    ])
  })

  it("a call of a body or a value that is not in the program never becomes an external", () => {
    expect(outcomeOf(outcomes, FILE, "callsAmbient")).toEqual({ status: "refused", codes: ["TSL-E217"] })
    for (const name of ["callsMethod", "asValue", "dateText"]) expect(outcomeOf(outcomes, FILE, name), name).toEqual({ status: "refused", codes: ["TSL-E213"] })
  })
})

describe("package functions (T-P6-89)", () => {
  const dirs: string[] = []
  afterAll(() => {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
  })
  /** The `package` fixture in a temporary project with `tsl-source` installed, under the area entries plus `entries`. */
  async function extracted(entries: readonly LibraryModelEntry[]): Promise<ExtractResult> {
    const dir = mkdtempSync(join(tmpdir(), "tsl-nondet-"))
    dirs.push(dir)
    const pkg = join(dir, "node_modules/tsl-source")
    mkdirSync(pkg, { recursive: true })
    for (const file of ["package.json", "index.d.ts"]) writeFileSync(join(pkg, file), readFileSync(`${ROOT}/${DIR}/package/pkg-src/${file}`, "utf8"))
    for (const file of ["input.ts", "tsconfig.json"]) writeFileSync(join(dir, file), readFileSync(`${ROOT}/${DIR}/package/${file}`, "utf8"))
    return extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir, registry: new LibraryRegistry([...(await discoverAreaEntries()), ...entries]) })
  }
  const PKG = "pkg:tsl-source/tsl-source#"

  it("no registry entry of the product declares one deterministic, so each is refused; a hand-off refused by R-External keeps its code", async () => {
    expect((await discoverAreaEntries()).filter((entry) => entry.deterministic !== undefined)).toEqual([])
    const { outcomes, program } = await extracted([])
    for (const name of ["delta", "doubled"]) expect(outcomeOf(outcomes, "input.ts", name), name).toEqual({ status: "refused", codes: ["TSL-E214"] })
    expect(program.diagnostics.some((d) => d.message.includes(`line 3: \`tsl-source/tsl-source#next\` ${UNKNOWN}`))).toBe(true)
    for (const name of ["handsOver", "member"]) expect(outcomeOf(outcomes, "input.ts", name), name).toEqual({ status: "refused", codes: ["TSL-E309"] })
  })

  it("an entry that declares one function deterministic admits its calls and no other; a contract alone does not", async () => {
    const { outcomes } = await extracted([
      { id: `${PKG}twice`, kind: "fn", status: "opaque", deterministic: true },
      { id: `${PKG}next`, kind: "fn", status: "opaque", contract: { modifies: [], captures: [] } },
    ])
    expect(outcomeOf(outcomes, "input.ts", "doubled")).toEqual({ status: "extracted", codes: [] })
    expect(outcomeOf(outcomes, "input.ts", "delta")).toEqual({ status: "refused", codes: ["TSL-E214"] })
  })

  it("the registry accepts the declaration only on an opaque package entry without a version range", () => {
    const entry = (fields: Partial<LibraryModelEntry>): LibraryModelEntry => ({ id: `${PKG}twice`, kind: "fn", status: "opaque", deterministic: true, ...fields })
    expect(new LibraryRegistry([entry({})]).get(`${PKG}twice`)?.deterministic).toBe(true)
    expect(() => new LibraryRegistry([entry({ status: "adapter" })])).toThrow(/only an opaque entry is declared deterministic .* not a adapter one/)
    expect(() => new LibraryRegistry([entry({ id: "lib:es/Math#random" })])).toThrow(/an ES built-in is not declared deterministic/)
    expect(() => new LibraryRegistry([entry({ packageRange: "1.x" })])).toThrow(/an entry with a package range is not declared deterministic/)
  })
})
