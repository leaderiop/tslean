import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { defectLog } from "../src/defect-log.ts"
import { MOST_DEFECTS } from "../src/defects.ts"
import { leanKey } from "../src/lean-key.ts"
import { TranslatorRefusal } from "../src/refusal.ts"
import type { DeclarationScope } from "../src/scope.ts"
import { emissionLog, translate } from "../src/translation.ts"
import type { Translation } from "../src/translation.ts"
import { readTsirGoldens } from "./support/golden-source.ts"
import { defectsOf } from "./support/no-defects.ts"
import { planting } from "./support/planted.ts"
import type { Plant } from "./support/planted.ts"
import { functionOf, moduleOf } from "./support/translate-one.ts"

/** T-P6-464: an error of the translator itself, met while it emits one function or constant, refuses that declaration `TSL-E599` and its users
 * `TSL-E507`. The rest of the program is what it is when the declaration is refused for any other reason. */

const GOLDENS = join(import.meta.dirname, "../../../fixtures/golden/tsir")
/** Three modules of the corpus read anew: no table of the translator knows a node of them. */
const PATHS = ["apps/matcher-union.ts", "apps/matcher-refs.ts", "apps/matcher.ts"]
const NUM = { k: "num" } as const
const corpus = (): readonly TsirModule[] => {
  const { modules } = readTsirGoldens(GOLDENS)
  const wanted = new Set<string>(PATHS)
  for (const module of modules) if (wanted.has(module.path)) for (const used of modules) if (JSON.stringify(module).includes(`:${used.path}#`)) wanted.add(used.path)
  return modules.filter((m) => wanted.has(m.path))
}

/** Everything of a translation but its defects. */
const all = ({ defects: _, modules, declarations, ...rest }: Translation): string => JSON.stringify({ ...rest, modules: [...modules], declarations: [...declarations] })

const overflow = (): never => {
  const deeper = (): number => 1 + deeper()
  return deeper() as never
}
const thrownBy = (run: () => never): unknown => {
  try {
    return run()
  } catch (error) {
    return error
  }
}
const ERRORS: readonly (readonly [string, () => unknown, RegExp])[] = [
  ["an error", () => new Error("planted"), /^a defect of ts-lean, not of the program: planted$/],
  ["a stack overflow", () => thrownBy(overflow), /^ts-lean ran out of stack in this declaration \(RangeError: Maximum call stack size exceeded\)\. This is not a missing feature/],
]

it("a plant leaves nothing of itself in the emission log, which the next test files of the worker share", () => {
  planting(new Map(), () => translate(corpus()))
  expect(Object.keys(emissionLog)).toEqual([...emissionLog.keys()].map(String))
})

describe("the rest of the program is as if the declaration were refused for any other reason", () => {
  it.each(ERRORS)("%s in each emission of three modules, at five depths", { timeout: 300_000 }, (_, error, says) => {
    const modules = corpus()
    const clean = translate(modules)
    const ids = [...emissionLog]
    expect(ids.length).toBeGreaterThan(10)
    const { operations } = planting(new Map(), () => translate(modules), new Set(ids))
    for (const id of ids) {
      const steps = operations.get(id)!
      expect(steps, id).toBeGreaterThan(5)
      let wanted: string | undefined
      for (const at of [1, 0.25, 0.5, 0.75, 1].map((part, i) => (i === 0 ? 1 : Math.round(part * steps)))) {
        const { result, defects } = defectsOf(() => planting(new Map([[id, { at, error }]]), () => translate(modules)).result)
        expect(defects, `${id} at ${at} of ${steps}`).toEqual(result.defects)
        expect(result.defects.map((d) => [d.id, d.module])).toEqual([[id, clean.declarations.get(id)!.module]])
        const { detail } = result.defects[0]!
        expect(detail).toMatch(says)
        expect(result.declarations.get(id)).toMatchObject({ status: "refused", code: "TSL-E599", detail })
        // The refusal of another reason, in a program no table knows.
        wanted ??= all(planting(new Map([[id, { at: "named", error: () => new TranslatorRefusal("TSL-E500", detail) } satisfies Plant]]), () => translate(corpus())).result)
        expect(all(result).replaceAll("TSL-E599", "TSL-E500"), `${id} at ${at} of ${steps}`).toBe(wanted)
      }
    }
    expect(all(translate(modules))).toBe(all(clean))
  })
})

/** `f0` … each calls the one before when `chained`. */
const functions = (count: number, chained: boolean): TsirModule =>
  moduleOf("input.ts", {
    functions: Array.from({ length: count }, (_, i) => {
      const value = chained && i > 0 ? { k: "call", callee: `v:input.ts#f${i - 1}`, args: [], type: NUM, span: SPAN } : { k: "lit", value: i, type: NUM, span: SPAN }
      return functionOf("input.ts", `f${i}`, { result: NUM, body: [{ k: "return", value, span: SPAN }] as never })
    }),
  })
const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const id = (i: number): string => `v:input.ts#f${i}`
const planted = (module: TsirModule, ids: readonly string[], error: () => unknown = () => new Error("planted")): Translation =>
  planting(new Map(ids.map((d) => [d, { at: "named", error } as const])), () => translate([module])).result

