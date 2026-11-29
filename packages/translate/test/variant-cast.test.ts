import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import type { ModuleSourceMap } from "../src/index.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { leanCorpusTranslation } from "../../cli/src/corpus.ts"
import { assembleReport, validateReport } from "../../cli/src/commands/verify.ts"
import type { ReportStep } from "../../cli/src/commands/verify.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-FLOW-24 (CCR-EL-245, D-02): `s as Circle` with `s` a tagged union and `Circle` one of its arms (the arm record,
 * a separately declared record of the arm's shape, or the arm written inline) is a union-arm projection: the value is
 * bound through the union's `tsAs_<V>` projection and `getDM` (a model failure where the value is another variant),
 * the same total unwrap as `x!` and under the cast's own ASSUMED id. Every probe is extracted by the front-end,
 * translated, and run in the real Lean compiler against a fresh Node run of the same TypeScript.
 *
 * The documented divergence class is "assumed cast violated": where the value is another variant the cast is false,
 * Node continues with that variant's value (reading `.r` of a `Square` gives `undefined`, `NaN` through arithmetic,
 * the `Square` object itself where it is returned), and Lean fails as a model failure. The rows that say
 * `lean: "error"` record Node's outcome beside it and pin that Lean is not `.ok`. */

const DIR = "packages/translate/test/fixtures/variant-cast"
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
/** A union value: its constructor (resolved against the parameter's type), carrying the variant record (no tag field). */
function shape(v: Record<string, unknown>): string {
  const fields = Object.entries(v).filter(([k]) => k !== "_tag").map(([k, f]) => `${k} := ${num(f as number)}`)
  return `(.${String(v._tag)} { ${fields.join(", ")} })`
}

/** Which functions take an optional union (`Shape | undefined`, an `Option` in Lean). */
const OPTIONAL = new Set(["optCast"])

interface Row {
  readonly fn: string
  readonly arg: Record<string, unknown> | undefined
  /** `"error"`: Lean must NOT produce `.ok` (the ASSUMED cast is violated, a model failure). */
  readonly lean?: "error"
  /** Node's outcome where the cast is violated: a throw, `undefined`, `NaN`, the wrong variant's value itself, or the
   * number the wrong variant's field of the same name holds. */
  readonly node?: "throws" | "undefined" | "NaN" | "wrong" | number
}

const C = { _tag: "Circle", r: 2 }
const S = { _tag: "Square", s: 3 }
const T = { _tag: "Tri", b: 4, h: 3 }

const ROWS: readonly Row[] = [
  // radius: `(s as Circle).r`, the arm's named type
  { fn: "radius", arg: C },
  { fn: "radius", arg: { _tag: "Circle", r: 7 } },
  { fn: "radius", arg: S, lean: "error", node: "undefined" },
  // area: `(s as Square).s * (s as Square).s`
  { fn: "area", arg: S },
  { fn: "area", arg: C, lean: "error", node: "NaN" },
  // inline: the arm written inline (the variant record itself)
  { fn: "inline", arg: C },
  { fn: "inline", arg: S, lean: "error", node: "undefined" },
  // tri: three variants, the third arm
  { fn: "tri", arg: T },
  { fn: "tri", arg: C, lean: "error", node: "NaN" },
  { fn: "tri", arg: S, lean: "error", node: "NaN" },
  // round: a separately declared record of the arm's shape
  { fn: "round", arg: C },
  { fn: "round", arg: S, lean: "error", node: "undefined" },
  // asCircle: the projected record is the result
  { fn: "asCircle", arg: C },
  { fn: "asCircle", arg: S, lean: "error", node: "wrong" },
  // left: two arms of one payload shape (the wrong arm's projection would type-check): only `L` projects
  { fn: "left", arg: { _tag: "L", v: 5 } },
  { fn: "left", arg: { _tag: "R", v: 5 }, lean: "error", node: 5 },
  // optCast: `Shape | undefined` cast to an arm, the option unwrap then the projection
  { fn: "optCast", arg: C },
  { fn: "optCast", arg: S, lean: "error", node: "undefined" },
  { fn: "optCast", arg: undefined, lean: "error", node: "throws" },
]

