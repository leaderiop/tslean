import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { collectExternalSignatures } from "../src/externals.ts"
import { errorTypeOf } from "../src/funs.ts"
import { indexProgram } from "../src/program.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import * as js from "./fixtures/fresh-shapes/input.ts"
import * as shapes from "../../front/test/fixtures/fresh-shapes/input.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-SRC-04 (D-09): the shapes the freshness predicates stopped refusing agree with Node.
 *
 * The three predicates (`isAllocation`, `isFreshTemporary`, `isFreshAllocation`) became
 * `isFreshStorage` / `isUniquelyOwned` of `value-sources.ts`; every shape they now admit is run here, two ways.
 *
 * (1) Node-vs-Lean. The admissions that reach the emitted Lean in production are the TSL-E313 ones: a
 *     mutating call on fresh storage reached through `||`, `&&`, `?:` or `as`. Their expected values are
 *     computed HERE by running `fixtures/fresh-shapes/input.ts` in Node and `#guard`ed against the emitted
 *     Lean (at least three rows per shape, an empty input among them). `Map#set` and `Set#add` lower to opaque
 *     externals; the probe defines each on the `JsMap` / `JsSet` model (their real behaviour, as
 *     `collection-constructors.test.ts` does), so the translated STRUCTURE (`||`, `&&`, `?:`, the mutation of the
 *     fresh receiver, the read of the result) is what the guard checks.
 * (2) Node-vs-claim. A mutation of a PARAMETER or of a reassigned LOCAL (the TSL-E300 / TSL-E301 admissions) is still
 *     refused at lowering by TSL-E313 / TSL-E314 in production (the Lean value semantics has no in-place update,
 *     T-P0-47), so no Lean exists to disagree with Node: each such shape is asserted refused with no emission (a
 *     push on an owned, non-escaping local is a rebinding since T-P2-31, and its Lean is `#guard`ed against Node),
 *     and the ownership claim itself is checked against Node on the front fixture: an admitted shape leaves
 *     every other name untouched, and the aliases a refused control would corrupt are visible in Node.
 *
 * A shape whose Lean disagrees with Node is never waived (D-09): its widening is reverted. */

const DIR = "packages/translate/test/fixtures/fresh-shapes"
const INPUT = `${DIR}/input.ts`
const FRONT_DIR = "packages/front/test/fixtures/fresh-shapes"

const isFrac = (v: number): boolean => Number.isFinite(v) && !Number.isInteger(v)

function num(v: number): string {
  if (Number.isNaN(v)) return ".nan"
  if (v === Infinity) return ".posInf"
  if (v === -Infinity) return ".negInf"
  if (isFrac(v)) return ".frac"
  expect(Number.isSafeInteger(v)).toBe(true)
  return `(.int (${Object.is(v, -0) ? 0 : v}))`
}
const nums = (xs: readonly number[]): string => `([${xs.map(num).join(", ")}] : List JsNum)`
function str(s: string): string {
  const units: number[] = []
  for (let i = 0; i < s.length; i += 1) units.push(s.charCodeAt(i))
  return `(JsString.ofUnits #[${units.join(", ")}])`
}
const strs = (xs: readonly string[]): string => `([${xs.map(str).join(", ")}] : List JsString)`
const bool = (b: boolean): string => (b ? "true" : "false")

const ok = (call: string, expected: string): string => `#guard match (${call}).run with | some (.ok r) => r == ${expected} | _ => false`

const NUM_ROWS: readonly (readonly number[])[] = [[], [0], [7], [3, 1, 2], [5, -1, 0, 5], [10, 9, 1], [-3, -2, -1], [2, 2, 2], [1, 0, 3, 0, 9]]
const STR_ROWS: readonly (readonly [readonly string[], readonly string[]])[] = [
  [[], []],
  [["b"], []],
  [[], ["b"]],
  [["b", "a"], ["c"]],
  [["b", "a", "b"], ["a", "c"]],
  [["10", "9", "1"], ["2"]],
  [["😀", "\ud800", ""], ["a"]],
]

