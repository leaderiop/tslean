import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { extractProgram, extractTypeValid, ProjectErrors } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { runConstant, reference, show } from "../src/model-run.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import type { DeclarationOutcome, Translation } from "../src/translation.ts"
import { HEADER, REPO, lean } from "./support/lean-probe.ts"
import { functionOf, moduleOf } from "./support/translate-one.ts"

/** T-OUT-17 (C10.14, D-05, CCR-EL-233): a module constant whose initialiser needs bindings is `Option.get (run) rfl` (T-OUT-15),
 * and a computation outside the verified model (`0.1 + 0.2`, `Math.floor(1.5)`, `Number.MAX_SAFE_INTEGER + 1`, a product past
 * 2^53 - 1 through a callee, `x / 0`) or past Lean's recursion depth makes the `rfl` fail, which used to fail the WHOLE module.
 * The translator now runs the initialiser against the model first (`model-run.ts`) and refuses the constant, located, with
 * `TSL-E502`. The judgement is proved here against real Lean and fresh Node runs, in both directions, on fixtures that
 * together cover the numeric table of EL-COMP-006 (a generated grid), the library forms, statements and the depth of the
 * evaluation:
 *
 *  - every constant the translator emits elaborates in real Lean and holds Node's own value (a `#guard` per constant);
 *  - every constant it refuses for the run is one whose UNCHECKED emission (the control: `reference.enabled = false`, which is
 *    the emission before this task) fails in real Lean;
 *  - the module with the refusals in place elaborates whole (no Lean error at all).
 *
 * A disagreement in the first direction would be the regression back to a module that does not elaborate; one in the second
 * a refusal Lean would not have needed (allowed only by the depth margin, `DEPTH_BUDGET`, which the depth rows pin down). */

const FIXTURES = "packages/translate/test/fixtures/constant-initialiser-17"

const namespaceOf = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** The fixtures that are the subject because TypeScript rejects them: `grid` is every numeric operation over literal
 * operands (`0 === 1`, `0 !== 1`: TS2367 "no overlap", TS2845), `forms` holds an always-truthy operand (TS2872). Their
 * constants are the folding the model-run judges, so a type-valid spelling would not be the same program. They are the
 * only fixtures of this directory extracted by the untyped door (T-PIPE-07, owner decision (2) of
 * `scripts/check-extract-callers.mjs`); the test below pins that the type-valid door refuses exactly these. */
const TS_REJECTED = { grid: /TS2367|TS2845/, forms: /TS2872/ } as const

async function extracted(name: string): Promise<TsirModule> {
  const dir = `${FIXTURES}/${name}`
  const { program } = name in TS_REJECTED ? await extractProgram(`${dir}/tsconfig.json`, { repoRoot: REPO }) : await extractTypeValid(`${dir}/tsconfig.json`, { repoRoot: REPO })
  return program.modules.find((m) => m.path === `${dir}/input.ts`) as TsirModule
}

/** The module's translation, with the reference run on (the translator) or off (the control: the emission before T-OUT-17). */
function translated(mod: TsirModule, checked: boolean): Translation {
  const before = reference.enabled
  reference.enabled = checked
  try {
    return translate([mod])
  } finally {
    reference.enabled = before
  }
}

const constantsOf = (mod: TsirModule, translation: Translation): DeclarationOutcome[] => mod.constants.map((c) => translation.declarations.get(c.id as string)!)
const nameOf = (id: string): string => id.slice(id.indexOf("#") + 1)

/** The refusal the run is responsible for (a pre-existing `TSL-E502` reason, or a reader's `TSL-E507`, is not). */
const byRun = (o: DeclarationOutcome): boolean => o.status === "refused" && o.code === "TSL-E502" && /^has an initialiser (that leaves the verified model|the translator cannot check)/.test(o.detail)

interface Block {
  readonly name: string
  readonly lines: readonly string[]
}

/** The module's Lean text and where each declaration starts: the lines of the file from the first `namespace` (the import
 * lines are `HEADER`'s), split at the `def` of each emitted declaration. */
