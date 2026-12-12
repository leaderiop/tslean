import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { beforeEach, describe, expect, it } from "vitest"
import { CODES } from "../src/diagnostics.ts"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/front/test/fixtures/numeric-literal-range"
const REL = `${DIR}/input.ts`

/** T-CHK-35 (C09.35): `1e999`, `2e308` and `-1e999` are legal JavaScript (`Infinity`, `-Infinity`), but the native checker cannot
 * hand out the TYPE of a literal whose value is infinite (its JSON response cannot carry `+Inf`), so every query returning that
 * type panicked: `TSL-E241` "the checker panicked" for a declaration that spelled the literal, and an uncaught panic that ended
 * the extraction of the WHOLE project when the literal sat in an alias, interface or enum (or a type naming one).
 *
 * Decision: refused by name, not lowered. Lowering the literal as `Infinity` would be sound in Lean (`JsNum.posInf` and the
 * `Infinity` identifier are modelled), but the literal's type cannot be read, so neither can the type of a constant, alias,
 * parameter or member that holds it: the front end would have to answer queries the checker cannot. The declaration is refused
 * `TSL-E218`, located at the literal, and the message names the spelling that IS supported (`Infinity`, `-Infinity`); a
 * declaration that depends on one is refused with the same code. The rest of the project is extracted.
 *
 * T-CHK-39 (C09.40-42) narrows the guard to what the checker cannot answer. An interface, alias or enum is refused only when a
 * query about it panics on the literal (a key the checker reads, `Omit<I, 1e999>`, `{ [k in 1e999]: X }`, is extracted); a
 * declaration refused for an older cause keeps that cause alone (`older*` rows); a dependent refusal names the declaration that
 * carries the literal. */
