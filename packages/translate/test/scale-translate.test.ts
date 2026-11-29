import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import type { Translation } from "../src/translation.ts"
import { functionOf, moduleOf } from "./support/translate-one.ts"

/** T-OUT-22 (C10.19, D-05): `translate()` takes time linear in the locals of a function and in the declarations of a
 * module. Two costs were quadratic: the scoped renaming of locals (`scoped-names.ts` `bind`) copied the function's whole
 * environment per binding (20,000 locals: 32 s), and every declaration recomputed the Lean names of every function,
 * constant and type of its module to reserve them from its fresh supply (`lean-names.ts` `declarationNames`; a class of
 * 5,000 methods: 17 s).
 *
 * Each case is generated here (linearly; nothing is committed in bulk) and translated at a size and at half of it. A
 * linear translator takes about twice as long for twice the input, a quadratic one about four times; the ratio is asserted
 * under 3, next to a generous absolute budget, because the absolute time alone would flake on the loaded gate. Each size
 * is timed as the fastest of a few alternating runs (a GC pause or a scheduler stall only ever adds time; see
 * {@link linearIn}). The emitted text is not under test here: the name-capture, name-collision and shadowing
 * tests pin it, and the TSIR goldens, the Lean corpus and the report digest regenerate byte-identical. */

/** The absolute budget of the full size, on a loaded machine. */
const BUDGET_MS = 10_000
/** The largest admitted ratio between the full size and half of it (linear: about 2; quadratic: about 4). */
const MAX_RATIO = 3
/** Runs per size; the fastest counts. */
const RUNS = 5