function moduleLines(mod: TsirModule, translation: Translation): { readonly lines: readonly string[]; readonly head: readonly string[]; readonly blocks: readonly Block[]; readonly tail: readonly string[] } {
  const file = translation.files[translation.modules.get(mod.path)!.file]!.split("\n")
  const first = file.findIndex((l) => l.startsWith("namespace "))
  const defs = [...translation.declarations.values()]
    .filter((d) => d.module === mod.path && d.kind !== "type" && d.status === "emitted")
    .sort((a, b) => a.leanLine - b.leanLine)
  const starts = defs.map((d) => d.leanLine - 1)
  // the namespace block that holds the declarations ends at the first `end` after the last one
  const last = starts[starts.length - 1] ?? file.length
  const stop = file.findIndex((l, i) => i >= last && l.startsWith("end "))
  const blocks = defs.map((d, i) => ({ name: nameOf(d.id), lines: file.slice(starts[i]!, i + 1 < starts.length ? starts[i + 1]! : stop === -1 ? file.length : stop) }))
  const lines = file.slice(first).filter((l, i, all) => i < all.length - 1 || l !== "")
  return { lines, head: file.slice(first, starts[0] ?? stop), blocks, tail: file.slice(stop === -1 ? file.length : stop) }
}

const headerOf = (mod: TsirModule): string => HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")

/** The Lean term of a number the way `Num.lean` writes it (`print.ts#leanNumLiteral`). */
const numTerm = (v: number): string => (Number.isNaN(v) ? "TsLean.JsNum.nan" : v === Infinity ? "TsLean.JsNum.posInf" : v === -Infinity ? "TsLean.JsNum.negInf" : Number.isInteger(v) ? `(TsLean.JsNum.int ${v < 0 ? `(${BigInt(v)})` : BigInt(v)})` : "TsLean.JsNum.frac")

/** `#guard`s that `term` (of TSIR type `type`) holds the Node value `value`, field by field for a record. `types` names the
 * module's declarations. */
function guardsOf(term: string, value: unknown, type: TsirType, mod: TsirModule): string[] {
  switch (type.k) {
    case "num":
      return typeof value === "number" ? [`#guard decide (${term} = ${numTerm(value)})`] : []
    case "bool":
      return typeof value === "boolean" ? [`#guard (${term} == ${value})`] : []
    case "str":
      return typeof value === "string" ? [`#guard decide (${term} = TsLean.JsString.ofUtf16 ${JSON.stringify(value)})`] : []
    case "option":
      if (value === undefined || value === null) return [`#guard (${term}).isNone`]
      if (type.some.k === "num" && typeof value === "number") return [`#guard decide (${term} = some ${numTerm(value)})`]
      if (type.some.k === "str" && typeof value === "string") return [`#guard decide (${term} = some (TsLean.JsString.ofUtf16 ${JSON.stringify(value)}))`]
      if (type.some.k === "bool" && typeof value === "boolean") return [`#guard (${term} == some ${value})`]
      return [`#guard (${term}).isSome`]
    case "array": {
      if (!Array.isArray(value)) return []
      const items = value as unknown[]
      if (type.elem.k === "num" || type.elem.k === "str") {
        const encode = (x: unknown): string => (type.elem.k === "num" ? numTerm(x as number) : `(TsLean.JsString.ofUtf16 ${JSON.stringify(x)})`)
        return [`#guard decide (${term} = [${items.map(encode).join(", ")}])`]
      }
      return [`#guard (${term}).length == ${items.length}`]
    }
    case "set":
      return Array.isArray(value) ? [] : [`#guard (${term}).entries.length == ${(value as Set<unknown>).size}`]
    case "map":
      return [`#guard (${term}).entries.length == ${(value as Map<unknown, unknown>).size}`]
    case "ref": {
      const decl = mod.types.find((t) => t.id === type.decl)
      if (decl === undefined || decl.k !== "record" || typeof value !== "object" || value === null) return []
      const record = value as Record<string, unknown>
      return decl.fields.flatMap((f) => {
        const v = record[f.name]
        return f.optional || f.type.k === "option" ? guardsOf(`(${term}).${f.name}`, v, f.type.k === "option" ? f.type : { k: "option", some: f.type, none: "undef" }, mod) : guardsOf(`(${term}).${f.name}`, v, f.type, mod)
      })
    }
    default:
      return []
  }
}

/** The owner of each line of a Lean program: the constant (or function) whose `def` it is in, and for the `#guard` lines the
 * constant they check. */