/** The `#guard` rows of every guardable shape. */
function guards(): string[] {
  const out: string[] = []
  const e = "(ε := Empty)"
  for (const xs of NUM_ROWS) {
    out.push(ok(`logicSortNums ${e} ${nums(xs)}`, nums(js.logicSortNums(xs))))
    out.push(ok(`logicCastSorted ${e} ${nums(xs)}`, nums(js.logicCastSorted(xs))))
    out.push(ok(`logicSliceSorted ${e} ${nums(xs)}`, nums(js.logicSliceSorted(xs))))
    out.push(ok(`logicFilterSorted ${e} ${nums(xs)}`, nums(js.logicFilterSorted(xs))))
    out.push(ok(`castSortNums ${e} ${nums(xs)}`, nums(js.castSortNums(xs))))
    for (const ys of [[], [4], [9, 8], [1, 1]]) {
      out.push(ok(`logicAndSortNums ${e} ${nums(xs)} ${nums(ys)}`, nums(js.logicAndSortNums(xs, ys))))
      out.push(ok(`logicConcatSorted ${e} ${nums(xs)} ${nums(ys)}`, nums(js.logicConcatSorted(xs, ys))))
      for (const c of [true, false]) {
        out.push(ok(`logicNested ${e} ${bool(c)} ${nums(xs)} ${nums(ys)}`, nums(js.logicNested(c, xs, ys))))
        out.push(ok(`condSortNums ${e} ${bool(c)} ${nums(xs)} ${nums(ys)}`, nums(js.condSortNums(c, xs, ys))))
      }
    }
  }
  // `Map#set` / `Set#add` are externals that throw nothing (T-P6-322).
  for (const k of ["", "a", "😀"]) {
    for (const v of [0, 5, -1]) {
      for (const c of [true, false]) out.push(ok(`condMapSize ${e} ${bool(c)} ${str(k)} ${num(v)}`, num(js.condMapSize(c, k, v))))
      out.push(ok(`chainMapSize ${e} ${str(k)} ${num(v)}`, num(js.chainMapSize(k, v))))
    }
  }
  for (const x of [0, -0, 1, 7, NaN]) for (const c of [true, false]) out.push(ok(`condSetSize ${e} ${bool(c)} ${num(x)}`, num(js.condSetSize(c, x))))
  for (const [a, b] of STR_ROWS) {
    out.push(ok(`logicSortStrs ${e} ${strs(a)} ${strs(b)}`, strs(js.logicSortStrs(a, b))))
    out.push(ok(`logicFilterStrs ${e} ${strs(a)} ${strs(b)}`, strs(js.logicFilterStrs(a, b))))
  }
  return out
}

async function extract(): Promise<{ readonly input: TsirModule; readonly outcomes: readonly { readonly decl: string; readonly status: string; readonly codes: readonly string[] }[] }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  return { input: program.modules.find((m) => m.path === INPUT) as TsirModule, outcomes }
}

