import { describe, expect, it } from "vitest"
import type { TsirStmt } from "@ts-lean/tsir"
import { DEPTH_BUDGET, FRAME_DEPTH, NODE_COST, WORK_BUDGET } from "../src/model-run.ts"
import {
  AT, NUM, STR, add, arrayOf, at, body, brk, call, cond, cont, exprStmt, fails, fnOf, forOf, ifOf, index, letOf, libCall, lit, local, num, objectOf, recordT,
  one, option, outcome, ret, stmt,
} from "./fixtures/mutation-model-run/harness.ts"

/** T-P2-71: the statements of the reference run (`src/model-run.ts`) inside a called function: bindings and the whole-value
 * update of `a.b = v`, `if`, `switch` (an unlabeled `break` leaves it), `for…of` with labelled and unlabeled jumps,
 * `throw`/`try`, the loops Lean's evaluator cannot reduce, and the depth and work budgets. */

const THROWS = "fails: its evaluation throws, which fails the load of the module"
const LOOP_RUN = "fails: a `for…of` left by a labelled `break`/`continue` of a nested loop is a `TsLean.Loop.run`, which Lean's evaluator does not reduce"
const nums = (...xs: number[]) => arrayOf(...xs.map((x) => lit(x)))
const place = (p: Record<string, unknown>) => p
const assign = (target: Record<string, unknown>, value: ReturnType<typeof lit>) => stmt({ k: "assign", target, value })
const L = (name: string) => place({ k: "local", local: `l:${name}` })
const switchOf = (scrutinee: ReturnType<typeof lit>, cases: [readonly (number | string | null)[], TsirStmt[]][], dflt: TsirStmt[] | null = null) =>
  stmt({ k: "switch", scrutinee, cases: cases.map(([values, b]) => ({ match: { values }, body: b })), default: dflt })
const tryOf = (b: TsirStmt[], handler: TsirStmt[] | null, finalizer: TsirStmt[] | null = null, catchBinding: string | null = null) =>
  stmt({ k: "try", body: b, catchBinding: catchBinding === null ? null : `l:${catchBinding}`, handler, finalizer })
const throwOf = (value: ReturnType<typeof lit>) => stmt({ k: "throw", value })
const loop = (b: TsirStmt[]) => stmt({ k: "loop", init: [], update: [], body: b, cond: null })

describe("bindings and assignments", () => {
  it("binds, reassigns and returns a local", () => {
    expect(body([letOf("x", lit(1)), assign(L("x"), lit(2)), ret(local("x"))])).toBe(`2`)
    expect(body([letOf("x", null, NUM), ret(local("x", option(NUM)))], option(NUM))).toBe(`undefined`)
    expect(body([exprStmt(one()), ret(lit(1))])).toBe(`1`)
  })
  it("`const x = a[i]` keeps the option the read returns, and its uses narrow it", () => {
    expect(body([letOf("x", index(nums(1), lit(5))), ret(lit(0))])).toBe(`0`)
    expect(body([letOf("x", index(nums(1), lit(5))), ret(local("x", NUM))])).toBe(fails(`reading \`x\` at ${AT} (an absent value narrowed to its value type)`, "unsupported", false))
    expect(body([letOf("x", index(nums(7), lit(0))), ret(local("x", NUM))])).toBe(`7`)
    expect(body([letOf("x", index(nums(1), lit(5), option(NUM)), NUM), ret(local("x", NUM))], option(NUM))).toBe(`undefined`)
  })
  it("`o.a.b = v` updates the whole value of the root local", () => {
    const o = objectOf({ a: objectOf({ b: lit(1), c: lit(2) }) })
    expect(body([letOf("o", o), assign(place({ k: "field", base: place({ k: "field", base: L("o"), name: "a" }), name: "b" }), lit(5)), ret(local("o", o.type))])).toBe(`{a: {b: 5, c: 2}}`)
    const wide = recordT({ a: recordT({ b: NUM, c: NUM }), d: NUM })
    expect(body([letOf("o", o, wide), assign(place({ k: "field", base: L("o"), name: "d" }), lit(5)), ret(local("o", wide))])).toBe(`{a: {b: 1, c: 2}, d: 5}`)
  })
  it("assignments the run has no row for are undecided", () => {
    expect(body([letOf("a", nums(1)), assign(place({ k: "index", base: L("a"), index: lit(0) }), lit(2)), ret(lit(0))])).toBe("undecided: an assignment to an array element")
    expect(body([letOf("a", nums(1)), assign(place({ k: "field", base: place({ k: "index", base: L("a"), index: lit(0) }), name: "f" }), lit(2)), ret(lit(0))])).toBe("undecided: an assignment through an array element")
    expect(body([letOf("a", nums(1)), assign(place({ k: "field", base: place({ k: "field", base: place({ k: "index", base: L("a"), index: lit(0) }), name: "f" }), name: "g" }), lit(2)), ret(lit(0))])).toBe("undecided: an assignment through an array element")
    expect(body([letOf("o", lit(1)), assign(place({ k: "field", base: L("o"), name: "a" }), lit(2)), ret(lit(0))])).toBe("undecided: a field assignment on a value that is not a record")
    expect(body([letOf("o", lit(1)), assign(place({ k: "field", base: place({ k: "field", base: L("o"), name: "a" }), name: "b" }), lit(2)), ret(lit(0))])).toBe("undecided: a field assignment on a value that is not a record")
    expect(body([letOf("o", objectOf({ a: lit(1) })), assign(place({ k: "field", base: place({ k: "field", base: L("o"), name: "a" }), name: "b" }), lit(2)), ret(lit(0))])).toBe("undecided: a field assignment on a value that is not a record")
    // No program assigns a local it does not declare: the flow sites the value lands at say so first.
    for (const place_ of [L("nope"), place({ k: "field", base: L("nope"), name: "a" })]) {
      expect(() => body([assign(place_, lit(2)), ret(lit(0))])).toThrow("ts-lean internal error: assignment to unknown local l:nope")
    }
  })
})

