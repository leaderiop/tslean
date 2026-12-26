import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { collectExternalSignatures } from "../src/externals.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-FLOW-06 (D-02 Decision 4; fulfils T-P2-57's library probes): a library callback's argument is a flow site at the
 * calling type the catalogue gives (`BUILTIN_FLOW_FACTS`), read by exactness and by the translator. Each probe is
 * extracted by the front end (exactness ENFORCING), translated, and run in the real Lean compiler against a fresh Node
 * run of the same TypeScript. A non-exact widening through a callback is refused TSL-E305 (converting it would give
 * `none` where Node returns the excess key); a callback keeps its own arity (the facade applies it to what the form
 * passes), and a value with more parameters than the slot is refused TSL-E512. */

const DIR = "packages/translate/test/fixtures/library-callback-flows"
const REL = `${DIR}/input.ts`

type Fn = (...args: unknown[]) => unknown

function num(v: number): string {
  expect(Number.isSafeInteger(v)).toBe(true)
  return `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
}
function str(s: string): string {
  return `(TsLean.JsString.ofUnits #[${Array.from({ length: s.length }, (_, k) => s.charCodeAt(k)).join(", ")}])`
}
const nums = (xs: readonly number[]): string => `([${xs.map(num).join(", ")}] : List TsLean.JsNum)`
const optStr = (s: string | undefined): string => (s === undefined ? "none" : `(some ${str(s)})`)
const record = (r: { condition: string; effect: string; note?: string }): string => `{ condition := ${str(r.condition)}, effect := ${str(r.effect)}, note := ${optStr(r.note)} }`
const records = (rs: readonly { condition: string; effect: string; note?: string }[]): string => `([${rs.map(record).join(", ")}] : List _)`

async function extracted(): Promise<{ readonly mod: TsirModule; readonly status: (name: string) => string | undefined; readonly findings: readonly { readonly decl: string; readonly code: string; readonly message: string }[] }> {
  const { program, outcomes, exactnessFindings } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  return {
    mod: program.modules.find((m) => m.path === REL) as TsirModule,
    status: (name) => outcomes.find((o) => o.decl === `v:${REL}#${name}`)?.status,
    findings: exactnessFindings,
  }
}

const NOTED = { condition: "c", effect: "e", note: "n" }
const PLAIN = { condition: "c2", effect: "e2" }

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

const argTerm = (fn: string, v: unknown): string => (Array.isArray(v) ? (fn.startsWith("arity") ? nums(v as number[]) : records(v as never)) : String(v))

/** The Lean expectation of a row: Node's value, by the result shape of the function. */
function expectation(fn: string, value: unknown): string {
  if (fn === "pMapTypedControl") return `decide (v = ${optStr(value as string | undefined)})`
  if (fn === "pFnValueControl" || fn === "idxMap") return `decide (v = ([${(value as string[]).map(str).join(", ")}] : List TsLean.JsString))`
  if (fn === "qReduceControl") return `decide (v = ${str(value as string)})`
  if (fn === "arityEvery") return `decide (v = ${value})`
  if (fn === "arityFold" || fn === "arityFoldIdx") return `decide (v = ${num(value as number)})`
  if (fn === "idxFilter" || fn === "sortRules") return `decide (v.map (fun r => (r.condition, r.effect, r.note)) = ([${(value as { condition: string; effect: string; note?: string }[]).map((r) => `(${str(r.condition)}, ${str(r.effect)}, ${optStr(r.note)})`).join(", ")}] : List (TsLean.JsString × TsLean.JsString × Option TsLean.JsString)))`
  return `v == ${nums(value as number[])}`
}

const ROWS: readonly Row[] = [
  // control: NotedRule narrows to Rule (no absent field)
  { fn: "pMapTypedControl", args: [[NOTED, PLAIN]] },
  { fn: "pMapTypedControl", args: [[PLAIN]] },
  { fn: "pMapTypedControl", args: [[]] },
  // control: the 1-parameter value keeps its arity, its parameter is converted
  { fn: "pFnValueControl", args: [[NOTED, PLAIN]] },
  { fn: "pFnValueControl", args: [[]] },
  // control: the fold at a Rule accumulator
  { fn: "qReduceControl", args: [[NOTED, PLAIN]] },
  { fn: "qReduceControl", args: [[PLAIN, NOTED]] },
  { fn: "qReduceControl", args: [[]] },
  // arity-1: callbacks that declare one parameter against the 3-parameter slot
  { fn: "arityMap", args: [[1, 2, 3]] },
  { fn: "arityMap", args: [[]] },
  { fn: "arityMap", args: [[-5, 0, 7]] },
  { fn: "arityFilter", args: [[-1, 0, 1, 2]] },
  { fn: "arityFilter", args: [[]] },
  { fn: "arityEvery", args: [[1, 2, 3]] },
  { fn: "arityEvery", args: [[1, 0, 3]] },
  { fn: "arityEvery", args: [[]] },
  { fn: "arityFold", args: [[1, 2, 3, 4]] },
  { fn: "arityFold", args: [[]] },
  // fewer parameters than the target: 2 of 3 (the index form), 3 of 4 (the fold's index form)
  { fn: "arityTwoMap", args: [[10, 20, 30]] },
  { fn: "arityTwoMap", args: [[]] },
  { fn: "arityTwoFilter", args: [[5, 0, 1, 9, 2]] },
  { fn: "arityTwoFilter", args: [[]] },
  { fn: "arityFoldIdx", args: [[3, 4, 5]] },
  { fn: "arityFoldIdx", args: [[]] },
  // a 2-parameter comparator against the 2-parameter slot
  { fn: "aritySort", args: [[3, 1, 2]] },
  { fn: "aritySort", args: [[2, 2, -1, 0]] },
  { fn: "aritySort", args: [[]] },
  // equal arity with a converted parameter type (the comparator slot has 2 parameters, the comparator declares 2)
  { fn: "sortRules", args: [[{ condition: "bbb", effect: "1", note: "x" }, { condition: "a", effect: "2" }, { condition: "cc", effect: "3" }, { condition: "", effect: "4", note: "n" }]] },
  { fn: "sortRules", args: [[]] },
  // index callbacks whose parameter types differ by declaration (NotedRule element, Rule parameter)
  { fn: "idxMap", args: [[NOTED, PLAIN, { condition: "x", effect: "y", note: "z" }]] },
  { fn: "idxMap", args: [[]] },
  { fn: "idxFilter", args: [[NOTED, PLAIN, { condition: "x", effect: "", note: "z" }, { condition: "q", effect: "r" }]] },
  { fn: "idxFilter", args: [[]] },
]

const CONVERTING = [...new Set(ROWS.map((r) => r.fn))]
/** T-P2-57's refused probes: the front end refuses each (TSL-E305). */
const REFUSED_BY_EXACTNESS = ["pMapTyped", "pFnValue", "qReduce"]
/** The arity-more probes: extracted, then refused by the translator (TSL-E512), located at the argument. */
const REFUSED_BY_ARITY = ["arityMoreSort", "arityMoreSome"]

describe("library callbacks are converted and checked on both sides (T-FLOW-06)", () => {
  it("T-P2-57's library probes that widen a non-exact value are refused TSL-E305 and never emitted", async () => {
    const { mod, status, findings } = await extracted()
    for (const name of REFUSED_BY_EXACTNESS) expect({ name, status: status(name) }).toEqual({ name, status: "refused" })
    for (const name of REFUSED_BY_EXACTNESS) {
      const mine = findings.filter((f) => f.decl === `v:${REL}#${name}`)
      expect(mine.length, name).toBeGreaterThan(0)
      expect(mine.map((f) => f.code), name).toEqual(mine.map(() => "TSL-E305"))
    }
    // The widening is named at the library argument: the callback's result (map, fold) or the element into the value's parameter.
    const messageOf = (name: string): string => findings.filter((f) => f.decl === `v:${REL}#${name}`).map((f) => f.message).join("\n")
    expect(messageOf("pMapTyped")).toContain("widening of a lambda expression to (Rule, number, Rule[]) => NotedRule reads `(result).note`")
    expect(messageOf("pFnValue")).toContain(`widening of v:${REL}#hFn to (Rule, number, Rule[]) => string reads \`(param 1).note\``)
    expect(messageOf("qReduce")).toContain("widening of a lambda expression to (NotedRule, Rule, number, Rule[]) => NotedRule reads `(result).note`")
    // A refused declaration is no function of the extracted module, so the translator never sees it.
    for (const name of REFUSED_BY_EXACTNESS) expect(mod.functions.some((f) => f.name === name), name).toBe(false)
  })

  it("every converting probe and control is extracted, emitted, and agrees with Node in the real Lean compiler", { timeout: 900000 }, async () => {
    const { mod, status } = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    for (const name of CONVERTING) expect({ name, status: status(name) }).toEqual({ name, status: "extracted" })
    const translation = translate([mod])
    for (const name of CONVERTING) expect({ name, status: translation.declarations.get(`v:${REL}#${name}`)?.status }).toEqual({ name, status: "emitted" })
    const guards = ROWS.map((row) => {
      const value = (exports[row.fn] as Fn)(...row.args)
      const args = row.args.map((a) => argTerm(row.fn, a)).join(" ")
      return `-- ${row.fn}(${JSON.stringify(row.args)}) — Node: ${JSON.stringify(value)}\n#guard (match (${row.fn} (ε := Empty) ${args}).run with | some (.ok v) => ${expectation(row.fn, value)} | _ => false)`
    })
    const emitted = moduleText(mod).join("\n")
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("a callback keeps its own arity: the facade form is chosen by it, and a 1-parameter callback is never expanded to the calling type", async () => {
    const { mod } = await extracted()
    const emitted = moduleText(mod).join("\n")
    const decl = (name: string): string => {
      const start = emitted.indexOf(`def ${name} `)
      expect(start, name).toBeGreaterThanOrEqual(0)
      const rest = emitted.slice(start + 1)
      const next = rest.search(/\n(def |-- TSL-|end )/)
      return emitted.slice(start, next < 0 ? undefined : start + 1 + next)
    }
    // 1 of 3: `mapM` / `filterM` / `everyM` over the callback as it is (a lambda of ONE binder, a function reference).
    expect(decl("arityMap")).toMatch(/TsLean\.Array\.mapM \(fun \(n : TsLean\.JsNum\) => do/)
    expect(decl("arityFilter")).toMatch(/TsLean\.Array\.filterM \S+\.isPos xs/)
    expect(decl("arityEvery")).toMatch(/TsLean\.Array\.everyM \S+\.isPos xs/)
    expect(decl("arityMap")).not.toMatch(/fun p_\d+/)
    expect(decl("arityFilter")).not.toMatch(/fun p_\d+/)
    // 2 of 3 and 3 of 4: the index forms, still the callback's own binders.
    expect(decl("arityTwoMap")).toMatch(/TsLean\.Array\.mapIdxM \(fun \(n : TsLean\.JsNum\) \(i : TsLean\.JsNum\) => do/)
    expect(decl("arityFoldIdx")).toMatch(/TsLean\.Array\.reduceIdxM \(fun \(acc : TsLean\.JsNum\) \(n : TsLean\.JsNum\) \(i : TsLean\.JsNum\) => do/)
    // A converted function value: one binder (`p`) for a 1-parameter value at the 3-parameter calling type.
    expect(decl("pFnValueControl")).toMatch(/TsLean\.Array\.mapM \(fun p_\d+ => \S+\.hRule \(let x := p_\d+; /)
    expect(decl("pFnValueControl")).not.toMatch(/fun p_\d+ p_\d+/)
    // A 2-parameter callback at the index form's 3-parameter calling type: two binders, the parameter converted.
    expect(decl("idxMap")).toMatch(/TsLean\.Array\.mapIdxM \(fun p_\d+ p_\d+ => \(fun \(r : \S+\.Record_Rule\) \(i : TsLean\.JsNum\) => do/)
    expect(decl("sortRules")).toMatch(/TsLean\.Array\.sort \(fun p_\d+ p_\d+ => \(fun \(a : \S+\.Record_Rule\) \(b : \S+\.Record_Rule\) => do/)
    expect(decl("idxFilter")).toMatch(/TsLean\.Array\.filterIdxM \(fun p_\d+ p_\d+ => /)
  })

  it("a callback with more parameters than the slot is refused TSL-E512, located at the argument; no Lean is emitted for the declaration", async () => {
    // The front end refuses both first: the library does not say what such a parameter is given (T-P6-293). Its ownership-only
    // program still has them, for the translator's own refusal.
    const { status } = await extracted()
    for (const name of REFUSED_BY_ARITY) expect({ name, status: status(name) }).toEqual({ name, status: "refused" })
    const { program } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO, reportOwnershipOnly: true })
    const mod = program.modules.find((m) => m.path === REL) as TsirModule
    const translation = translate([mod])
    const sort = translation.declarations.get(`v:${REL}#arityMoreSort`)
    expect(sort).toMatchObject({ status: "refused", code: "TSL-E512" })
    expect((sort as { detail: string }).detail).toBe("parameter at body[0].value.args[0]: (num, num, num | undefined) => num → (num, num) => num has no conversion")
    const some = translation.declarations.get(`v:${REL}#arityMoreSome`)
    expect(some).toMatchObject({ status: "refused", code: "TSL-E512" })
    expect((some as { detail: string }).detail).toBe("parameter at body[0].value.args[0]: (num, num | undefined, num[] | undefined, num | undefined) => bool → (num, num, num[]) => bool has no conversion")
    const emitted = moduleText(mod).join("\n")
    expect(emitted).toContain("-- TSL-E512: function arityMoreSort: parameter at body[0].value.args[0]")
    expect(emitted).toContain("-- TSL-E512: function arityMoreSome: parameter at body[0].value.args[0]")
    expect(emitted).not.toMatch(/def arityMoreSort /)
    expect(emitted).not.toMatch(/def arityMoreSome /)
    // The same TypeScript is accepted by TypeScript and runs in Node: the refusal is the model's (no optional parameters), not the language's.
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    expect((exports.arityMoreSort as Fn)([3, 1, 2])).toEqual([1, 2, 3])
    expect((exports.arityMoreSome as Fn)([-1, 2])).toBe(true)
  })

  it("a value argument through the opaque external: the array argument is converted to the result's element, and a widening is refused", async () => {
    const CONCAT = `${DIR}/concat.ts`
    const { program, outcomes, exactnessFindings } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
    const mod = program.modules.find((m) => m.path === CONCAT) as TsirModule
    const status = (name: string): string | undefined => outcomes.find((o) => o.decl === `v:${CONCAT}#${name}`)?.status
    // `Rule[]` into the `NotedRule[]` result widens a non-exact value: refused by exactness, through the value-argument fact.
    expect(status("concatWiden")).toBe("refused")
    expect(exactnessFindings.filter((f) => f.decl === `v:${CONCAT}#concatWiden`).map((f) => f.message)).toEqual([
      expect.stringContaining("widening of l:xs to NotedRule[] reads `[].note`"),
    ])
    // `NotedRule[]` into the `Rule[]` result narrows: the external is called with the element-wise rebuilt list.
    expect(status("concatNarrow")).toBe("extracted")
    const translation = translate([mod])
    expect(translation.declarations.get(`v:${CONCAT}#concatNarrow`)?.status).toBe("emitted")
    expect(moduleText(mod).join("\n")).toMatch(
      /ext_es_ReadonlyArray_prototype_concat_[0-9a-f]{8} xs \(_root_\.List\.map \(fun x => \(let x := x; \(\{ condition := x\.condition, effect := x\.effect \} : \S+\.Record_Rule\)\)\) ns\)/,
    )
    // The external is declared from the call site as emitted: the converted argument is a `List Rule` like the receiver, so the
    // signature names ONE record variable (the unconverted `NotedRule[]` would have declared a second one), and the name
    // the module calls is the name `External.lean` declares.
    const [signature] = collectExternalSignatures([mod])
    expect(signature?.decl).toBe("opaque " + signature?.name + " {ε : Type} {α0 : Type} (p0 : (List α0)) (p1 : (List α0)) : TsLean.JsResult ε (List α0)")
    expect(moduleText(mod).join("\n")).toContain(`TsLeanCorpus.External.${signature?.name} xs`)
  })
})
