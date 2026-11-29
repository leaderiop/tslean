import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { collectExternalSignatures } from "../src/externals.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { leanCorpusTranslation } from "../../cli/src/corpus.ts"
import { assembleReport, validateReport } from "../../cli/src/commands/verify.ts"
import type { ReportStep } from "../../cli/src/commands/verify.ts"
import type { ModuleSourceMap } from "../src/index.ts"

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-FLOW-16 (CCR-EL-225, D-02): `x as T` with `x: Option T` is the same ASSUMED unwrap as `x!`. Its payload is bound
 * through `getDM` (a model failure on `none`), under the cast's own assumption id. Every probe is extracted by the
 * front-end, translated, and run in the real Lean compiler against a fresh Node run of the same TypeScript.
 *
 * The documented divergence class is "assumed cast violated": where `x` is `undefined` the cast is false, Node
 * continues with `undefined` (or throws on its use), and Lean fails as a model failure. The rows that say
 * `lean: "error"` record Node's outcome beside it and pin that Lean is not `.ok`. */

const DIR = "packages/translate/test/fixtures/cast-option-unwrap"
const REL = `${DIR}/input.ts`

type Fn = (...args: unknown[]) => unknown

function num(v: number): string {
  if (Number.isNaN(v)) return "TsLean.JsNum.nan"
  if (!Number.isInteger(v)) return "TsLean.JsNum.frac"
  return `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
}
function str(s: string): string {
  return `(TsLean.JsString.ofUnits #[${Array.from({ length: s.length }, (_, k) => s.charCodeAt(k)).join(", ")}])`
}
function term(v: unknown): string {
  if (v === undefined || v === null) return "none"
  if (typeof v === "number") return num(v)
  if (typeof v === "string") return str(v)
  if (Array.isArray(v)) return `[${v.map(term).join(", ")}]`
  if (v instanceof Map) return [...v].reduce((m, [k, x]) => `(TsLean.JsMap.set ${m} (TsLean.JsKey.str ${str(k as string)}) ${term(x)})`, "TsLean.JsMap.empty")
  if (typeof v === "object" && v !== null) return `{ ${Object.entries(v).map(([k, f]) => `${k} := ${term(f)}`).join(", ")} }`
  throw new Error(`no Lean term for ${String(v)}`)
}

/** Which parameters are `T | undefined` (an `Option` in Lean), and whether the result is. */
const OPTIONAL_PARAMS: Readonly<Record<string, readonly number[]>> = {
  recField: [0],
  nn: [0],
  arr: [0],
  recDrop: [0],
  bang: [0],
  cast: [0],
  keep: [0],
  chain: [0],
  nullCast: [0],
}
/** A function that reads through an external has the fixed error type `TslValue`: no `ε` parameter. */
const NO_ERROR_PARAM = new Set(["getOr", "lam", "retCast"])
const OPTIONAL_RESULT = new Set(["idx", "widen", "keep"])

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
  /** `"error"`: Lean must NOT produce `.ok` (the ASSUMED cast is violated, a model failure). Node's outcome is
   * recorded in `node`: a throw, or the value the cast pretends away. */
  readonly lean?: "error"
  readonly node?: "throws" | "undefined" | "NaN" | "null" | "holes"
}

const RULE = { condition: "c", effect: "e" }
const NOTED = { condition: "c", effect: "e", note: "n" }