describe("if and switch", () => {
  it("runs the branch ToBoolean picks, one frame below and one bind in the block", () => {
    expect(body([ifOf(lit(1), [ret(one())], [ret(lit(2))])])).toBe(`1`)
    expect(body([ifOf(lit(""), [ret(lit(1))], [ret(lit(2))])])).toBe(`2`)
    expect(body([ifOf(lit(0), [ret(lit(1))]), ret(one())])).toBe(`1`)
  })
  it("picks the first case whose label is `===` to the subject, else the default", () => {
    const sw = (subject: ReturnType<typeof lit>) => body([switchOf(subject, [[[1], [ret(lit(10))]], [[2, 3], [ret(lit(20))]], [["s"], [ret(lit(30))]], [[null], [ret(lit(40))]]], [ret(lit(50))])])
    expect(sw(lit(1))).toBe(`10`)
    expect(sw(lit(3))).toBe(`20`)
    expect(sw(lit("s"))).toBe(`30`)
    expect(sw(lit(null))).toBe(`40`)
    expect(sw(lit(4))).toBe(`50`)
    expect(sw(lit("1"))).toBe(`50`)
  })
  it("an unlabeled break leaves the switch; no case and no default runs nothing", () => {
    expect(body([letOf("x", lit(0)), switchOf(lit(1), [[[1], [assign(L("x"), lit(7)), brk(), assign(L("x"), lit(8))]]]), ret(local("x"))])).toBe(`7`)
    expect(body([switchOf(lit(9), [[[1], [ret(lit(1))]]]), ret(lit(0))])).toBe(`0`)
    expect(body([switchOf(lit(9), [[[1], [ret(lit(1))]]]), ret(one())])).toBe(`1`)
    const labelled = forOf("i", nums(1, 2), [switchOf(lit(1), [[[1], [brk("outer")]]]), ret(lit(9))], "outer")
    expect(body([labelled, ret(lit(0))])).toBe(`0`)
  })
})