function ownersOf(text: string, guardLines: ReadonlyMap<number, string>): (line: number) => string | undefined {
  const defs: [string, number][] = []
  text.split("\n").forEach((l, i) => {
    const m = /^def (\w+)/.exec(l)
    if (m !== null) defs.push([m[1]!, i + 1])
  })
  return (line) => {
    const guard = guardLines.get(line)
    if (guard !== undefined) return guard
    let owner: string | undefined
    for (const [name, at] of defs) if (at <= line) owner = name
    return owner
  }
}

interface Run {
  readonly output: string
  /** The constants (and functions) with an error in their `def`, or in a `#guard` that checks them. */
  readonly failing: ReadonlySet<string>
  /** How many errors the run reported. */
  readonly errors: number
}

async function leanRun(header: string, body: readonly string[], namespace: string, guards: readonly [string, string][]): Promise<Run> {
  const head = [header, ...body, `open ${namespace}`]
  const guardLines = new Map<number, string>()
  const lines = [...head, ...guards.map(([, g]) => g)]
  guards.forEach(([name], i) => guardLines.set(head.join("\n").split("\n").length + i + 1, name))
  const text = lines.join("\n")
  const result = await lean(text, { runTimeoutMs: 900000 })
  const owner = ownersOf(text, guardLines)
  const failing = new Set<string>()
  let errors = 0
  for (const line of result.output.split("\n")) {
    const m = /:(\d+):\d+: error/.exec(line)
    if (m === null) continue
    errors++
    const name = owner(Number(m[1]))
    if (name !== undefined) failing.add(name)
  }
  return { output: result.output, failing, errors }
}

/** Node's value of each constant, from a fresh load of the fixture. */
async function nodeValues(name: string): Promise<Record<string, unknown>> {
  return (await import(pathToFileURL(join(REPO, FIXTURES, name, "input.ts")).href)) as Record<string, unknown>
}

interface Judgement {
  readonly mod: TsirModule
  readonly checked: Translation
  readonly control: Translation
  /** The constants the run refused. */
  readonly refusedByRun: readonly string[]
  readonly emitted: readonly string[]
  /** What real Lean said about the unchecked emission (the control), all its runs. */
  readonly controlOutput: string
}

/** Judge a fixture against real Lean. `strict`: also require that what the run refuses fails in Lean (the depth margin allows a
 * refusal Lean would have accepted). The CHECKED module must elaborate with no error at all, every emitted constant holding
 * Node's value; the CONTROL (unchecked) emission of the refused constants is elaborated in chunks of at most `chunk`
 * constants (Lean stops reporting at 100 errors a run) and each must fail. */
async function judge(name: string, options: { readonly strict: boolean; readonly chunk?: number }): Promise<Judgement> {
  const mod = await extracted(name)
  const checked = translated(mod, true)
  const control = translated(mod, false)
  const exports = await nodeValues(name)
  const header = headerOf(mod)
  const namespace = namespaceOf(mod.path)
  const emittedNames = constantsOf(mod, checked).filter((o) => o.status === "emitted").map((o) => nameOf(o.id))

  // 1. the module with the refusals in place elaborates whole, and every emitted constant holds Node's value
  const guards: [string, string][] = []
  for (const c of mod.constants) {
    if (!emittedNames.includes(c.name)) continue
    for (const g of guardsOf(c.name, exports[c.name], c.type, mod)) guards.push([c.name, g])
  }
  const whole = await leanRun(header, moduleLines(mod, checked).lines, namespace, guards)
  expect(whole.output.split("\n").filter((l) => l.includes("error")).join("\n"), `${name}: the checked module`).toBe("")
  expect(whole.failing.size).toBe(0)

  // 2. what the run refuses fails in Lean when it is emitted unchecked
  let controlOutput = ""
  const refusedByRun = constantsOf(mod, checked).filter(byRun).map((o) => nameOf(o.id))
  if (options.strict && refusedByRun.length > 0) {
    const unchecked = moduleLines(mod, control)
    const chunk = options.chunk ?? 60
    const independent = unchecked.blocks.length === mod.constants.length
    const failing = new Set<string>()
    const outputs: string[] = []
    if (independent && refusedByRun.length > chunk) {
      for (let at = 0; at < refusedByRun.length; at += chunk) {
        const wanted = new Set(refusedByRun.slice(at, at + chunk))
        const body = [...unchecked.head, ...unchecked.blocks.filter((b) => wanted.has(b.name)).flatMap((b) => b.lines), ...unchecked.tail.slice(0, 1)]
        const run = await leanRun(header, body, namespace, [])
        outputs.push(run.output)
        for (const f of run.failing) failing.add(f)
      }
    } else {
      expect(refusedByRun.length, "more refusals than one Lean run reports (100 errors): chunk the fixture").toBeLessThan(90)
      const run = await leanRun(header, unchecked.lines, namespace, [])
      outputs.push(run.output)
      for (const f of run.failing) failing.add(f)
    }
    controlOutput = outputs.join("\n")
    const accepted = refusedByRun.filter((n) => !failing.has(n))
    expect(accepted, `${name}: refused by the run but accepted by real Lean when emitted unchecked`).toEqual([])
  }
  return { mod, checked, control, refusedByRun, emitted: emittedNames, controlOutput }
}