const ROWS: readonly Row[] = [
  // okAt: `xs[i] as number`
  { fn: "okAt", args: [[10, 20, 30], 0] },
  { fn: "okAt", args: [[10, 20, 30], 2] },
  { fn: "okAt", args: [[10, 20, 30], 3], lean: "error", node: "undefined" },
  { fn: "okAt", args: [[10, 20, 30], -1], lean: "error", node: "undefined" },
  { fn: "okAt", args: [[10, 20, 30], 0.5], lean: "error", node: "undefined" },
  { fn: "okAt", args: [[], 0], lean: "error", node: "undefined" },
  // angle: `<number>xs[i]`, the angle spelling of `okAt` (T-FLOW-23)
  { fn: "angle", args: [[10, 20, 30], 1] },
  { fn: "angle", args: [[10, 20, 30], 3], lean: "error", node: "undefined" },
  // getOr: `(m.get(k) as number) + 1`
  { fn: "getOr", args: [new Map([["a", 1], ["b", 41]]), "a"] },
  { fn: "getOr", args: [new Map([["a", 1], ["b", 41]]), "b"] },
  { fn: "getOr", args: [new Map([["a", 1]]), "z"], lean: "error", node: "NaN" },
  { fn: "getOr", args: [new Map(), "a"], lean: "error", node: "NaN" },
  // recField: `(r as Rule).condition`
  { fn: "recField", args: [RULE] },
  { fn: "recField", args: [undefined], lean: "error", node: "throws" },
  // idx: `a[xs[0] as number]`, the index is a JsNum, never an Option
  { fn: "idx", args: [[10, 20, 30], [1]] },
  { fn: "idx", args: [[10, 20, 30], [0]] },
  { fn: "idx", args: [[10, 20, 30], [5]] },
  { fn: "idx", args: [[10, 20, 30], [-1]] },
  { fn: "idx", args: [[10, 20, 30], []], lean: "error", node: "undefined" },
  // nn: `x as NonNullable<typeof x>`
  { fn: "nn", args: [3] },
  { fn: "nn", args: [0] },
  { fn: "nn", args: [undefined], lean: "error", node: "undefined" },
  // arr: an optional array cast to the array
  { fn: "arr", args: [[1, 2, 3]] },
  { fn: "arr", args: [[]] },
  { fn: "arr", args: [undefined], lean: "error", node: "throws" },
  // recDrop: the rebuild after the unwrap drops `note`
  { fn: "recDrop", args: [NOTED] },
  { fn: "recDrop", args: [undefined], lean: "error", node: "throws" },
  // `x!` and `x as T` agree row for row
  { fn: "bang", args: [5] },
  { fn: "cast", args: [5] },
  { fn: "bang", args: [undefined], lean: "error", node: "undefined" },
  { fn: "cast", args: [undefined], lean: "error", node: "undefined" },
  // the same unwrap at other positions
  { fn: "arg", args: [[1, -5], 1] },
  { fn: "arg", args: [[1], 3], lean: "error", node: "NaN" },
  { fn: "letCast", args: [[1, 2], 1] },
  { fn: "letCast", args: [[], 0], lean: "error", node: "NaN" },
  { fn: "cond", args: [[4, 5], 1] },
  { fn: "cond", args: [[4, 5], 0] },
  { fn: "cond", args: [[], -1] },
  { fn: "cond", args: [[4], 5], lean: "error", node: "undefined" },
  { fn: "dbl", args: [[1, 2], 1] },
  { fn: "dbl", args: [[1], 4], lean: "error", node: "undefined" },
  { fn: "dbl", args: [undefined, 0], lean: "error", node: "throws" },
  { fn: "lam", args: [["a", "b"], new Map([["a", 1], ["b", 2]])] },
  { fn: "lam", args: [[], new Map()] },
  { fn: "lam", args: [["a", "z"], new Map([["a", 1]])], lean: "error", node: "holes" },
  { fn: "chain", args: [{ a: 3 }] },
  { fn: "chain", args: [undefined], lean: "error", node: "undefined" },
  { fn: "nested", args: [[1, undefined, 3], 0] },
  { fn: "nested", args: [[1, undefined, 3], 2] },
  { fn: "nested", args: [[1, undefined, 3], 1], lean: "error", node: "undefined" },
  { fn: "nested", args: [[1], 5], lean: "error", node: "undefined" },
  { fn: "retCast", args: [new Map([["k", RULE]]), "k"] },
  { fn: "retCast", args: [new Map(), "k"], lean: "error", node: "undefined" },
  { fn: "nullCast", args: [5] },
  { fn: "nullCast", args: [null], lean: "error", node: "null" },
  { fn: "strCast", args: ["abc", 1] },
  { fn: "strCast", args: ["abc", 5], lean: "error", node: "undefined" },
  // the sweep rows that are extracted and emitted (unchanged outcomes)
  { fn: "widen", args: [7] },
  { fn: "keep", args: [7] },
  { fn: "keep", args: [undefined] },
  { fn: "same", args: [9] },
  { fn: "arrSame", args: [[1, 2]] },
  { fn: "arrElem", args: [[4, 5]] },
  { fn: "arrElem", args: [[]], lean: "error", node: "undefined" },
]