describe("for…of", () => {
  const sum = (iterable: ReturnType<typeof lit>, inner: TsirStmt[] = [], label: string | null = null) =>
    body([letOf("s", lit(0)), forOf("x", iterable, [...inner, assign(L("s"), add(local("s"), local("x")))], label), ret(local("s"))])
  it("iterates an array or a set", () => {
    expect(sum(nums(1, 2, 3))).toBe(`6`)
    expect(sum(libCall("Set.new:array", null, nums(4, 4, 5)))).toMatch(/^9$/)
    expect(sum(lit(1))).toBe("undecided: `for…of` over a value that is neither an array, a set nor a text")
  })
  it("iterates a text by its code points", () => {
    const joined = (text: string) => body([letOf("s", lit("")), forOf("x", lit(text), [assign(L("s"), { k: "strConcat", parts: [local("x"), lit("|"), local("s")], type: { k: "str" }, span: lit(0).span } as never)], null), ret(local("s"))])
    expect(joined("a😀b")).toBe(`"b|😀|a|"`)
    expect(joined("")).toBe(`""`)
  })
  it("break, continue and return, unlabeled or naming this loop", () => {
    const stop = (c: number) => ifOf(num("eq", local("x"), lit(c)), [brk()])
    const skip = (c: number) => ifOf(num("eq", local("x"), lit(c)), [cont()])
    expect(sum(nums(1, 2, 3), [stop(2)])).toMatch(/^1$/)
    expect(sum(nums(1, 2, 3), [skip(2)])).toMatch(/^4$/)
    expect(sum(nums(1, 2, 3), [ifOf(num("eq", local("x"), lit(2)), [brk("L")])], "L")).toMatch(/^1$/)
    expect(sum(nums(1, 2, 3), [ifOf(num("eq", local("x"), lit(2)), [cont("L")])], "L")).toMatch(/^4$/)
    expect(sum(nums(1, 2, 3), [ifOf(num("eq", local("x"), lit(2)), [ret(lit(99))])])).toMatch(/^99$/)
  })
  it("a labelled jump of an outer loop leaves the inner loop and acts on the outer one", () => {
    const inner = (jump: TsirStmt) => forOf("y", nums(1, 2), [ifOf(num("eq", local("y"), lit(2)), [jump]), assign(L("s"), add(local("s"), lit(1)))])
    // The outer loop is unlabelled here (a labelled one is refused below), so a jump naming another label leaves both loops
    // and the function's block with it.
    const NO_RETURN = fails("a function that ends without returning a value", "unsupported", false)
    expect(body([letOf("s", lit(0)), forOf("x", nums(1, 2), [inner(brk("M"))]), ret(local("s"))])).toBe(NO_RETURN)
    expect(body([letOf("s", lit(0)), forOf("x", nums(1, 2), [inner(cont("M"))]), ret(local("s"))])).toBe(NO_RETURN)
    expect(body([letOf("s", lit(0)), forOf("x", nums(1, 2), [inner(brk("M"))]), ret(local("s"))], option(NUM))).toMatch(/^undefined$/)
    expect(body([letOf("s", lit(0)), forOf("x", nums(1, 2), [inner(brk())]), ret(local("s"))])).toMatch(/^2$/)
    expect(body([letOf("s", lit(0)), forOf("x", nums(1, 2), [inner(cont())]), ret(local("s"))])).toMatch(/^2$/)
  })
  it("a labelled for…of left by a jump of a nested loop is a Loop.run, wherever the jump sits", () => {
    const nest = (s: TsirStmt) => forOf("y", nums(), [s])
    const cases: TsirStmt[] = [
      nest(brk("L")),
      nest(cont("L")),
      ifOf(lit(true), [nest(brk("L"))]),
      ifOf(lit(true), [], [nest(brk("L"))]),
      switchOf(lit(1), [[[1], [nest(brk("L"))]]]),
      switchOf(lit(1), [], [nest(brk("L"))]),
      tryOf([nest(brk("L"))], null),
      tryOf([], [nest(brk("L"))]),
      tryOf([], null, [nest(brk("L"))]),
      stmt({ k: "loop", init: [], update: [], body: [brk("L")], cond: null }),
      stmt({ k: "loop", init: [brk("L")], update: [], body: [], cond: null }),
      stmt({ k: "loop", init: [], update: [cont("L")], body: [], cond: null }),
      stmt({ k: "genBlock", body: [nest(brk("L"))] }),
      forOf("y", nums(), [ifOf(lit(true), [brk("L")])]),
    ]
    for (const s of cases) expect(body([forOf("x", nums(), [s], "L"), ret(lit(0))])).toBe(LOOP_RUN)
  })
  it("a jump of the labelled loop itself, or of another label, keeps the for…of reducible", () => {
    const keeps: TsirStmt[] = [
      brk("L"),
      ifOf(lit(true), [cont("L")]),
      forOf("y", nums(), [brk("M")]),
      forOf("y", nums(), [brk()]),
      switchOf(lit(1), [[[1], [brk("L")]]], [brk("L")]),
      tryOf([brk("L")], [brk("L")], [brk("L")]),
      stmt({ k: "genBlock", body: [brk("L")] }),
      exprStmt(lit(1)),
      ret(null),
    ]
    for (const s of keeps) expect(body([forOf("x", nums(), [s], "L"), ret(lit(0))])).toBe(`0`)
  })
})