/* ------------------------------------------------------------------ *
 * The fixtures that are generated
 * ------------------------------------------------------------------ */

/** Every numeric operation of the model over a grid of operands: the integers (small, past the product limit, at and past
 * the safe limit), a non-integral number, NaN and both infinities. */
function gridSource(): string {
  const operands = ["0", "1", "-1", "2", "3037000500", "9007199254740991", "9007199254740992", "0.5", "NaN", "Infinity", "-Infinity"]
  const wrap = (v: string): string => (v.startsWith("-") ? `(${v})` : v)
  const binary: readonly (readonly [string, string, string])[] = [["add", "+", "number"], ["sub", "-", "number"], ["mul", "*", "number"], ["div", "/", "number"], ["mod", "%", "number"], ["lt", "<", "boolean"], ["le", "<=", "boolean"], ["gt", ">", "boolean"], ["ge", ">=", "boolean"], ["eq", "===", "boolean"], ["ne", "!==", "boolean"]]
  const lines = ["// Generated by constant-initialiser-17.test.ts (gridSource): every numeric operation of the model over a grid of operands."]
  operands.forEach((a, i) => operands.forEach((b, j) => {
    for (const [name, op, type] of binary) lines.push(`export const ${name}_${i}_${j}: ${type} = ${wrap(a)} ${op} ${wrap(b)}`)
    lines.push(`export const max_${i}_${j}: number = Math.max(${a}, ${b})`)
    lines.push(`export const min_${i}_${j}: number = Math.min(${a}, ${b})`)
    lines.push(`export const pow_${i}_${j}: number = Math.pow(${a}, ${b})`)
    lines.push(`export const fdiv_${i}_${j}: number = Math.floor(${wrap(a)} / ${wrap(b)})`)
  }))
  operands.forEach((a, i) => {
    for (const f of ["floor", "ceil", "trunc", "round", "abs", "sign"]) lines.push(`export const ${f}_${i}: number = Math.${f}(${a})`)
    lines.push(`export const neg_${i}: number = -${wrap(a)}`)
  })
  return `${lines.join("\n")}\n`
}

function depthSource(): string {
  const list = (n: number) => `[${Array.from({ length: n }, (_, i) => i % 7).join(", ")}]`
  const lines: string[] = [
    "// Generated by constant-initialiser-17.test.ts (depthSource): loops, list builders, call chains and operation chains of growing size.",
    "export function sumList(xs: ReadonlyArray<number>): number {",
    "  let t = 0",
    "  for (const x of xs) {",
    "    t = t + x",
    "  }",
    "  return t",
    "}",
    "export function twice(xs: ReadonlyArray<number>): number {",
    "  let t = 0",
    "  for (const x of xs) {",
    "    for (const y of xs) {",
    "      t = t + 1",
    "    }",
    "  }",
    "  return t",
    "}",
    "export function seq(xs: ReadonlyArray<number>): number {",
    "  let t = 0",
    "  for (const x of xs) {",
    "    t = t + 1",
    "  }",
    "  for (const y of xs) {",
    "    t = t + 2",
    "  }",
    "  for (const z of xs) {",
    "    t = t + 3",
    "  }",
    "  return t",
    "}",
    "export function f0(n: number): number {",
    "  return n + 1",
    "}",
  ]
  for (let k = 1; k <= 60; k++) lines.push(`export function f${k}(n: number): number {`, `  return f${k - 1}(n) + 1`, "}")
  for (const n of [8, 16, 24, 30, 40, 60, 80, 100, 300]) lines.push(`export const SUM${n}: number = sumList(${list(n)})`)
  for (const n of [10, 20, 30, 60, 80]) lines.push(`export const RED${n}: number = ${list(n)}.reduce((a, b) => a + b, 0)`)
  for (const n of [8, 16, 24, 40]) lines.push(`export const MAP${n}: number = ${list(n)}.map((x) => x + 1).length`)
  for (const n of [5, 10, 20, 30, 60]) lines.push(`export const CHAIN${n}: number = f${n}(1)`)
  for (const n of [10, 20, 26, 40, 100]) lines.push(`export const EXPR${n}: number = ${Array.from({ length: n }, (_, i) => i).join(" + ")}`)
  for (const n of [5, 10, 15, 25, 35]) lines.push(`export const TWICE${n}: number = twice(${list(n)})`)
  for (const n of [10, 30, 60]) lines.push(`export const SEQ${n}: number = seq(${list(n)})`)
  // a chain of `||` that the first operand decides: the emission is a chain of binds however far the run goes (review of T-OUT-17)
  lines.push("export const SEVEN: number = 7")
  for (const n of [10, 20, 27, 40, 60, 90]) lines.push(`export const OR${n}: boolean = ${Array.from({ length: n }, (_, i) => `SEVEN === ${i === 0 ? 7 : i + 100}`).join(" || ")}`)
  return `${lines.join("\n")}\n`
}

