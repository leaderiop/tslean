import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { DeclaredLeaf, TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { RESULT_LOCAL, programTypeTable, valuePlaceKey } from "@ts-lean/tsir"
import { encodeFunction, stringBound } from "../src/encode.ts"
import { replayCounterexample } from "../src/reify.ts"
import { solveQueries } from "../src/solve.ts"
import { inProcessTarget } from "./support/in-process-target.ts"
import { SOLVER_TEST_TIMEOUT_MS, SOLVER_TIMEOUT_MS } from "./support/solver-bound.ts"

/* T-P6-678: the search is inside the declared type, where the TSIR has a wider one, and an input outside it confirms nothing. */

const SP = { file: "index.ts", start: 0, end: 0, line: 1, column: 1 }
const x = <T>(value: unknown): T => value as T
const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const variable = (ref: string, type: TsirType): TsirExpr => x({ k: "var", ref, type, span: SP })
const atLeast = (n: number): TsirExpr => x({ k: "num", op: "ge", args: [variable(RESULT_LOCAL, NUM), { k: "lit", value: n, type: { k: "lit", value: n }, span: SP }], type: { k: "bool" }, span: SP })

/** `f(p: type)` with `ensures __result >= least`; the body returns `value`. */
const moduleOf = (type: TsirType, value: TsirExpr, least: number, types: readonly unknown[] = []): TsirModule => x({
  path: "index.ts", types, constants: [], externals: [], assumptions: [],
  functions: [{
    id: "v:index.ts#f", name: "f", exported: true, typeParams: [], params: [{ id: "l:p", name: "p", type }], result: NUM, throws: null,
    effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] }, ownership: null, span: SP,
    specs: { requires: [], ensures: [atLeast(least)] }, body: [{ k: "return", value, span: SP }],
  }],
})
const same = (least: number): TsirModule => moduleOf(NUM, variable("l:p", NUM), least)
const at = (...path: (string | number)[]): string => valuePlaceKey({ owner: "v:index.ts#f", path })
const declaring = (leaf: DeclaredLeaf, key = at(0)) => new Map([[key, leaf]])
const small: DeclaredLeaf = { k: "values", values: [1, 2] }
/** The assertions that the declared values add to the script. */
const added = (module: TsirModule, declared: ReadonlyMap<string, DeclaredLeaf>): string => {
  const plain = new Set(encodeFunction(module, "f", 3).script.split("\n"))
  return encodeFunction(module, "f", 3, undefined, declared).script.split("\n").filter((line) => !plain.has(line)).join("\n")
}

const dir = mkdtempSync(join(tmpdir(), "tsl-smt-declared-"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))
const path = join(dir, "index.ts")
writeFileSync(path, "export function f(p: number): number { return p }\n")