function run(row: Fn, args: readonly unknown[]): { readonly threw: true } | { readonly value: unknown } {
  try {
    return { value: row(...args) }
  } catch {
    return { threw: true }
  }
}

function guardFor(row: Row, f: Fn): string {
  const optionals = OPTIONAL_PARAMS[row.fn] ?? []
  const optionalElements = row.fn === "nested"
  const args = row.args.map((a, i) => {
    if (optionalElements && Array.isArray(a)) return `[${a.map((x) => (x === undefined ? "none" : `(some ${term(x)})`)).join(", ")}]`
    return optionals.includes(i) ? (a === undefined || a === null ? "none" : `(some ${term(a)})`) : `(${term(a)})`
  }).join(" ")
  const call = `(${row.fn}${NO_ERROR_PARAM.has(row.fn) ? "" : " (ε := Empty)"} ${args})`
  const outcome = run(f, row.args)
  const shown = JSON.stringify(row.args, (_k, v) => (v === undefined ? "undefined" : v instanceof Map ? { map: [...v] } : v))
  if (row.lean === "error") {
    // Node's outcome is the ASSUMED boundary: it is recorded, and it must be the one the row says.
    if (row.node === "throws") expect(outcome, `${row.fn}(${shown})`).toEqual({ threw: true })
    else if (row.node === "undefined") expect(outcome, `${row.fn}(${shown})`).toEqual({ value: undefined })
    else if (row.node === "null") expect(outcome, `${row.fn}(${shown})`).toEqual({ value: null })
    else if (row.node === "holes") expect((outcome as { value: unknown[] }).value.includes(undefined), `${row.fn}(${shown})`).toBe(true)
    else expect(Number.isNaN((outcome as { value: number }).value), `${row.fn}(${shown})`).toBe(true)
    return `-- ${row.fn}(${shown}) — Node: ${row.node} (the ASSUMED cast is violated)\n#guard (match ${call}.run with | some (.ok _) => false | _ => true)`
  }
  if ("threw" in outcome) throw new Error(`${row.fn}(${shown}) throws in Node but the row expects a value`)
  const record = typeof outcome.value === "object" && outcome.value !== null && !Array.isArray(outcome.value)
  // A record has no `DecidableEq`: its fields are compared one by one.
  const check = record
    ? Object.entries(outcome.value as Record<string, unknown>).map(([k, f]) => `decide (v.${k} = ${term(f)})`).join(" && ")
    : `decide (v = ${OPTIONAL_RESULT.has(row.fn) ? (outcome.value === undefined ? "none" : `(some ${term(outcome.value)})`) : term(outcome.value)})`
  return `-- ${row.fn}(${shown}) — Node: ${JSON.stringify(outcome.value) ?? "undefined"}\n#guard (match ${call}.run with | some (.ok v) => ${check} | _ => false)`
}

async function extracted(): Promise<{ readonly mod: TsirModule; readonly outcomes: readonly { readonly decl: string; readonly status: string; readonly codes?: readonly string[] }[] }> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, outcomes: outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`)) }
}

/** The Lean text of the module: the header without the corpus externals, the one external the fixture reads through
 * (`Map#get`, implemented on the `JsMap` model: its real behaviour is `JsMap.get`), the emitted module, and the guards. */
function program(mod: TsirModule, guards: readonly string[]): string {
  const externals = collectExternalSignatures([mod]).map((sig) => {
    if (!sig.name.startsWith("ext_es_Map_prototype_get_")) throw new Error(`unexpected external ${sig.name}`)
    return `${sig.decl.replace(/^opaque /, "def ")} := pure (p0.get (.str p1))`
  })
  const header = HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")
  return [header, "namespace TsLeanCorpus.External", ...externals, "end TsLeanCorpus.External", moduleText(mod).join("\n"), `open ${namespacePrefix(REL)}`, ...guards].join("\n")
}

const id = (name: string): string => `v:${REL}#${name}`