describe("throw and try", () => {
  it("an uncaught throw fails the load of the module", () => {
    expect(body([throwOf(lit(1))])).toBe(THROWS)
    expect(body([tryOf([throwOf(lit(1))], null, [exprStmt(lit(0))])])).toBe(THROWS)
  })
  it("catch binds the thrown value; finally runs, and its own completion wins", () => {
    expect(body([tryOf([throwOf(lit(5))], [ret(local("e"))], null, "e")])).toBe(`5`)
    expect(body([tryOf([throwOf(lit(5))], [ret(lit(6))])])).toBe(`6`)
    expect(body([tryOf([ret(lit(1))], [ret(lit(6))])])).toBe(`1`)
    expect(body([tryOf([ret(lit(1))], null, [ret(lit(2))])])).toBe(`2`)
    expect(body([tryOf([ret(lit(1))], null, [exprStmt(lit(0))])])).toBe(`1`)
    expect(body([letOf("x", lit(0)), tryOf([throwOf(lit(5))], [assign(L("x"), lit(1))], [assign(L("x"), add(local("x"), lit(10)))]), ret(local("x"))])).toBe(`11`)
  })
  it("a model failure is not a JavaScript exception: catch does not see it", () => {
    const unsafe = () => ret(num("add", lit(2 ** 53 - 1), lit(1)))
    expect(body([tryOf([unsafe()], [ret(lit(0))])])).toBe(fails("`9007199254740991 + 1`", "unsafeNumber"))
    expect(body([tryOf([unsafe()], [ret(lit(0))], [ret(lit(3))])])).toBe(fails("`9007199254740991 + 1`", "unsafeNumber"))
  })
  it("a throw inside a called function reaches the caller's catch", () => {
    const thrower = fnOf("t", [throwOf(lit(4))])
    expect(body([tryOf([ret(call("t"))], [ret(local("e"))], null, "e")], NUM, { functions: [thrower] })).toMatch(/^4$/)
  })
})

describe("forms Lean's evaluator does not reduce, and the budgets", () => {
  it("a while/for/do loop is refused, a generator block is undecided", () => {
    expect(body([loop([brk()]), ret(lit(0))])).toBe("fails: a `while`/`for(;;)`/`do…while` loop is a `TsLean.Loop.run`, which Lean's evaluator does not reduce")
    expect(body([stmt({ k: "genBlock", body: [] }), ret(lit(0))])).toBe("undecided: a generator block")
  })
  it("a call of a recursive function is refused, however shallow: Lean does not reduce a `partial_fixpoint` (T-P6-350)", () => {
    const r = fnOf("r", [ret(cond(num("le", local("n"), lit(0)), lit(0), add(call("r", num("sub", local("n"), lit(1))), lit(1))))], { n: NUM })
    for (const n of [0, 2, 1000]) expect(outcome(call("r", lit(n)), { functions: [r] })).toBe("fails: it calls `r`, which is recursive (a `partial_fixpoint`, not reduced by Lean)")
  })
  it("calls nested deeper than DEPTH_BUDGET fail; a shallow chain completes", () => {
    const chain = (calls: number): string =>
      outcome(call("f1", lit(0)), {
        functions: Array.from({ length: calls }, (_, i) => fnOf(`f${i + 1}`, [ret(i + 1 === calls ? local("n") : add(call(`f${i + 2}`, local("n")), lit(1)))], { n: NUM })),
      })
    expect(chain(3)).toMatch(/^2$/)
    expect(chain(DEPTH_BUDGET / FRAME_DEPTH + 1)).toBe(`fails: its evaluation nests more than ${DEPTH_BUDGET} steps deep, the most the translator leaves to Lean's kernel`)
  })
  it("a run of more than WORK_BUDGET steps fails", () => {
    const many = Array.from({ length: WORK_BUDGET / NODE_COST / 2 + 1 }, (_, i) => letOf(`v${i}`, lit(1)))
    expect(body([...many, ret(lit(0))])).toBe(`fails: its evaluation takes more than ${WORK_BUDGET} steps, the most the translator leaves to Lean's kernel in one constant`)
  })
  it("a lambda typed without a function type ends without a value as `undefined`", () => {
    const f = at({ k: "lambda", params: [], body: [], captures: [] }, STR)
    expect(body([letOf("h", f), ret(call("l:h"))], option(NUM))).toBe(`undefined`)
  })
})

describe("an error of the translator in a `try` (T-P6-464)", () => {
  it("is not hidden by what the `finally` throws", () => {
    // The run reads the value of the literal, and meets an error there that no program throws.
    const broken = Object.defineProperty(lit(1), "value", { enumerable: true, get: () => { if (new Error().stack!.includes("/model-run/")) throw new RangeError("planted"); return 1 } })
    for (const handler of [null, [ret(lit(2))]]) expect(() => body([tryOf([ret(broken)], handler, [throwOf(lit(3))])])).toThrow(RangeError)
    // What the program throws itself is another matter: the `finally` runs.
    expect(body([tryOf([throwOf(lit(1))], [ret(lit(2))], [exprStmt(one())])])).toBe(`2`)
  })
})