describe("the fixtures extracted by the untyped door are exactly the ones TypeScript rejects (T-PIPE-07)", () => {
  for (const [name, code] of Object.entries(TS_REJECTED)) {
    it(`${name}: the type-valid door refuses it (${code.source}), the untyped door extracts it`, async () => {
      const dir = `${FIXTURES}/${name}`
      const error = await extractTypeValid(`${dir}/tsconfig.json`, { repoRoot: REPO }).then(
        () => undefined,
        (e: unknown) => e,
      )
      expect(error).toBeInstanceOf(ProjectErrors)
      expect((error as ProjectErrors).errors.every((e) => code.test(e.message))).toBe(true)
      expect((await extracted(name)).path).toBe(`${dir}/input.ts`)
    })
  }
})

describe("the fixtures that are generated are the committed ones", () => {
  it("grid", () => {
    expect(readFileSync(join(REPO, FIXTURES, "grid/input.ts"), "utf8")).toBe(gridSource())
  })
  it("depthfam", () => {
    expect(readFileSync(join(REPO, FIXTURES, "depthfam/input.ts"), "utf8")).toBe(depthSource())
  })
})

/* ------------------------------------------------------------------ *
 * The headline: the constants a project writes
 * ------------------------------------------------------------------ */

describe("a constant outside the verified model is a located refusal, and the rest of the module elaborates", () => {
  const OUTSIDE: readonly [string, RegExp][] = [
    ["GROSS", /`1 - <a non-integral number>`.*non-integral/],
    ["SUM_OF_FRACTIONS", /`<a non-integral number> \+ <a non-integral number>`/],
    ["FLOORED", /Math\.floor\(<a non-integral number>\)/],
    ["BEYOND_SAFE", /`9007199254740991 \+ 1`.*safe range/],
    ["DIVIDED_BY_ZERO", /`1 \/ 0`.*division by zero/],
    ["SHARE_PLUS_ONE", /`<a non-integral number> \+ 1`/],
    ["LABEL_OF_FRACTION", /converting <a non-integral number> to a string/],
    ["OVERFLOW", /`134217728 \* 134217728`.*safe range/],
    ["LONG_TOTAL", /nests more than \d+ steps deep.*maximum recursion depth/],
  ]
  const INSIDE = ["PRICE", "TAX", "QUANTITY", "MAX_ITEMS", "SUBTOTAL", "HALF", "SHARE", "CAPPED", "LABEL", "IDS", "FITS", "SHORT_TOTAL", "product", "total", "plain"]

  it("each is refused TSL-E502 at the constant, naming the operation and where it is; its readers are TSL-E507; everything inside the model is emitted", async () => {
    const mod = await extracted("headline")
    const translation = translated(mod, true)
    const outcome = (name: string): DeclarationOutcome => translation.declarations.get(`v:${mod.path}#${name}`)!
    for (const [name, detail] of OUTSIDE) {
      const o = outcome(name)
      expect({ name, status: o.status, code: o.status === "refused" ? o.code : undefined }).toEqual({ name, status: "refused", code: "TSL-E502" })
      expect(o.status === "refused" && o.detail, name).toMatch(detail)
      // located: the declaration's own span, and the position of the failing operation inside the detail
      expect(o.span?.line, name).toBeGreaterThan(0)
    }
    {
      const gross = outcome("GROSS")
      expect(gross.status === "refused" && gross.detail).toMatch(/\(at 17:39\)/)
    }
    for (const name of ["NET", "withTax"]) {
      const o = outcome(name)
      expect(o.status === "refused" && o.code, name).toBe("TSL-E507")
    }
    for (const name of INSIDE) expect(outcome(name).status, name).toBe("emitted")
  })

  it("the unchecked emission is what failed before: Lean rejects exactly those constants, and the checked module elaborates whole with Node's values", { timeout: 900000 }, async () => {
    const j = await judge("headline", { strict: true })
    expect([...j.refusedByRun].sort()).toEqual(OUTSIDE.map(([n]) => n).sort())
    // the control (the regression): one module with the unchecked emission is not elaborated by Lean, with the two errors named in the task
    expect(j.controlOutput).toMatch(/Application type mismatch/)
    expect(j.controlOutput).toMatch(/maximum recursion depth/)
  })
})