/** The functions whose option-to-payload cast now converts (each was refused TSL-E512 on `main` after T-FLOW-05; the
 * control, run on the base tree, is in the handoff). */
const CONVERTING = ["okAt", "getOr", "recField", "idx", "nn", "arr", "recDrop", "cast", "arrElem", "arg", "letCast", "cond", "dbl", "lam", "chain", "nested", "retCast", "nullCast", "strCast", "unionCast", "angle"]

/** The sweep (Deliverable 3): every other `as` shape, with the outcome it has and keeps. */
const SWEEP: readonly { readonly fn: string; readonly shape: string; readonly extraction: "extracted" | string; readonly translation: "emitted" | string; readonly detail?: string }[] = [
  { fn: "widen", shape: "payload -> option (`x as number | undefined`): a flow, converts with `some`", extraction: "extracted", translation: "emitted" },
  { fn: "keep", shape: "option -> the same option: the identity", extraction: "extracted", translation: "emitted" },
  { fn: "same", shape: "the same type: the identity", extraction: "extracted", translation: "emitted" },
  { fn: "widenFill", shape: "the cast fills an optional field the value may carry as an excess key: exactness refuses it, as it does for `r!`", extraction: "TSL-E305", translation: "not-reached" },
  { fn: "injectCast", shape: "the same, injected into a union variant", extraction: "TSL-E305", translation: "not-reached" },
  { fn: "thrown", shape: "a cast value thrown as an `Error` (the thrown-value rule's refusal)", extraction: "TSL-E116", translation: "not-reached" },
  { fn: "viaUnknown", shape: "`as unknown as T`: refused at the front", extraction: "TSL-E101", translation: "not-reached" },
  { fn: "toAny", shape: "`as any`: refused at the front", extraction: "TSL-E100", translation: "not-reached" },
  { fn: "variant", shape: "variant narrowing `u as Circle` projects a union arm: not an option unwrap, still no conversion", extraction: "extracted", translation: "TSL-E512", detail: "self at body[0].value.obj.arg: Shape → ShapeCircle has no conversion" },
  { fn: "literal", shape: "`as const`: erased with its array literal", extraction: "extracted", translation: "emitted" },
  { fn: "arrSame", shape: "an array cast to its own type (`xs as number[]`)", extraction: "extracted", translation: "emitted" },
]