describe("a numeric literal past the double range is refused by name, not a checker panic (T-CHK-35), only where the checker cannot answer and no older cause decides (T-CHK-39)", () => {
  let outcomes!: Extraction["outcomes"], program!: Extraction["program"]
  let declared!: Extraction["outcomes"]
  let names!: string[]
  let REFUSED!: string[]
  let DEPENDENT!: string[]
  let OLDER!: string[]
  let EXTRACTED!: string[]
  let fileDiagnostics!: Extraction["program"]["diagnostics"]
  beforeEach(async () => {
    ;({ outcomes, program } = await extractCached(`${DIR}/tsconfig.json`, repositoryRoot()))
    declared = outcomes.filter((o) => (o.decl.startsWith(`v:${REL}#`) || o.decl.startsWith(`t:${REL}#`)))
    names = declared.map((o) => nameOf(o.decl))
    REFUSED = names.filter((n) => /^[Rr]efused/.test(n))
    DEPENDENT = names.filter((n) => /^[Dd]ependent/.test(n))
    OLDER = names.filter((n) => /^[Oo]lder/.test(n))
    EXTRACTED = names.filter((n) => !REFUSED.includes(n) && !DEPENDENT.includes(n) && !OLDER.includes(n))
    fileDiagnostics = program.diagnostics.filter((d) => d.span.file === REL)
  })
  const source = readFileSync(join(repositoryRoot(), REL), "utf8").split("\n")
  const nameOf = (decl: string): string => decl.slice(decl.indexOf("#") + 1)
  const outcomeOf = (name: string) => declared.find((o) => nameOf(o.decl) === name)

  /** The line of a declaration, and the first non-finite numeric literal on it (position and text), by the regex the fixture's
   * spellings fit and `Number`, the reading JavaScript gives. */
  const lineOf = (name: string): number => source.findIndex((l) => new RegExp(`^export (?:const|(?:async |declare )?function\\*?|type|interface|enum|class) ${name}\\b|^export const \\w+ = [^,]*, ${name}\\b`).test(l)) + 1
  const literalOn = (line: number): { readonly text: string; readonly column: number } | undefined => {
    const text = source[line - 1]!
    for (const match of text.matchAll(/0[xX][0-9a-fA-F]+|\d[\d_]*\.?\d*[eE]\d+/g)) {
      if (!Number.isFinite(Number(match[0].replaceAll("_", "")))) return { text: match[0], column: match.index! + 1 }
    }
    return undefined
  }

  /** T-CHK-39 (C09.41): the declarations that spell the literal but are refused for an older cause, and that cause. Before T-CHK-35
   * each was refused with exactly this code (`TSL-E218` masked it on T-CHK-35's tree), except `olderGeneric`,
   * which T-CHK-35 pinned as `TSL-E218` (rewritten here: a generic without a call site is refused
   * whatever literal it holds), and `olderBitwiseNot` (`~` is refused whatever its operand). T-P6-30: unary `+` on a number
   * lowers to its operand, so `+1e999` is no longer refused for an older cause: it is `refusedPlus`, `TSL-E218`. T-P6-31: a
   * parameter default is lowered, so `(x: number = 1e999) => x` (once `olderDefault`, `TSL-E230`) is `refusedDefault`, `TSL-E218`. */
  const OLDER_CAUSE: Readonly<Record<string, string>> = {
    olderBitwiseNot: "TSL-E214",
    olderGeneric: "TSL-E122",
    OlderIndexed: "TSL-E100",
    OlderPick: "TSL-E101",
    OlderClass: "TSL-E121",
    olderGenerator: "TSL-E238",
    olderEffect: "TSL-E401",
    olderAmbient: "TSL-E243",
  }

  it("the fixture holds the shapes the task names (a guard against an emptied fixture)", () => {
    expect(REFUSED).toEqual([
      "refusedReturn", "refusedTwoE308", "refusedNegative", "refusedPlus", "refusedUpperE", "refusedFraction", "refusedSeparator", "refusedHex", "refusedTie",
      "refusedCompare", "refusedNotEqual", "refusedLess", "refusedLabel", "refusedNegativeLabel", "refusedLocal", "refusedMutable", "refusedObject", "refusedAsConst",
      "refusedArray", "refusedTemplate", "refusedArgument", "refusedComputedKey", "refusedLambda", "refusedParameterType", "refusedReturnType",
      "refusedFunction", "refusedModuleConst", "refusedFirst", "RefusedAlias", "RefusedInterface", "RefusedEnum", "RefusedClass", "RefusedSecondMethod", "RefusedRecord", "refusedAsync",
      "refusedDefault",
    ])
    expect(DEPENDENT).toEqual([
      "DependentUnion", "DependentRecord", "dependentConstant", "dependentSum", "dependentCopy", "dependentParameter", "dependentReturn", "dependentRecordUse",
      "DependentDirect", "DependentArray", "dependentArray", "DependentKeys",
    ])
    expect(OLDER).toEqual(Object.keys(OLDER_CAUSE))
    expect(EXTRACTED).toEqual([
      "finiteBig", "largestDouble", "belowTheTie", "underflow", "spelledInfinity", "spelledNegInfinity", "compareInfinity", "hugeSum", "keyed", "InfinityKey", "readKey", "untouched",
      "afterTheLiteral", "KeyBase", "KeyedOmit", "KeyedMapped", "keyedObject", "TypeAfter", "AliasAfter", "usesTypeAfter",
    ])
  })

  it("the project survives: the declarations that do not spell a non-finite literal are extracted, the rest of the file is not lost", () => {
    for (const name of EXTRACTED) {
      expect(outcomeOf(name), name).toMatchObject({ status: /^[A-Z]/.test(name) ? "typeOnly" : "extracted" })
    }
    const lowered = program.modules.find((m) => m.path === REL)!
    expect(lowered.functions.map((f) => f.name).filter((n) => !EXTRACTED.includes(n))).toEqual([])
    expect(lowered.constants.map((c) => c.name).filter((n) => !EXTRACTED.includes(n))).toEqual([])
  })

  it("control: the largest double and the value just under the round-up tie are finite, read as such by the checker and by the guard (`2^1024 - 2^970` is the tie)", () => {
    const body = (name: string) => program.modules.find((m) => m.path === REL)!.functions.find((f) => f.name === name)!.body
    expect(body("largestDouble")).toMatchObject([{ k: "return", value: { k: "lit", value: 1.7976931348623157e308 } }])
    expect(body("belowTheTie")).toMatchObject([{ k: "return", value: { k: "lit", value: 1.7976931348623157e308 } }])
    expect(body("underflow")).toMatchObject([{ k: "return", value: { k: "lit", value: 0 } }])
    expect(body("finiteBig")).toMatchObject([{ k: "return", value: { k: "lit", value: 1e308 } }])
  })

  it("a declaration that spells the literal is refused TSL-E218, located at the literal, naming it, never TSL-E241", () => {
    for (const name of REFUSED) {
      const outcome = outcomeOf(name)
      expect(outcome, name).toMatchObject({ status: "refused", codes: ["TSL-E218"] })
      const line = lineOf(name)
      const literal = literalOn(line)
      expect(literal, `${name}: the fixture line spells a non-finite literal`).toBeDefined()
      const found = fileDiagnostics.filter((d) => d.code === "TSL-E218" && d.span.line === line)
      expect(found, name).toHaveLength(1)
      expect(found[0]!.span.column, name).toBe(literal!.column)
      expect(found[0]!.message, name).toContain(literal!.text)
      expect(found[0]!.message, name).toContain("Infinity")
    }
  })

  it("the five rows of the task: `1e999`, `2e308`, `-1e999` in a return and a comparison, and as `case` labels", () => {
    for (const name of ["refusedReturn", "refusedTwoE308", "refusedNegative", "refusedCompare", "refusedNotEqual", "refusedLabel", "refusedNegativeLabel"]) {
      expect(outcomeOf(name)).toMatchObject({ status: "refused", codes: ["TSL-E218"] })
    }
  })

  it("a declaration that depends on one (a constant, an alias, a record, a parameter or return type) is refused TSL-E218 with the cause, never TSL-E241", () => {
    for (const name of DEPENDENT) {
      expect(outcomeOf(name), name).toMatchObject({ status: "refused", codes: ["TSL-E218"] })
      const line = lineOf(name)
      const found = fileDiagnostics.filter((d) => d.code === "TSL-E218" && d.span.line === line)
      expect(found, name).toHaveLength(1)
      expect(found[0]!.message, name).toContain("not a finite double")
      expect(found[0]!.message, name).toContain("the checker cannot answer a query about it")
    }
  })

  it("no declaration of the project fails as TSL-E241, and every diagnostic of the fixture is TSL-E218, an older row's own code on its line, or the collection's class note", () => {
    expect(declared.filter((o) => o.codes.includes("TSL-E241"))).toEqual([])
    const olderAt = new Map(Object.entries(OLDER_CAUSE).map(([name, code]) => [lineOf(name), code]))
    const classLines = new Set(["RefusedClass", "RefusedSecondMethod", "OlderClass"].map(lineOf))
    for (const d of fileDiagnostics) {
      const allowed = d.code === "TSL-E218" || olderAt.get(d.span.line) === d.code || (d.code === "TSL-E107" && classLines.has(d.span.line))
      expect(allowed, `${d.code} at line ${d.span.line}: ${d.message}`).toBe(true)
    }
    expect(program.diagnostics.filter((d) => d.code === "TSL-E241")).toEqual([])
  })

  it("T-CHK-39: a literal in a key position the checker reads does not refuse the declaration (`Omit<I, 1e999>`, a mapped key, an object key), and `Record<1e999, X>`, which it cannot read, is refused TSL-E218 without ending the extraction", () => {
    for (const name of ["KeyedOmit", "KeyedMapped", "KeyBase"]) expect(outcomeOf(name), name).toMatchObject({ status: "typeOnly", codes: [] })
    expect(outcomeOf("keyedObject")).toMatchObject({ status: "extracted", codes: [] })
    expect(outcomeOf("RefusedRecord")).toMatchObject({ status: "refused", codes: ["TSL-E218"] })
    expect(outcomeOf("refusedAsync")).toMatchObject({ status: "refused", codes: ["TSL-E218"] })
    const kept = program.modules.find((m) => m.path === REL)!
    expect(kept.constants.map((c) => c.name)).toContain("keyedObject")
  })

  it("T-CHK-39: a declaration refused for an older cause reports that cause alone, located on its line, never TSL-E218", () => {
    for (const [name, code] of Object.entries(OLDER_CAUSE)) {
      expect(outcomeOf(name), name).toMatchObject({ status: "refused", codes: [code] })
      const line = lineOf(name)
      expect(line, `${name}: the fixture line`).toBeGreaterThan(0)
      expect(literalOn(line), `${name}: the fixture line spells a non-finite literal`).toBeDefined()
      expect(fileDiagnostics.filter((d) => d.span.line === line && d.code === code), name).not.toHaveLength(0)
      expect(fileDiagnostics.filter((d) => d.span.line === line && d.code === "TSL-E218"), name).toEqual([])
    }
  })

  it("T-CHK-39: a dependent refusal names the declaration that carries the literal, even when the use spells none (`keyof typeof keyedObject`)", () => {
    const at = (name: string) => fileDiagnostics.filter((d) => d.code === "TSL-E218" && d.span.line === lineOf(name))
    expect(at("DependentKeys")).toHaveLength(1)
    expect(at("DependentKeys")[0]!.message).toContain("it depends on `keyedObject`, which spells `1e999`")
    expect(at("DependentUnion")[0]!.message).toContain("it depends on `RefusedAlias`")
    expect(at("dependentConstant")[0]!.message).toContain("it depends on `refusedModuleConst`")
    // no dependent message is the fixed text that names no declaration
    for (const name of DEPENDENT) for (const d of at(name)) expect(d.message, name).not.toContain("a constant, type alias, parameter, member or call result")
  })

  it("a refused declaration is not in the program; its name is not a function, a constant or a type of the module", () => {
    const lowered = program.modules.find((m) => m.path === REL)!
    const kept = new Set([...lowered.functions.map((f) => f.name), ...lowered.constants.map((c) => c.name), ...lowered.types.map((t) => t.name)])
    for (const name of [...REFUSED, ...DEPENDENT, ...OLDER]) expect(kept.has(name), name).toBe(false)
    // nor is a member of one: a method lowered before the literal was reached is taken back with its class (T-CHK-39)
    for (const name of [...REFUSED, ...OLDER]) expect([...kept].filter((k) => k.startsWith(`${name}.`)), name).toEqual([])
  })

  it("another module that imports them loses exactly the declarations that depend on them (a type, a constant), and keeps the rest", () => {
    const other = (name: string) => outcomes.find((o) => o.decl.endsWith(`${DIR}/other.ts#${name}`))
    for (const name of ["CrossUnion", "crossParameter", "crossConstant"]) expect(other(name), name).toMatchObject({ status: "refused", codes: ["TSL-E218"] })
    expect(other("crossFinite")).toMatchObject({ status: "extracted" })
    expect(program.diagnostics.filter((d) => d.span.file === `${DIR}/other.ts`).map((d) => d.code)).toEqual(["TSL-E218", "TSL-E218", "TSL-E218"])
  })

  it("the code is registered in the expression block, with a hint that names the supported spelling", () => {
    expect(CODES["TSL-E218"]).toMatchObject({ block: "expr", title: "A numeric literal is not a finite double" })
    expect(CODES["TSL-E218"].hint).toContain("Infinity")
  })

  it("the Node facts the refusal protects: the literals ARE infinities in JavaScript, the spelled controls agree, and the largest double is finite", async () => {
    const f = (await import(pathToFileURL(join(repositoryRoot(), REL)).href)) as Record<string, (...a: unknown[]) => unknown>
    expect(f.refusedReturn!()).toBe(Infinity)
    expect(f.refusedTwoE308!()).toBe(Infinity)
    expect(f.refusedNegative!()).toBe(-Infinity)
    expect(f.refusedPlus!()).toBe(Infinity)
    expect(f.olderBitwiseNot!()).toBe(-1)
    expect(f.refusedDefault!()).toBe(Infinity)
    expect(f.refusedUpperE!()).toBe(Infinity)
    expect(f.refusedFraction!()).toBe(Infinity)
    expect(f.refusedSeparator!()).toBe(Infinity)
    expect(f.refusedHex!()).toBe(Infinity)
    expect(f.refusedTie!()).toBe(Infinity)
    expect(f.refusedCompare!(Infinity)).toBe(true)
    expect(f.refusedNotEqual!(-Infinity)).toBe(false)
    expect(f.refusedLabel!(Infinity)).toBe(1)
    expect(f.refusedNegativeLabel!(-Infinity)).toBe(1)
    expect(f.refusedLabel!(1e308)).toBe(0)
    expect(f.spelledInfinity!()).toBe(Infinity)
    expect(f.spelledNegInfinity!()).toBe(-Infinity)
    expect(f.compareInfinity!(Infinity)).toBe(true)
    expect(f.hugeSum!()).toBe(Infinity)
    expect(f.largestDouble!()).toBe(Number.MAX_VALUE)
    expect(f.belowTheTie!()).toBe(Number.MAX_VALUE)
    expect(f.underflow!()).toBe(0)
    expect(f.keyed!()).toBe(3)
  })
})