describe("the encoding", () => {
  it("allows an input the values of its declared type only", () => {
    expect(added(same(1), declaring(small))).toMatch(/\(or \(= \S+ \(jsInt 1\)\) \(= \S+ \(jsInt 2\)\)\)/)
    const text = added(moduleOf(STR, variable("l:p", STR), 1), declaring({ k: "text", texts: ["ab", "c", "d"], holes: ["string", "number"] }))
    for (const part of ["seq.prefixof", "seq.suffixof", "seq.contains"]) expect(text).toContain(part)
    expect(text).toMatch(/\(>= \(seq\.len \S+\) 5\)/)
  })

  it("does so in an element, a field and an alias, and says nothing of a type that nobody can read", () => {
    const record = { k: "record", id: "t:index.ts#R", name: "R", exact: true, span: SP, fields: [{ name: "n", type: NUM, optional: false }] }
    const R: TsirType = x({ k: "ref", decl: "t:index.ts#R" })
    const ofField = (type: TsirType, value: TsirExpr, types: readonly unknown[]): TsirModule => moduleOf(type, value, 1, types)
    const field: TsirExpr = x({ k: "field", obj: variable("l:p", R), name: "n", type: NUM, span: SP })
    const inField = declaring(small, valuePlaceKey({ owner: "t:index.ts#R", path: ["n"] }))
    expect(added(ofField(R, field, [record]), inField)).toMatch(/\(= \(\S*n\S* \S+\) \(jsInt 2\)\)/)
    const list: TsirType = x({ k: "array", elem: NUM, readonly: true })
    const first: TsirExpr = x({ k: "field", obj: variable("l:p", list), name: "length", type: NUM, span: SP })
    expect(added(ofField(list, first, []), declaring(small, at(0, "[]")))).toMatch(/\(=> \(< 2 \(seq\.len \S+\)\) \(or \(= \(seq\.nth \S+ 2\) \(jsInt 1\)\)/)
    const alias = { k: "alias", id: "t:index.ts#A", name: "A", span: SP, target: NUM }
    const A: TsirType = x({ k: "ref", decl: "t:index.ts#A" })
    expect(added(ofField(A, variable("l:p", A), [alias]), declaring(small, valuePlaceKey({ owner: "t:index.ts#A", path: [] })))).toContain("(jsInt 2)")
    for (const leaf of [{ k: "unread", why: "because" }, { k: "several", of: [small] }] as const) expect(added(same(1), declaring(leaf))).toBe("")
  })

  it("lets a text be as long as the shortest one of its type", () => {
    const module = moduleOf(STR, variable("l:p", STR), 1)
    const boundOf = (leaf: DeclaredLeaf) => stringBound(module.functions[0]!, undefined, 3, programTypeTable([module]), declaring(leaf))
    expect(boundOf({ k: "text", texts: ["twelve chars", ""], holes: ["string"] })).toEqual(boundOf({ k: "text", texts: ["twelve char", ""], holes: ["number"] }))
    expect(boundOf({ k: "text", texts: ["twelve chars", ""], holes: ["string"] })).not.toEqual(boundOf({ k: "text", texts: ["", ""], holes: ["string"] }))
  })
})

describe("the replay", { timeout: SOLVER_TEST_TIMEOUT_MS }, () => {
  const solved = async (least: number, declared?: ReadonlyMap<string, DeclaredLeaf>) => {
    const query = (await solveQueries(same(least), "f", 3, { timeoutMs: SOLVER_TIMEOUT_MS, ...(declared === undefined ? {} : { declared }) })).find(({ name }) => name !== "no-fail")!
    return query
  }
  const replayed = async (least: number, declared: ReadonlyMap<string, DeclaredLeaf>, refine?: number) => {
    // The model of a solver that knows nothing of the type.
    const query = await solved(least)
    if (query.kind !== "counterexample") throw new Error(query.kind)
    return replayCounterexample(path, same(least), "f", { model: query.model, depth: query.depth, query: "spec", exact: true }, { target: inProcessTarget(), declared, timeoutMs: SOLVER_TIMEOUT_MS, ...(refine === undefined ? {} : { refine }) })
  }

  it("the solver finds a value of the type, or that there is none", async () => {
    expect(await solved(1, declaring(small))).toMatchObject({ kind: "bounded" })
    expect(await solved(2, declaring(small))).toMatchObject({ kind: "counterexample" })
  })

  it("an input outside the type is run as one of the type, and confirms only by itself", async () => {
    // Without a further model: the input itself is made one of the type.
    expect(await replayed(3, declaring(small), 0)).toMatchObject({ confirmed: true, args: [expect.toSatisfy((n) => n === 1 || n === 2)] })
    expect(await replayed(1, declaring(small))).toMatchObject({ confirmed: false, reason: expect.stringMatching(/^not replayed: `p` is .*, which its declared type does not have/) })
  })

  it("a parameter that the model leaves out gets a value of its type, and that input is the model's own", async () => {
    const module = moduleOf(NUM, x({ k: "lit", value: 0, type: { k: "lit", value: 0 }, span: SP }), 1)
    const found = await replayCounterexample(path, module, "f", { model: "(model )", depth: 3, query: "spec", exact: true }, { target: inProcessTarget(), declared: declaring(small), timeoutMs: SOLVER_TIMEOUT_MS, refine: 0 })
    expect(found).toMatchObject({ confirmed: false, args: [expect.toSatisfy((n) => n === 1 || n === 2)], defaulted: ["p"] })
    expect(found.reason).not.toContain("not replayed")
  })

  it("an input of which nobody can say it is not run", async () => {
    expect(await replayed(1, declaring({ k: "unread", why: "because" }))).toMatchObject({ confirmed: false, reason: expect.stringMatching(/^not replayed: `p` is .*, and whether a caller can pass it is not known: because/) })
  })
})