/* ------------------------------------------------------------------ *
 * The numeric table
 * ------------------------------------------------------------------ */

describe("every numeric operation of the model, over a grid of operands, against real Lean and Node", () => {
  it("emits exactly the constants Lean evaluates (with Node's value) and refuses exactly those it rejects", { timeout: 1800000 }, async () => {
    const j = await judge("grid", { strict: true, chunk: 60 })
    const total = j.mod.constants.length
    expect(total).toBeGreaterThan(1800)
    // both sides are populated: the grid is not vacuous
    expect(j.emitted.length).toBeGreaterThan(1000)
    expect(j.refusedByRun.length).toBeGreaterThan(300)
    expect(j.emitted.length + j.refusedByRun.length).toBe(total)
  })
})

/* ------------------------------------------------------------------ *
 * The library forms, statements, optionals, collections
 * ------------------------------------------------------------------ */

/** The value Node holds, in the notation of `model-run.ts#show` (a non-integral number is `frac`), for the types the notation covers. */
function nodeShow(value: unknown): string | undefined {
  if (typeof value === "number") {
    if (Number.isNaN(value)) return "NaN"
    if (!Number.isFinite(value)) return value > 0 ? "Infinity" : "-Infinity"
    return Number.isInteger(value) ? BigInt(value).toString() : "frac"
  }
  if (typeof value === "string") return JSON.stringify(value)
  if (typeof value === "boolean") return String(value)
  if (value === undefined) return "undefined"
  if (Array.isArray(value)) {
    const items = value.map(nodeShow)
    return items.some((i) => i === undefined) ? undefined : `[${items.join(", ")}]`
  }
  return undefined
}

describe("library forms, statements, optionals and collections, against real Lean and Node", () => {
  const REFUSED_BY_RUN = [
    "HALF_THEN_ADD", "BIG_PRODUCT", "SMALL_PRODUCT", "BASE_PLUS", "LABEL_FRAC", "TPL_FRAC", "CONCAT_BIG", "MAPPED_FRAC", "FILTERED_FRAC", "REDUCED_FRAC", "AT_FRAC", "SLICED_FRAC",
    "INCLUDES_FRAC_BOTH", "INDEX_OF_FRAC", "OUT_OF_RANGE", "SUM_LIST_FRAC", "FIRST_ABOVE_FRAC", "EVENS_FRAC", "LABELLED", "GUARDED_FRAC", "MOVED_FRAC", "MOVED_CHAIN", "BOX_NONE_USE",
    "SQUARE", "NONE_BANG", "NULLISH_FRAC", "COND_TAKEN", "COND_FRAC", "SET_TWO_FRAC", "SET_HAS_FRAC", "MAP_FRAC_KEYS", "SORTED_DEFAULT", "SORTED_CMP",
  ].sort()
  /** Refused for a reason that is not the run's: a reader of a refused constant (TSL-E507). `SET_HAS` and `SET_HAS_MISS` (a literal
   * looked up in a set of numbers) are values since T-P6-181, and the run refuses `SET_HAS_FRAC` (two `frac` keys).
   * `LAST_OF` (a callee using `xs.at(-1)`, a pure facade form) is a value since T-OUT-19: the run and Lean judge it, as in the initialiser. */
  const REFUSED_OTHERWISE = ["BASE_PLUS_PLUS"]

  it("the run refuses exactly the constants Lean rejects; everything else it emits elaborates with Node's value", { timeout: 900000 }, async () => {
    const j = await judge("forms", { strict: true })
    expect([...j.refusedByRun].sort()).toEqual(REFUSED_BY_RUN)
    const others = constantsOf(j.mod, j.checked).filter((o) => o.status === "refused" && !byRun(o)).map((o) => nameOf(o.id)).sort()
    expect(others).toEqual(REFUSED_OTHERWISE)
    expect(constantsOf(j.mod, j.checked).find((o) => nameOf(o.id) === "BASE_PLUS_PLUS")).toMatchObject({ code: "TSL-E507" })
  })

  it("the reference run computes Node's own value for every constant it completes, not only a verdict", async () => {
    const mod = await extracted("forms")
    const exports = await nodeValues("forms")
    const program = indexProgram([mod])
    let compared = 0
    for (const c of mod.constants) {
      const { verdict, value } = runConstant(c, program)
      if (verdict.k !== "completes" || value === undefined && exports[c.name] !== undefined) continue
      const want = nodeShow(exports[c.name])
      if (want === undefined) continue
      expect(show(value), c.name).toBe(want)
      compared++
    }
    expect(compared).toBeGreaterThan(50)
  })
})