const PATH = "input.ts"
const SPAN = { file: PATH, start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const lit = (value: number): TsirExpr => ({ k: "lit", value, type: NUM, span: SPAN }) as unknown as TsirExpr
const variable = (ref: string, type: TsirType = NUM): TsirExpr => ({ k: "var", ref, type, span: SPAN }) as unknown as TsirExpr
const ret = (value: TsirExpr): TsirStmt => ({ k: "return", value }) as unknown as TsirStmt
const num = (op: string, args: readonly TsirExpr[], type: TsirType = NUM): TsirExpr => ({ k: "num", op, args, type, span: SPAN }) as unknown as TsirExpr

/* ------------------------------------------------------------------ *
 * The generated cases
 * ------------------------------------------------------------------ */

/** One function of `n` independent locals, `const aI = I`, then `return a0`: the shape of the reviewer's probe. */
function locals(n: number): TsirModule {
  const body: TsirStmt[] = []
  for (let i = 0; i < n; i++) body.push({ k: "let", id: `l:a${i}`, name: `a${i}`, type: NUM, mutable: false, init: lit(i) } as unknown as TsirStmt)
  body.push(ret(variable("l:a0")))
  return moduleOf(PATH, { functions: [functionOf(PATH, "f", { result: NUM, body })] })
}

/** A class of `n` methods, the way the front-end lowers it (`lowerClass`): the record type `C` and one module function
 * `C.mI` per method, whose first parameter is `self : C`. */
function classMethods(n: number): TsirModule {
  const type = { k: "record", id: `t:${PATH}#C`, name: "C", fields: [{ name: "x", type: NUM, optional: false }], exact: true } as unknown as TsirTypeDecl
  const self: TsirType = { k: "ref", decl: `t:${PATH}#C` } as unknown as TsirType
  const functions = Array.from({ length: n }, (_, i) => functionOf(PATH, `C.m${i}`, { params: { self }, result: NUM, body: [ret(lit(i))] }))
  return moduleOf(PATH, { types: [type], functions })
}

/** `n` top-level functions, `function fI() { return I }`. */
function topLevel(n: number): TsirModule {
  return moduleOf(PATH, { functions: Array.from({ length: n }, (_, i) => functionOf(PATH, `f${i}`, { result: NUM, body: [ret(lit(i))] })) })
}

/* ------------------------------------------------------------------ *
 * The measurement
 * ------------------------------------------------------------------ */

/** One translation of `mod`, timed in ms. */
function timed(mod: TsirModule): { readonly ms: number; readonly translation: Translation } {
  const start = performance.now()
  const translation = translate([mod])
  return { ms: performance.now() - start, translation }
}

/** Translate the case at `n / 2` and at `n`; assert the budget and the ratio. Returns the full size's translation.
 *
 * The two sizes are timed alternately, {@link RUNS} times each, and the fastest run of each counts: a load that comes and
 * goes on a shared machine then weighs on both sizes alike, where timing all runs of one size before the other measured
 * a load change as a ratio. A full-size run over the budget stops the measurement (a quadratic translator fails at once). */
function linearIn(generate: (n: number) => TsirModule, n: number): Translation {
  const halfCase = generate(n / 2)
  const fullCase = generate(n)
  let half = Infinity
  let full = Infinity
  let translation: Translation | undefined
  for (let run = 0; run < RUNS; run++) {
    half = Math.min(half, timed(halfCase).ms)
    const last = timed(fullCase)
    full = Math.min(full, last.ms)
    translation = last.translation
    if (last.ms > BUDGET_MS) break
  }
  const ratio = full / Math.max(half, 1)
  const measured = `${n / 2}: ${half.toFixed(0)} ms, ${n}: ${full.toFixed(0)} ms, ratio ${ratio.toFixed(2)}`
  expect(full, `under ${BUDGET_MS} ms (${measured})`).toBeLessThan(BUDGET_MS)
  expect(ratio, `ratio under ${MAX_RATIO} (${measured})`).toBeLessThan(MAX_RATIO)
  expect(translation!.projectRefusals).toEqual([])
  return translation!
}

/* ------------------------------------------------------------------ *
 * The tests
 * ------------------------------------------------------------------ */

describe("translate() is linear in the locals of a function (scoped-names.ts: no copy of the environment per binding)", () => {
  it("20,000 locals in one function", () => {
    const translation = linearIn(locals, 20_000)
    // The function is far over the Lean elaboration budget (T-OUT-21), so it is refused, located, after its emission: the
    // renaming of its locals ran (it comes first, `LeanNames.forDeclaration`).
    const outcome = translation.declarations.get(`v:${PATH}#f`)
    expect(outcome?.status).toBe("refused")
    expect(outcome?.status === "refused" ? outcome.code : undefined).toBe("TSL-E500")
  }, 180_000)
})

describe("translate() is linear in the declarations of a module (lean-names.ts: the module's names once per module)", () => {
  it("5,000 methods of one class", () => {
    const translation = linearIn(classMethods, 5_000)
    expect([...translation.declarations.values()].filter((d) => d.kind === "function" && d.status === "emitted")).toHaveLength(5_000)
  }, 180_000)

  it("5,000 top-level functions", () => {
    const translation = linearIn(topLevel, 5_000)
    expect([...translation.declarations.values()].filter((d) => d.kind === "function" && d.status === "emitted")).toHaveLength(5_000)
  }, 180_000)
})

describe("the module's reserved names reach every declaration (the per-module layer is shared, not lost)", () => {
  // `p` counts up in a loop: alone, its supply invents `loop_1` (and `loop_1_st`, `loop_1_…` from it), `lt_2` and
  // `add_3`. Beside module functions spelled like those candidates, the supply skips them: a function spelled exactly like
  // a candidate (`lt_2`), and one that extends a candidate with `_…` (`loop_1_st`). The module `a.ts` is emitted first,
  // so a layer built for the first module and reused for `b.ts` would be seen.
  const loopUp = (path: string): TsirModule["functions"][number] =>
    functionOf(path, "p", {
      params: { a: NUM },
      result: NUM,
      body: [
        { k: "let", id: "l:s", name: "s", type: NUM, mutable: true, init: variable("l:a") } as unknown as TsirStmt,
        {
          k: "loop",
          init: [],
          cond: num("lt", [variable("l:s"), lit(10)], { k: "bool" } as TsirType),
          update: [],
          body: [{ k: "assign", target: { k: "local", local: "l:s" }, value: num("add", [variable("l:s"), lit(1)]) }],
        } as unknown as TsirStmt,
        ret(variable("l:s")),
      ],
    })
  const constant = (path: string, name: string): TsirModule["functions"][number] => functionOf(path, name, { result: NUM, body: [ret(lit(0))] })
  const invented = (translation: Translation, path: string): readonly string[] => {
    const outcome = translation.declarations.get(`v:${path}#p`)
    expect(outcome?.status).toBe("emitted")
    return outcome?.status === "emitted" ? outcome.invented : []
  }

  it("alone, `p` invents the candidates the namesakes below are spelled like", () => {
    expect(invented(translate([moduleOf("b.ts", { functions: [loopUp("b.ts")] })]), "b.ts")).toEqual(["loop_1", "lt_2", "add_3"])
  })

  it("beside its namesakes, `p` invents none of their names, nor a name one of them extends with `_…`", () => {
    const namesakes = ["loop_1_st", "lt_2", "lt_3", "lt_4", "lt_5", "add_3", "add_4", "add_5", "add_6"]
    const translation = translate([
      moduleOf("a.ts", { functions: [loopUp("a.ts"), constant("a.ts", "q")] }),
      moduleOf("b.ts", { functions: [loopUp("b.ts"), ...namesakes.map((name) => constant("b.ts", name))] }),
    ])
    expect(translation.projectRefusals).toEqual([])
    const names = invented(translation, "b.ts")
    expect(names).toHaveLength(3)
    for (const name of names) {
      expect(namesakes, name).not.toContain(name)
      expect(namesakes.filter((held) => held.startsWith(`${name}_`)), name).toEqual([])
    }
    // `a.ts` has no namesakes: its supply is the one `p` has alone.
    expect(invented(translation, "a.ts")).toEqual(["loop_1", "lt_2", "add_3"])
  })
})