function run(f: Fn, arg: unknown): { readonly threw: true } | { readonly value: unknown } {
  try {
    return { value: f(arg) }
  } catch {
    return { threw: true }
  }
}

function guardFor(row: Row, f: Fn): string {
  const arg = row.arg === undefined ? "none" : OPTIONAL.has(row.fn) ? `(some ${shape(row.arg)})` : shape(row.arg)
  const call = `(${row.fn} (ε := Empty) ${arg})`
  const outcome = run(f, row.arg)
  const shown = JSON.stringify(row.arg) ?? "undefined"
  if (row.lean === "error") {
    // Node's outcome is the ASSUMED boundary: it is recorded, and it must be the one the row says.
    if (row.node === "throws") expect(outcome, `${row.fn}(${shown})`).toEqual({ threw: true })
    else if (row.node === "undefined") expect(outcome, `${row.fn}(${shown})`).toEqual({ value: undefined })
    else if (row.node === "wrong") expect(outcome, `${row.fn}(${shown})`).toEqual({ value: row.arg })
    else if (typeof row.node === "number") expect(outcome, `${row.fn}(${shown})`).toEqual({ value: row.node })
    else expect(Number.isNaN((outcome as { value: number }).value), `${row.fn}(${shown})`).toBe(true)
    return `-- ${row.fn}(${shown}) — Node: ${row.node} (the ASSUMED cast is violated)\n#guard (match ${call}.run with | some (.ok _) => false | _ => true)`
  }
  if ("threw" in outcome) throw new Error(`${row.fn}(${shown}) throws in Node but the row expects a value`)
  // A record has no `DecidableEq`: its fields are compared one by one.
  const check = typeof outcome.value === "object" && outcome.value !== null
    ? Object.entries(outcome.value as Record<string, unknown>).map(([k, f]) => `decide (v.${k} = ${typeof f === "string" ? str(f) : num(f as number)})`).join(" && ")
    : `decide (v = ${num(outcome.value as number)})`
  return `-- ${row.fn}(${shown}) — Node: ${JSON.stringify(outcome.value)}\n#guard (match ${call}.run with | some (.ok v) => ${check} | _ => false)`
}

async function extracted(): Promise<{ readonly mod: TsirModule; readonly outcomes: readonly { readonly decl: string; readonly status: string; readonly codes?: readonly string[] }[] }> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, outcomes: outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`)) }
}

const program = (mod: TsirModule, guards: readonly string[]): string => [HEADER([mod]), moduleText(mod).join("\n"), `open ${namespacePrefix(REL)}`, ...guards].join("\n")

const id = (name: string): string => `v:${REL}#${name}`

/** The functions whose union-arm cast converts (each was refused TSL-E512 on `main`; the control is in the handoff). */
const CONVERTING = ["radius", "area", "inline", "tri", "round", "asCircle", "left", "optCast"]

const body = (emitted: string, name: string): string => {
  const start = emitted.indexOf(`def ${name} `)
  const next = emitted.indexOf("\ndef ", start + 1)
  return emitted.slice(start, next === -1 ? undefined : next)
}

const GETDM = String.raw`\.getDM \(TsLean\.failModel TsLean\.ModelError\.unsupported\)`