describe("the depth of the evaluation", () => {
  it("what Lean's evaluator rejects is refused; what it accepts is emitted up to the margin of the budget", { timeout: 900000 }, async () => {
    const j = await judge("depthfam", { strict: false })
    const status = (n: string): string => j.checked.declarations.get(`v:${j.mod.path}#${n}`)!.status
    for (const n of ["SUM8", "SUM16", "SUM24", "RED10", "RED20", "MAP8", "CHAIN5", "CHAIN20", "EXPR20", "EXPR26", "TWICE5", "TWICE10", "SEQ10", "OR10", "OR20"]) expect(status(n), n).toBe("emitted")
    // Lean fails each of these (the control of the strict run below); the run refused them all
    for (const n of ["SUM80", "SUM100", "SUM300", "RED80", "MAP40", "CHAIN60", "EXPR100", "TWICE35", "OR90"]) expect(status(n), n).toBe("refused")
    // inside Lean's limit (60 operands elaborate) but past the budget: the estimate counts the binds a chain holds even when the first operand decides it
    for (const n of ["OR40", "OR60"]) expect(status(n), n).toBe("refused")
    const run = await leanRun(headerOf(j.mod), moduleLines(j.mod, j.control).lines, namespaceOf(j.mod.path), [])
    const rejected = new Set([...run.failing].filter((n) => j.mod.constants.some((c) => c.name === n)))
    expect(rejected.size).toBeGreaterThanOrEqual(8)
    for (const n of rejected) expect(status(n), `${n} is rejected by Lean and must be refused`).toBe("refused")
    expect(run.output).toMatch(/maximum recursion depth has been reached/)
  })
})

describe("a form the reference run has no row for is refused, never emitted unchecked", () => {
  it("a constant that calls a function holding a generator block is TSL-E502 'cannot check'", () => {
    const span = { file: "input.ts", start: 0, end: 0, line: 4, column: 2 }
    const num = { k: "num" } as const
    const gen = functionOf("input.ts", "gen", { result: num, body: [{ k: "genBlock", lib: "pkg:test/gen", body: [] } as never, { k: "return", value: { k: "lit", value: 1, type: num, span } } as never] })
    const constant = { id: "v:input.ts#C", name: "C", exported: true, type: num, value: { k: "call", callee: "v:input.ts#gen", args: [], type: num, span }, span }
    const translation = translate([moduleOf("input.ts", { functions: [gen], constants: [constant as never] })])
    const outcome = translation.declarations.get("v:input.ts#C")!
    expect(outcome).toMatchObject({ status: "refused", code: "TSL-E502" })
    expect(outcome.status === "refused" && outcome.detail).toMatch(/cannot check it against the verified model|cannot check/)
    // without the run the constant is only a reader of the callee the translator cannot emit (TSL-E507)
    expect(translated(moduleOf("input.ts", { functions: [gen], constants: [constant as never] }), false).declarations.get("v:input.ts#C")).toMatchObject({ status: "refused", code: "TSL-E507" })
  })
})