describe("`x as T` from an option to its payload is the total unwrap of `x!` (T-FLOW-16)", () => {
  it("every option-to-payload cast is extracted and emitted; the shapes around it keep the outcome they had (the sweep)", async () => {
    const { mod, outcomes } = await extracted()
    const translation = translate([mod])
    for (const name of CONVERTING) {
      expect({ name, extraction: outcomes.find((o) => o.decl === id(name))?.status, translation: translation.declarations.get(id(name))?.status }).toEqual({ name, extraction: "extracted", translation: "emitted" })
    }
    for (const row of SWEEP) {
      const o = outcomes.find((x) => x.decl === id(row.fn))
      const t = translation.declarations.get(id(row.fn))
      const extraction = row.extraction === "extracted" ? o?.status : (o?.codes ?? [])[0]
      expect({ fn: row.fn, extraction }).toEqual({ fn: row.fn, extraction: row.extraction })
      if (row.extraction !== "extracted") {
        expect({ fn: row.fn, status: o?.status }).toEqual({ fn: row.fn, status: "refused" })
        expect(t, row.fn).toBeUndefined()
        continue
      }
      if (row.translation === "emitted") expect({ fn: row.fn, status: t?.status }).toEqual({ fn: row.fn, status: "emitted" })
      else {
        expect(t).toMatchObject({ status: "refused", code: row.translation })
        expect((t as { detail: string }).detail).toBe(row.detail)
      }
    }
  })

  it("every converting probe agrees with Node in the real Lean compiler, and fails as a model failure where the cast is false", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const emitted = moduleText(mod).join("\n")
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn] as Fn))
    const result = await lean(program(mod, guards))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)

    // The unwrap binds the payload (`getDM`: a model failure on `none`) under the cast's own assumption id.
    const unwrap = String.raw`let nonNull_\d+ ← `
    const getDM = String.raw`\.getDM \(TsLean\.failModel TsLean\.ModelError\.unsupported\)`
    expect(emitted).toMatch(new RegExp(String.raw`def okAt [^\n]*\n\s+do\n\s+${unwrap}\(TsLean\.Array\.getIndex xs i\)${getDM}\n\s+-- assumeCast a:cast\.\d+\n\s+return nonNull_\d+\n`))
    // The cast is the index of another read: `getIndex a` takes the unwrapped `JsNum` (the Option never reaches it).
    expect(emitted).toMatch(new RegExp(String.raw`${unwrap}\(TsLean\.Array\.getIndex xs \(TsLean\.JsNum\.int 0\)\)${getDM}\n\s+-- assumeCast a:cast\.\d+\n\s+return TsLean\.Array\.getIndex a nonNull_\d+`))
    // `Map#get` (an external returning the `Option`) is unwrapped before the arithmetic.
    expect(emitted).toMatch(/let (es_Map_prototype_get_\d+) ← TsLeanCorpus\.External\.ext_es_Map_prototype_get_\w+ m k\n\s+let nonNull_\d+ ← \1\.getDM \(TsLean\.failModel TsLean\.ModelError\.unsupported\)\n\s+-- assumeCast a:cast\.\d+\n\s+let add_\d+ ← TsLean\.JsNum\.add nonNull_\d+ /)
    // A cast that is not an unwrap emits no `getDM`.
    for (const name of ["same", "keep", "arrSame"]) {
      const start = emitted.indexOf(`def ${name} `)
      const next = emitted.indexOf("\ndef ", start + 1)
      const body = emitted.slice(start, next === -1 ? undefined : next)
      expect(body, name).not.toContain("getDM")
    }
  })

  it("`<number>xs[i]` emits the unwrap of `xs[i] as number`: the two bodies differ only in the assumption id (T-FLOW-23)", async () => {
    const { mod } = await extracted()
    const emitted = moduleText(mod).join("\n")
    const body = (name: string): string => {
      const start = emitted.indexOf(`def ${name} `)
      const next = emitted.indexOf("\ndef ", start + 1)
      return emitted.slice(start, next === -1 ? undefined : next).replace(/a:cast\.\d+/g, "a:cast.N").replace(/nonNull_\d+/g, "nonNull_N").replace(/^def \w+/, "def F")
    }
    expect(body("angle")).toContain("getDM")
    expect(body("angle")).toMatch(/-- assumeCast a:cast\.N/)
    expect(body("angle")).toBe(body("okAt"))
  })

  it("the report lists the cast of `<number>xs[i]` ASSUMED, at the assertion's span, and a theorem about it rests on it (T-FLOW-23)", async () => {
    // The register block of `cast-assumption-report.test.ts`, over the fixture's `angle` alone (the real `assembleReport`).
    const { mod: whole } = await extracted()
    const angle = whole.functions.find((f) => f.name === "angle")!
    const castIds = new Set(JSON.stringify(angle.body).match(/a:cast\.\d+/g) ?? [])
    const mod = { ...whole, types: [], constants: [], externals: [], functions: [angle], assumptions: whole.assumptions.filter((a) => castIds.has(a.id)) } as TsirModule
    const { files, translation } = leanCorpusTranslation({ refused: [], typeSpans: [] }, [mod], { root: "TsLeanCorpus", prefix: "" })
    const maps = Object.entries(files).filter(([rel]) => rel.endsWith(".sourcemap.json")).map(([, text]) => JSON.parse(text) as ModuleSourceMap)
    const leanName = maps[0]!.entries.find((e) => e.tsirId === id("angle"))!.lean
    const steps: ReportStep[] = (["extract", "translate", "build", "audit", "theorems"] as const).map((step) => ({ step, status: "pass", detail: "", failures: [] }))
    const ctx = {
      root: REPO, lakeRoot: REPO, proofs: "TsLeanProofs",
      manifest: { goldenVersion: "tsir-goldens/1", schemaVersion: "tsir/0.1", source: "", scope: "", modules: [REL], refused: [], typeSpans: [], errorDiagnostics: [], realmReliances: [] },
      modules: [mod],
      leanModules: new Map([...translation.modules].map(([path, m]) => [path, m.lean])),
      maps,
      intro: {
        kernel: { ok: true, checked: 1, error: null },
        decls: [{ lean: leanName, present: true, deps: [], fault: false, opaques: [] }],
        hypotheses: [],
        theorems: [{ name: "TsLeanProofs.Probe.angle_total", module: "TsLeanProofs.Probe", line: 1, axioms: ["propext"], about: [leanName], statement: "angle = angle", hypotheses: [] }],
      },
    } as unknown as Parameters<typeof assembleReport>[0]
    const report = assembleReport(ctx, steps) as {
      declarations: { id: string; assumptions: string[]; translation: { status: string } }[]
      assumptions: { id: string; kind: string; level: string; decls: string[]; source: { line: number } | null; statement: string }[]
      theorems: { name: string; assumptions: string[] }[]
    }
    expect(validateReport(report)).toEqual([])
    const decl = report.declarations.find((d) => d.id === id("angle"))!
    expect(decl.translation.status).toBe("translated")
    const listed = decl.assumptions.filter((a) => a.startsWith("a:cast."))
    expect(listed).toHaveLength(1)
    const entry = report.assumptions.find((a) => a.id === listed[0])!
    expect(entry).toMatchObject({ kind: "cast", level: "ASSUMED", decls: [id("angle")] })
    expect(entry.source).toMatchObject({ line: angle.span.line })
    expect(report.theorems.find((t) => t.name === "TsLeanProofs.Probe.angle_total")!.assumptions).toContain(listed[0])
  })

  it("`x as T` and `x!` emit the same unwrap: the two bodies differ only in the assumption id (one conversion point)", async () => {
    const { mod } = await extracted()
    const emitted = moduleText(mod).join("\n")
    const body = (name: string): string => {
      const start = emitted.indexOf(`def ${name} `)
      const next = emitted.indexOf("\ndef ", start + 1)
      return emitted.slice(start, next === -1 ? undefined : next).replace(/a:(?:cast|nonNull)\.\d+/g, "a:K.N").replace(/nonNull_\d+/g, "nonNull_N").replace(/^def \w+/, "def F")
    }
    expect(body("cast")).toContain("getDM")
    expect(body("cast")).toBe(body("bang"))
    // The assumption kinds differ: each keeps its own recorded id.
    expect(emitted).toMatch(/def bang [^\n]*\n[^]*?-- assumeCast a:nonNull\.\d+/)
    expect(emitted).toMatch(/def cast [^\n]*\n[^]*?-- assumeCast a:cast\.\d+/)
  })

  it("control: the unwrap belongs to the assertion; the same option-to-payload flow without an `assumeCast` is still refused TSL-E512", async () => {
    const { mod } = await extracted()
    // Replace the cast of `cast` by its operand: a bare `Option -> T` flow at the same site.
    const bare = (e: TsirExpr): TsirExpr => (e.k === "assumeCast" ? e.arg : e)
    const stripped = {
      ...mod,
      functions: mod.functions.map((f) =>
        f.name === "cast"
          ? { ...f, body: f.body.map((s) => (s.k === "return" && s.value !== null && s.value !== undefined ? { ...s, value: bare(s.value) } : s)) }
          : f),
    } as unknown as TsirModule
    const outcome = translate([stripped]).declarations.get(id("cast"))
    expect(outcome).toMatchObject({ status: "refused", code: "TSL-E512" })
    expect((outcome as { detail: string }).detail).toMatch(/num \| undefined → num has no conversion$/)
  })

  it("control: a guard that asserts a value for the violated cast `okAt([1], 5)` is rejected by the same probe", { timeout: 900000 }, async () => {
    // Lean must NOT produce `.ok` for the violated cast; this guard claims it does, so the probe rejects it.
    const { mod } = await extracted()
    const wrong = "#guard (match (okAt (ε := Empty) [(TsLean.JsNum.int 1)] (TsLean.JsNum.int 5)).run with | some (.ok _) => true | _ => false)"
    const result = await lean(program(mod, [wrong]))
    expect(result.status).not.toBe(0)
  })
})