describe("`s as Circle` projects a union arm with the total unwrap of `x!` (T-FLOW-24)", () => {
  it("every union-arm cast is extracted and emitted; a union cast to another union is still refused TSL-E512", async () => {
    const { mod, outcomes } = await extracted()
    const translation = translate([mod])
    for (const name of [...CONVERTING, "toUnion"]) {
      expect({ name, extraction: outcomes.find((o) => o.decl === id(name))?.status }).toEqual({ name, extraction: "extracted" })
    }
    for (const name of CONVERTING) {
      expect({ name, translation: translation.declarations.get(id(name))?.status }).toEqual({ name, translation: "emitted" })
    }
    const toUnion = translation.declarations.get(id("toUnion"))
    expect(toUnion).toMatchObject({ status: "refused", code: "TSL-E512" })
    expect((toUnion as { detail: string }).detail).toBe("self at body[0].value.obj.arg: Shape → Curvy has no conversion")
  })

  it("every projection agrees with Node in the real Lean compiler, and fails as a model failure on another variant", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn] as Fn))
    const result = await lean(program(mod, guards))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("the projection binds the arm through the union's own `tsAs_<V>` and `getDM`, under the cast's assumption id", async () => {
    const { mod } = await extracted()
    const emitted = moduleText(mod).join("\n")
    const proj = (union: string, arm: string, operand: string): string => String.raw`let nonNull_\d+ ← \(TsLeanCorpus\.[\w.]+\.Union_${union}\.tsAs_${arm} ${operand}\)${GETDM}\n\s+-- assumeCast a:cast\.\d+`
    expect(body(emitted, "radius")).toMatch(new RegExp(proj("Shape", "Circle", "s")))
    expect(body(emitted, "inline")).toMatch(new RegExp(proj("Shape", "Circle", "s")))
    expect(body(emitted, "tri")).toMatch(new RegExp(proj("Shape3", "Tri", "s")))
    expect(body(emitted, "area").match(new RegExp(proj("Shape", "Square", "s"), "g"))).toHaveLength(2)
    // The arm written inline is the arm record itself: nothing is rebuilt after the projection.
    expect(body(emitted, "inline")).toMatch(/return nonNull_\d+\.r(?:\n|$)/)
    // The arm's named type (`Circle`, which holds the tag field) and a separately declared record of the arm's shape
    // (`Round`): the arm record, rebuilt as that record with the arm's tag (the existing record rule).
    const rebuilt = (into: string): RegExp => new RegExp(String.raw`${proj("Shape", "Circle", "s")}\n\s+return \(let x := nonNull_\d+; \(\{ _tag := \(TsLean\.JsString\.ofUtf16 "Circle"\), r := x\.r \} : TsLeanCorpus\.[\w.]+\.Record_${into}\)\)\.r(?:\n|$)`)
    expect(body(emitted, "radius")).toMatch(rebuilt("Circle"))
    expect(body(emitted, "round")).toMatch(rebuilt("Round"))
    // `Shape | undefined`: the option unwrap, then the projection, one binding each, each a model failure.
    const opt = body(emitted, "optCast")
    expect(opt).toMatch(new RegExp(String.raw`let (nonNull_\d+) ← u${GETDM}\n\s+let nonNull_\d+ ← \(TsLeanCorpus\.[\w.]+\.Union_[^ ]+\.tsAs_Circle \1\)${GETDM}\n\s+-- assumeCast a:cast\.\d+`))
    // No default: a wrong variant is never read as some other value.
    for (const name of CONVERTING) expect(body(emitted, name), name).not.toMatch(/getD |Option\.getD/)
  })

  it("control: the projection belongs to the assertion; the same union-to-arm flow without an `assumeCast` is refused TSL-E512", async () => {
    const { mod } = await extracted()
    // Replace the cast of `asCircle` by its operand: a bare `Shape -> Circle` flow at the same (return) site.
    const bare = (e: TsirExpr): TsirExpr => (e.k === "assumeCast" ? e.arg : e)
    const stripped = {
      ...mod,
      functions: mod.functions.map((f) =>
        f.name === "asCircle"
          ? { ...f, body: f.body.map((s) => (s.k === "return" && s.value !== null && s.value !== undefined ? { ...s, value: bare(s.value) } : s)) }
          : f),
    } as unknown as TsirModule
    const outcome = translate([stripped]).declarations.get(id("asCircle"))
    expect(outcome).toMatchObject({ status: "refused", code: "TSL-E512" })
    expect((outcome as { detail: string }).detail).toMatch(/Shape → Circle has no conversion$/)
  })

  it("control: a guard that asserts a value for the violated cast `radius(Square)` is rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const wrong = `#guard (match (radius (ε := Empty) ${shape(S)}).run with | some (.ok _) => true | _ => false)`
    const result = await lean(program(mod, [wrong]))
    expect(result.status).not.toBe(0)
  })
})