describe("T-SRC-04 admitted shapes agree with Node", () => {
  it("every TSL-E313 admission extracts, lowers to the facade and matches Node in the real compiler", { timeout: 600000 }, async () => {
    const { input, outcomes } = await extract()
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${INPUT}#`) && o.status !== "extracted")).toEqual([])
    const emitted = moduleText(input).join("\n")
    // The sort rows are the facade (evaluable); only Map#set / Set#add stay opaque externals (no guard for them).
    expect(emitted).toContain("TsLean.Array.sort ")
    expect(emitted).toContain("TsLean.Array.sortDefaultStr ")
    expect(emitted).not.toContain("ext_es_Array_prototype")
    const externals = collectExternalSignatures([input])
    expect([...new Set(externals.map((sig) => sig.name.replace(/_[0-9a-f]{8}$/, "")))].sort()).toEqual(["ext_es_Map_prototype_set", "ext_es_Set_prototype_add"])
    const rows = guards()
    expect(rows.length).toBeGreaterThan(250)
    // Every guardable shape has at least three rows, an empty input among them.
    const emptyInput = (name: string): RegExp => (name.endsWith("Size") ? /\(JsString\.ofUnits #\[\]\)|\(\.int \(0\)\)/ : /\(\[\] : List/)
    for (const fn of input.functions) {
      const own = rows.filter((r) => r.includes(`(${fn.name} `))
      expect(own.length, fn.name).toBeGreaterThanOrEqual(3)
      expect(own.some((r) => emptyInput(fn.name).test(r)), `${fn.name} has an empty-input row`).toBe(true)
    }
    // The two externals, implemented on the model (their real behaviour: `JsMap.set`, `JsSet.add`).
    const defined = externals.map((sig) => {
      const body = sig.name.startsWith("ext_es_Map_prototype_set_") ? "pure (p0.set (.str p1) p2)" : sig.name.startsWith("ext_es_Set_prototype_add_") ? "pure (p0.add (.num p1))" : undefined
      if (body === undefined) throw new Error(`unexpected external ${sig.name}`)
      return `${sig.decl.replace(/^opaque /, "def ")} := ${body}`
    })
    const header = HEADER([input]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")
    const text = `${header}\nnamespace TsLeanCorpus.External\n${defined.join("\n")}\nend TsLeanCorpus.External\n${emitted}\nopen ${namespacePrefix(INPUT)}\n${rows.join("\n")}\n`
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a wrong expectation is rejected by the same probe", { timeout: 600000 }, async () => {
    const { input } = await extract()
    // `[10, 9, 1].sort()` of strings, `(a, b) => a - b` of numbers: sorted ascending, never the input order.
    expect(js.logicSortNums([3, 1, 2])).toEqual([1, 2, 3])
    expect(js.logicSortStrs(["b", "a"], [])).toEqual(["a", "b"])
    const wrong = [
      ok(`logicSortNums (ε := Empty) ${nums([3, 1, 2])}`, nums([3, 1, 2])),
      ok(`logicSortStrs (ε := Empty) ${strs(["b", "a"])} ${strs([])}`, strs(["b", "a"])),
      // `||` returns its (truthy) left operand: sorting the right one is a different program.
      ok(`logicSortNums (ε := Empty) ${nums([3, 1, 2])}`, nums([0])),
    ]
    const header = HEADER([input])
    const own = collectExternalSignatures([input]).filter((sig) => !header.includes(` ${sig.name} `)).map((sig) => sig.decl)
    for (const row of wrong) {
      const result = await lean(`${header}\nnamespace TsLeanCorpus.External\n${own.join("\n")}\nend TsLeanCorpus.External\n${moduleText(input).join("\n")}\nopen ${namespacePrefix(INPUT)}\n${row}\n`)
      expectRejected(result, FALSE_GUARD, { about: row })
    }
  })

  it("every reassigned-local and parameter admission is still refused at lowering in production: no Lean is emitted for it", async () => {
    const { outcomes } = await recorded(`${FRONT_DIR}/tsconfig.json`)
    const outcome = (name: string) => outcomes.find((o) => o.decl === `v:${FRONT_DIR}/input.ts#${name}`)
    const refusedBy = new Map<string, readonly string[]>([
      // T-P2-31: an assigned local is not an owned local builder (the other `*Fresh` locals are: see the next test).
      ["reassignFresh", ["TSL-E313"]],
      // The caller of a parameter-mutating callee: the callee is refused (TSL-E313 / TSL-E314), so the caller is too (TSL-E217).
      ...["ctorArg", "condArg", "castArg", "logicArg", "sortArg", "setArg", "literalArg"].map((n) => [n, ["TSL-E217"]] as const),
    ])
    for (const [name, codes] of refusedBy) expect(outcome(name), name).toMatchObject({ status: "refused", codes })
    // The TSL-E313 admissions DO extract (this is where the widening reaches the Lean).
    for (const name of ["logicTemp", "logicTempSorted", "logicAndTempSorted", "condTemp", "castTemp"]) expect(outcome(name), name).toMatchObject({ status: "extracted" })
  })

  it("T-P2-31: the fresh local builders extract (a push on an owned, non-escaping local is a rebinding) and agree with Node", { timeout: 600000 }, async () => {
    const { program, outcomes } = await recorded(`${FRONT_DIR}/tsconfig.json`)
    const builders = ["condFresh", "sliceFresh", "castFresh", "logicFresh", "concatFresh", "mapFresh", "sortFresh", "literalFresh"]
    for (const name of builders) expect(outcomes.find((o) => o.decl === `v:${FRONT_DIR}/input.ts#${name}`), name).toMatchObject({ status: "extracted", codes: [] })
    const mod = program.modules.find((m) => m.path === `${FRONT_DIR}/input.ts`) as TsirModule
    const text = moduleText(mod).join("\n")
    // A function that throws nothing is generic in its error type (`{ε : Type}`), the others have a fixed one.
    const call = (name: string): string => (text.includes(`def ${name} {ε : Type}`) ? `${name} (ε := Empty)` : name)
    const rows: string[] = [ok(call("castFresh"), nums(shapes.castFresh())), ok(call("sortFresh"), nums(shapes.sortFresh())), ok(call("literalFresh"), nums(shapes.literalFresh()))]
    for (const c of [true, false]) rows.push(ok(`${call("condFresh")} ${bool(c)}`, nums(shapes.condFresh(c))))
    for (const xs of NUM_ROWS) {
      rows.push(ok(`${call("sliceFresh")} ${nums(xs)}`, nums(shapes.sliceFresh([...xs]))))
      rows.push(ok(`${call("logicFresh")} ${nums(xs)}`, nums(shapes.logicFresh([...xs]))))
      rows.push(ok(`${call("mapFresh")} ${nums(xs)}`, nums(shapes.mapFresh([...xs]))))
      rows.push(ok(`${call("concatFresh")} ${nums(xs)} ${nums([4, 5])}`, nums(shapes.concatFresh([...xs], [4, 5]))))
    }
    // The front fixture is not in the corpus: its other declarations' externals are declared here (opaque; no row calls them).
    const header = HEADER([mod])
    const own = collectExternalSignatures([mod]).filter((sig) => !header.includes(` ${sig.name} `)).map((sig) => sig.decl)
    const prelude = `${header}\nnamespace TsLeanCorpus.External\n${own.join("\n")}\nend TsLeanCorpus.External\n${text}\nopen ${namespacePrefix(mod.path)}`
    const result = await lean(`${prelude}\n${rows.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    // control: a dropped push would return the slice alone
    const wrong = ok(`${call("sliceFresh")} ${nums([3])}`, nums([3]))
    expectRejected(await lean(`${prelude}\n${wrong}\n`), FALSE_GUARD)
  })
})

/** The ownership claim against Node: an admitted shape leaves every name the caller holds untouched. */
describe("T-SRC-04 the ownership claim, run in Node", () => {
  const ROWS: readonly (readonly number[])[] = [[], [1], [3, 1, 2], [0, 0]]
  const copy = <T>(xs: readonly T[]): T[] => [...xs]

  it("TSL-E300 admissions write only storage no other name holds", () => {
    for (const xs of ROWS) {
      for (const c of [true, false]) {
        const input = copy(xs)
        expect(shapes.condFresh(c), "condFresh").toEqual([1])
        expect(shapes.reassignFresh(c)).toEqual(c ? [2] : [1, 2])
        expect(shapes.sliceFresh(input)).toEqual([...xs, 1])
        expect(input, "sliceFresh left its source alone").toEqual(xs)
      }
      const a = copy(xs)
      const b = copy(xs)
      expect(shapes.concatFresh(a, b)).toEqual([...xs, ...xs, 1])
      expect([a, b], "concatFresh left both sources alone").toEqual([xs, xs])
      const m = copy(xs)
      expect(shapes.mapFresh(m)).toEqual([...xs.map((x) => x + 1), 1])
      expect(m, "mapFresh left its source alone").toEqual(xs)
    }
    expect(shapes.castFresh()).toEqual([1, 2, 3])
    for (const xs of ROWS) {
      const input = copy(xs)
      expect(shapes.logicFresh(input)).toEqual([...xs, 2])
      expect(input, "logicFresh left its source alone").toEqual(xs)
    }
    expect(shapes.sortFresh()).toEqual([1, 2, 3, 4])
    expect(shapes.literalFresh()).toEqual([1])
  })

  it("TSL-E300 controls: the aliases a refused shape would corrupt are real", () => {
    // A conditional with a shared arm, a returned operand, a cast, a rebinding: the write reaches the caller's array.
    const xs = [3, 1]
    shapes.condShared(true, xs)
    expect(xs, "condShared wrote the caller's array").toEqual([3, 1, 1])
    const ys = [3, 1, 2]
    shapes.sortShared(ys)
    expect(ys, "sortShared sorted the caller's array in place and pushed onto it").toEqual([1, 2, 3, 1])
    const zs = [5]
    shapes.castShared(zs)
    expect(zs).toEqual([5, 1])
    const ws = [5]
    shapes.reassignShared(false, ws)
    expect(ws).toEqual([5, 2])
    // A fresh copy of a container still holds its source's ELEMENTS: writing through one writes the other.
    const items = [{ n: 0 }]
    shapes.sliceElementWrite(items, { n: 5 })
    expect(items[0]!.n, "sliceElementWrite wrote the element `items` still holds").toBe(1)
  })

  it("TSL-E313 admissions and controls", () => {
    expect(shapes.logicTemp([5, 6])).toBe(3)
    expect(shapes.logicTemp([])).toBe(1)
    const xs = [3, 1, 2]
    expect(shapes.logicTempSorted(xs)).toEqual([1, 2, 3])
    expect(shapes.logicAndTempSorted(xs)).toEqual([1, 2, 3])
    expect(xs, "the sorted array is a copy").toEqual([3, 1, 2])
    expect(shapes.castTemp()).toEqual([1, 2, 3])
    expect(shapes.condTemp(true)).toBe(2)
    // Controls: the mutated operand is the caller's array.
    const shared = [2, 1]
    shapes.condSharedTemp(true, shared)
    expect(shared).toEqual([2, 1, 1])
    shapes.logicSharedTemp(shared)
    expect(shared).toEqual([2, 1, 1, 2])
    const sorted = [3, 1]
    shapes.sortSharedTemp(sorted)
    expect(sorted).toEqual([1, 3, 1])
  })

  it("TSL-E301 admissions pass nothing the caller holds; the controls that alias corrupt it", () => {
    for (const run of [shapes.ctorArg, shapes.setArg, shapes.sortArg, shapes.castArg, shapes.logicArg, shapes.literalArg]) expect(run()).toBe(1)
    expect(shapes.condArg(true)).toBe(1)
    expect(shapes.condArg(false)).toBe(1)
    // wrapArg: `touchWrap({ inner: a })` writes `a`.
    const a = { n: 0 }
    expect(shapes.wrapArg(a)).toBe(1)
    expect(a.n, "the fresh wrapper held the caller's item").toBe(1)
    // A conditional / cast of a shared array: the callee pushes onto the caller's array.
    const xs = [0]
    expect(shapes.condSharedArg(true, xs)).toBe(2)
    expect(shapes.castSharedArg(xs)).toBe(3)
    // Conservative controls: the shared value is held, but the callee's write is to the container's own slots, so
    // Node shows no aliasing here (an over-refusal, loud: D-09 "every divergence over-refuses").
    const held = { n: 7 }
    expect(shapes.mapSetHoldsArg(held)).toBe(7)
    expect(shapes.fillHoldsArg(held)).toBe(7)
    expect(shapes.sliceHoldsArg([{ n: 1 }])).toBe(1)
    expect(shapes.concatHoldsArg([1], [2])).toBe(1)
  })
})

/** T-P0-48: the interior assignment TSL-E314 re-admits, in the real Lean compiler against a fresh Node run.
 *
 * The front end admits a depth-1 field assignment (`o.f = v`, `o.f += v`) on a `let` record local initialised
 * by fresh storage whose every other use is a field or index read or `return o`
 * (`packages/front/src/lower/receiver-mutation.ts#admittedInteriorAssignments`, a freshness admission like the ones above; the shapes it still refuses are
 * pinned in `packages/front/test/receiver-mutation.test.ts`). The emission is the root rebinding
 * `o := { o with f := v }` the whole-local form already had. Every function of the fixture is extracted (none
 * refused), run in Node here, and each row's Node value is a `#guard` on the emitted Lean. */

const INTERIOR_DIR = "packages/front/test/fixtures/receiver-mutation/interior"
const INTERIOR_REL = `${INTERIOR_DIR}/input.ts`

interface InteriorRow {
  readonly fn: string
  readonly args: readonly unknown[]
  /** Node's documented answer (checked against the fresh run). */
  readonly node: unknown
  /** Compare this field of the returned record (the record type has no `DecidableEq` to compare whole). */
  readonly field?: string
}

const INTERIOR_ROWS: readonly InteriorRow[] = [
  // the acceptance shape: `let o = { n: 0 }; o.n += 1; return o` is `{ n: 1 }`
  { fn: "readmitBump", args: [], node: 1, field: "n" },
  { fn: "readmitFields", args: [4], node: 25 },
  { fn: "readmitFields", args: [-30], node: -9 },
  { fn: "readmitFields", args: [NaN], node: NaN },
  { fn: "readmitBranch", args: [true], node: 5 },
  { fn: "readmitBranch", args: [false], node: 3 },
  { fn: "readmitLoop", args: [3], node: 303 },
  { fn: "readmitLoop", args: [0], node: 0 },
  { fn: "readmitInLambda", args: [[1, 2, 3]], node: [2, 4, 6] },
  { fn: "readmitInLambda", args: [[]], node: [] },
  { fn: "readmitConditionalInit", args: [true], node: 11 },
  { fn: "readmitConditionalInit", args: [false], node: 12 },
  // a cast of a plain literal is still the fresh allocation (review F3)
  { fn: "readmitCast", args: [], node: 5 },
]

/** A JS value as a Lean term of the model (integers, NaN and arrays of them: all this fixture returns). */
function interiorTerm(v: unknown): string {
  if (typeof v === "boolean") return v ? "true" : "false"
  if (typeof v === "number") {
    if (Number.isNaN(v)) return "TsLean.JsNum.nan"
    if (!Number.isInteger(v)) throw new Error(`no exact Lean term for ${v}`)
    return `(TsLean.JsNum.int ${v < 0 ? `(${BigInt(v)})` : BigInt(v)})`
  }
  if (Array.isArray(v)) return `[${v.map(interiorTerm).join(", ")}]`
  throw new Error(`no Lean term for ${String(v)}`)
}

async function interiorFixture(): Promise<{ readonly mod: TsirModule; readonly generic: ReadonlySet<string> }> {
  const { program, outcomes } = await recorded(`${INTERIOR_DIR}/tsconfig.json`)
  const mine = outcomes.filter((o) => o.decl.startsWith(`v:${INTERIOR_REL}#`))
  expect(mine.map((o) => o.decl.split("#")[1]).sort()).toEqual([...new Set(INTERIOR_ROWS.map((r) => r.fn))].sort())
  expect(mine.filter((o) => o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === INTERIOR_REL) as TsirModule
  const index = indexProgram([mod])
  const generic = new Set(mod.functions.filter((f) => errorTypeOf(f, index.throws(f.id as string)) === "generic").map((f) => f.name))
  return { mod, generic }
}

const interiorCall = (fn: string, args: readonly unknown[], generic: ReadonlySet<string>): string =>
  `(${fn}${generic.has(fn) ? " (ε := Empty)" : ""}${args.map((a) => ` ${interiorTerm(a)}`).join("")})`

describe("T-P0-48 re-admitted interior assignment: Lean agrees with Node", () => {
  it("every re-admitted function is extracted, emitted as the root rebinding, and its Lean value is the Node value", { timeout: 600000 }, async () => {
    const { mod, generic } = await interiorFixture()
    const exports = (await import(pathToFileURL(join(REPO, INTERIOR_REL)).href)) as Record<string, (...xs: unknown[]) => unknown>
    const guards = INTERIOR_ROWS.map((row) => {
      const result = exports[row.fn]!(...row.args)
      const node = row.field === undefined ? result : (result as Record<string, unknown>)[row.field]
      expect(node, `${row.fn}(${JSON.stringify(row.args)})`).toEqual(row.node)
      const value = row.field === undefined ? "v" : `v.${row.field}`
      return `-- ${row.fn}(${row.args.map((a) => JSON.stringify(a)).join(", ")}): Node ${JSON.stringify(node)}\n#guard (match ${interiorCall(row.fn, row.args, generic)}.run with | some (.ok v) => decide (${value} = ${interiorTerm(node)}) | _ => false)`
    })
    const emitted = moduleText(mod).join("\n")
    expect(emitted).toContain("o := { o with n :=")
    const open = `open ${namespacePrefix(INTERIOR_REL)}`
    const run = await lean(`${HEADER([mod])}\n${emitted}\n${open}\n${guards.join("\n")}\n`, { name: "ProbeInteriorAssignment" })
    expect(run.output).not.toContain("error")
    expect(run.status).toBe(0)
    // Control: the value from before the update (`readmitBump().n` = 0) is rejected by the same probe.
    const wrong = `#guard (match ${interiorCall("readmitBump", [], generic)}.run with | some (.ok v) => decide (v.n = ${interiorTerm(0)}) | _ => false)`
    const control = await lean(`${HEADER([mod])}\n${emitted}\n${open}\n${wrong}\n`, { name: "ProbeInteriorAssignment" })
    expectRejected(control, FALSE_GUARD)
  })
})