describe("what is refused", () => {
  it("the users of the declaration are refused TSL-E507 because of it, the others are translated", () => {
    const { result } = defectsOf(() => planted(functions(4, true), [id(1)]))
    expect([0, 1, 2, 3].map((i) => { const d = result.declarations.get(id(i))!; return d.status === "emitted" ? d.status : [d.code, d.because] })).toEqual(["emitted", ["TSL-E599", undefined], ["TSL-E507", id(1)], ["TSL-E507", id(2)]])
  })

  it(`${MOST_DEFECTS} declarations of a program are refused each, one more ends the run with the last error as its cause`, () => {
    const many = functions(MOST_DEFECTS + 2, false)
    const ids = (count: number): string[] => Array.from({ length: count }, (_, i) => id(i))
    const { result, defects } = defectsOf(() => planted(many, ids(MOST_DEFECTS)))
    expect(result.defects.map((d) => d.id)).toEqual(ids(MOST_DEFECTS))
    expect(defects).toHaveLength(MOST_DEFECTS)
    expect(result.declarations.get(id(MOST_DEFECTS))!.status).toBe("emitted")
    const last = new Error("the last")
    const { result: thrown } = defectsOf(() => thrownBy(() => planted(many, ids(MOST_DEFECTS + 1), () => last) as never))
    expect(thrown).toMatchObject({ message: `ts-lean internal error: more than ${MOST_DEFECTS} declarations met an error of ts-lean, the last ${id(MOST_DEFECTS)}: a defect of ts-lean, not of the program: the last`, cause: last })
  })

  it("the text of the refusal has what was thrown, whatever it is", () => {
    const said = (error: unknown): string => defectsOf(() => planted(functions(1, false), [id(0)], () => error)).defects[0]!.detail
    expect(said(new TypeError("x is undefined"))).toBe("a defect of ts-lean, not of the program: TypeError: x is undefined")
    expect(said("a text")).toBe("a defect of ts-lean, not of the program: a text")
    // A RangeError that is no overflow is a defect like the others.
    expect(said(new RangeError("Invalid array length"))).toBe("a defect of ts-lean, not of the program: RangeError: Invalid array length")
  })

  it("an error outside the emission of a declaration ends the run: nothing says whose it is", () => {
    const broken = { ...functions(1, false), types: null } as unknown as TsirModule
    expect(() => translate([broken])).toThrow(TypeError)
    expect(() => translate([functions(1, false)], { root: "small" })).toThrow("the root namespace must be one capitalised Lean identifier")
    expect(defectLog).toEqual([])
  })
})

describe("nothing takes the error for an answer", () => {
  it("the Lean type a type is throws what the type mapper throws", () => {
    const scope = { program: { facts: { types: new Map([["t:input.ts#A", { k: "alias", id: "t:input.ts#A", name: "A", target: NUM }]]) } }, lean: { ref: () => { throw new Error("planted") } }, errName: "ε" } as unknown as DeclarationScope
    expect(leanKey(NUM, scope)).toBe("TsLean.JsNum")
    expect(() => leanKey({ k: "ref", decl: "t:input.ts#Missing" } as never, scope)).toThrow("planted")
  })
  it("a function that is emitted a first time only to be asked is refused for an error met there (T-P6-358)", () => {
    // f(n, h) { const g = h; return typeof g === "function" ? n : 0 }: the text of the test does not have `g`.
    const step = { k: "fn", params: [NUM], result: NUM, throws: null }
    const held = (name: string, type: object) => ({ k: "var", ref: `l:${name}`, type, span: SPAN })
    const body = [
      { k: "let", id: "l:g", name: "g", type: step, mutable: false, init: held("h", step), span: SPAN },
      { k: "return", value: { k: "cond", test: { k: "typeTest", op: "typeof", arg: held("g", step), value: "function", type: { k: "bool" }, span: SPAN }, then: held("n", NUM), else: { k: "lit", value: 0, type: NUM, span: SPAN }, type: NUM, span: SPAN } },
    ]
    // Read anew each time: no table knows a node of it.
    const module = () => structuredClone(moduleOf("input.ts", { functions: [functionOf("input.ts", "f0", { params: { n: NUM, h: step as never }, result: NUM, body: body as never })] }))
    const { result, operations } = planting(new Map(), () => translate([module()]), new Set([id(0)]))
    // The second emission has it: `g` starts at a function that does nothing.
    expect(Object.values(result.files).some((text) => text.includes("let g : ") && !text.includes(":= h"))).toBe(true)
    for (let at = 1; at <= operations.get(id(0))!; at++) {
      expect(defectsOf(() => planting(new Map([[id(0), { at, error: () => new Error("planted") }]]), () => translate([module()]))).defects.map((d) => d.id), `at ${at}`).toEqual([id(0)])
    }
  })
})

describe("a test that meets a defect fails", () => {
  it("the log holds it until the test that asks for it by name has it", () => {
    planted(functions(1, false), [id(0)])
    expect(defectLog.map((d) => d.id)).toEqual([id(0)])
    expect(defectsOf(() => planted(functions(1, false), [id(0)])).defects).toHaveLength(1)
    // Left alone, this one fails the test.
    expect(defectLog.splice(0)).toHaveLength(1)
  })
})