describe("the union-arm cast is an ASSUMED register entry, never a proven one (T-FLOW-24)", () => {
  it("the report lists the cast ASSUMED with its span; a theorem about the function rests on it; the validator rejects it above ASSUMED", async () => {
    const { mod } = await extracted()
    const { files, translation } = leanCorpusTranslation({ refused: [], typeSpans: [] }, [mod], { root: "TsLeanCorpus", prefix: "" })
    const maps = Object.entries(files).filter(([rel]) => rel.endsWith(".sourcemap.json")).map(([, text]) => JSON.parse(text) as ModuleSourceMap)
    const leanName = (name: string): string => maps[0]!.entries.find((e) => e.tsirId === id(name))!.lean
    const ctx = {
      root: REPO, lakeRoot: REPO, proofs: "TsLeanProofs",
      manifest: { goldenVersion: "tsir-goldens/1", schemaVersion: "tsir/0.1", source: "", scope: "", modules: [REL], refused: [], typeSpans: [], errorDiagnostics: [], realmReliances: [] },
      modules: [mod],
      leanModules: new Map([...translation.modules].map(([path, m]) => [path, m.lean])),
      maps,
      intro: {
        kernel: { ok: true, checked: 1, error: null },
        decls: [{ lean: leanName("radius"), present: true, deps: [], fault: false, opaques: [] }],
        hypotheses: [],
        theorems: [{ name: "TsLeanProofs.Probe.radius_total", module: "TsLeanProofs.Probe", line: 1, axioms: ["propext"], about: [leanName("radius")], statement: "radius = radius", hypotheses: [] }],
      },
    } as unknown as Parameters<typeof assembleReport>[0]
    const steps: ReportStep[] = (["extract", "translate", "build", "audit", "theorems"] as const).map((s) => ({ step: s, status: "pass", detail: "", failures: [] }))
    type Report = {
      declarations: { id: string; assumptions: string[]; translation: { status: string } }[]
      assumptions: { id: string; kind: string; level: string; decls: string[]; source: { line: number } | null; statement: string }[]
      theorems: { name: string; assumptions: string[] }[]
    }
    const report = assembleReport(ctx, steps) as unknown as Report
    expect(validateReport(report as never)).toEqual([])
    const radius = report.declarations.find((d) => d.id === id("radius"))!
    expect(radius.translation.status).toBe("translated")
    const castIds = radius.assumptions.filter((a) => a.startsWith("a:cast."))
    expect(castIds).toHaveLength(1)
    const entry = report.assumptions.find((a) => a.id === castIds[0])!
    expect(entry).toMatchObject({ kind: "cast", level: "ASSUMED", decls: [id("radius")] })
    // The span is the `s as Circle` expression of `radius`.
    const line = 1 + (await import("node:fs")).readFileSync(join(REPO, REL), "utf8").split("\n").findIndex((l) => l.startsWith("export const radius"))
    expect(entry.source).toMatchObject({ line })
    expect(entry.statement).toMatch(/`as` cast/)
    expect(report.theorems.find((t) => t.name === "TsLeanProofs.Probe.radius_total")!.assumptions).toContain(castIds[0])
    for (const level of ["PROVEN", "TESTED"]) {
      const overstated = JSON.parse(JSON.stringify(report)) as Report
      overstated.assumptions.find((a) => a.id === castIds[0])!.level = level
      expect(validateReport(overstated as never).join("\n"), level).toMatch(/level is not ASSUMED/)
    }
  })
})
