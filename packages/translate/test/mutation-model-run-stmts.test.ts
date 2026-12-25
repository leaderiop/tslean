import { describe, expect, it } from "vitest"
import type { TsirStmt } from "@ts-lean/tsir"
import { BIND_COST, DEPTH_BUDGET, ELEMENT_COST, FRAME_COST, STEP_BUDGET } from "../src/model-run.ts"
import {
  AT, NUM, STR, add, arrayOf, at, body, brk, call, cond, cont, exprStmt, fails, fnOf, forOf, ifOf, index, letOf, libCall, lit, local, num, objectOf, recordT,
  one, option, outcome, ret, stmt,
} from "./fixtures/mutation-model-run/harness.ts"

/** T-P2-71: the statements of the reference run (`src/model-run.ts`) inside a called function: bindings and the whole-value
 * update of `a.b = v`, `if`, `switch` (an unlabeled `break` leaves it), `for…of` with labelled and unlabeled jumps,
 * `throw`/`try`, the loops Lean's evaluator cannot reduce, and the depth and step budgets. */

const B = BIND_COST
const F = FRAME_COST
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
    expect(body([letOf("x", lit(1)), assign(L("x"), lit(2)), ret(local("x"))])).toBe(`${F} 2`)
    expect(body([letOf("x", null, NUM), ret(local("x", option(NUM)))], option(NUM))).toBe(`${F} undefined`)
    expect(body([exprStmt(one()), ret(lit(1))])).toBe(`${F + B} 1`)
  })
  it("`const x = a[i]` keeps the option the read returns, and its uses narrow it", () => {
    expect(body([letOf("x", index(nums(1), lit(5))), ret(lit(0))])).toBe(`${F} 0`)
    expect(body([letOf("x", index(nums(1), lit(5))), ret(local("x", NUM))])).toBe(fails(`reading \`x\` at ${AT} (an absent value narrowed to its value type)`, "unsupported", false))
    expect(body([letOf("x", index(nums(7), lit(0))), ret(local("x", NUM))])).toBe(`${F} 7`)
    expect(body([letOf("x", index(nums(1), lit(5), option(NUM)), NUM), ret(local("x", NUM))], option(NUM))).toBe(`${F} undefined`)
  })
  it("`o.a.b = v` updates the whole value of the root local", () => {
    const o = objectOf({ a: objectOf({ b: lit(1), c: lit(2) }) })
    expect(body([letOf("o", o), assign(place({ k: "field", base: place({ k: "field", base: L("o"), name: "a" }), name: "b" }), lit(5)), ret(local("o"))])).toBe(`${F} {a: {b: 5, c: 2}}`)
    expect(body([letOf("o", o, recordT({ a: recordT({ b: NUM, c: NUM }), d: NUM })), assign(place({ k: "field", base: L("o"), name: "d" }), lit(5)), ret(local("o"))])).toBe(`${F} {a: {b: 1, c: 2}, d: 5}`)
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
    expect(body([ifOf(lit(1), [ret(one())], [ret(lit(2))])])).toBe(`${F + 2 * B} 1`)
    expect(body([ifOf(lit(""), [ret(lit(1))], [ret(lit(2))])])).toBe(`${F + B} 2`)
    expect(body([ifOf(lit(0), [ret(lit(1))]), ret(one())])).toBe(`${F + 2 * B} 1`)
  })
  it("picks the first case whose label is `===` to the subject, else the default", () => {
    const sw = (subject: ReturnType<typeof lit>) => body([switchOf(subject, [[[1], [ret(lit(10))]], [[2, 3], [ret(lit(20))]], [["s"], [ret(lit(30))]], [[null], [ret(lit(40))]]], [ret(lit(50))])])
    expect(sw(lit(1))).toBe(`${F + B} 10`)
    expect(sw(lit(3))).toBe(`${F + B} 20`)
    expect(sw(lit("s"))).toBe(`${F + B} 30`)
    expect(sw(lit(null))).toBe(`${F + B} 40`)
    expect(sw(lit(4))).toBe(`${F + B} 50`)
    expect(sw(lit("1"))).toBe(`${F + B} 50`)
  })
  it("an unlabeled break leaves the switch; no case and no default runs nothing", () => {
    expect(body([letOf("x", lit(0)), switchOf(lit(1), [[[1], [assign(L("x"), lit(7)), brk(), assign(L("x"), lit(8))]]]), ret(local("x"))])).toBe(`${F + B} 7`)
    expect(body([switchOf(lit(9), [[[1], [ret(lit(1))]]]), ret(lit(0))])).toBe(`${F + B} 0`)
    expect(body([switchOf(lit(9), [[[1], [ret(lit(1))]]]), ret(one())])).toBe(`${F + 2 * B} 1`)
    const labelled = forOf("i", nums(1, 2), [switchOf(lit(1), [[[1], [brk("outer")]]]), ret(lit(9))], "outer")
    expect(body([labelled, ret(lit(0))])).toBe(`${F + B + ELEMENT_COST} 0`)
  })
})

describe("for…of", () => {
  const sum = (iterable: ReturnType<typeof lit>, inner: TsirStmt[] = [], label: string | null = null) =>
    body([letOf("s", lit(0)), forOf("x", iterable, [...inner, assign(L("s"), add(local("s"), local("x")))], label), ret(local("s"))])
  it("iterates an array or a set, each element one ELEMENT_COST deeper", () => {
    expect(sum(nums(1, 2, 3))).toBe(`${F + 3 * ELEMENT_COST + B} 6`)
    expect(sum(libCall("Set.new:array", null, nums(4, 4, 5)))).toMatch(/ 9$/)
    expect(sum(lit(1))).toBe("undecided: `for…of` over a value that is neither an array nor a set")
  })
  it("break, continue and return, unlabeled or naming this loop", () => {
    const stop = (c: number) => ifOf(num("eq", local("x"), lit(c)), [brk()])
    const skip = (c: number) => ifOf(num("eq", local("x"), lit(c)), [cont()])
    expect(sum(nums(1, 2, 3), [stop(2)])).toMatch(/ 1$/)
    expect(sum(nums(1, 2, 3), [skip(2)])).toMatch(/ 4$/)
    expect(sum(nums(1, 2, 3), [ifOf(num("eq", local("x"), lit(2)), [brk("L")])], "L")).toMatch(/ 1$/)
    expect(sum(nums(1, 2, 3), [ifOf(num("eq", local("x"), lit(2)), [cont("L")])], "L")).toMatch(/ 4$/)
    expect(sum(nums(1, 2, 3), [ifOf(num("eq", local("x"), lit(2)), [ret(lit(99))])])).toMatch(/ 99$/)
  })
  it("a labelled jump of an outer loop leaves the inner loop and acts on the outer one", () => {
    const inner = (jump: TsirStmt) => forOf("y", nums(1, 2), [ifOf(num("eq", local("y"), lit(2)), [jump]), assign(L("s"), add(local("s"), lit(1)))])
    // The outer loop is unlabelled here (a labelled one is refused below), so a jump naming another label leaves both loops
    // and the function's block with it.
    const NO_RETURN = fails("a function that ends without returning a value", "unsupported", false)
    expect(body([letOf("s", lit(0)), forOf("x", nums(1, 2), [inner(brk("M"))]), ret(local("s"))])).toBe(NO_RETURN)
    expect(body([letOf("s", lit(0)), forOf("x", nums(1, 2), [inner(cont("M"))]), ret(local("s"))])).toBe(NO_RETURN)
    expect(body([letOf("s", lit(0)), forOf("x", nums(1, 2), [inner(brk("M"))]), ret(local("s"))], option(NUM))).toMatch(/^\d+ undefined$/)
    expect(body([letOf("s", lit(0)), forOf("x", nums(1, 2), [inner(brk())]), ret(local("s"))])).toMatch(/ 2$/)
    expect(body([letOf("s", lit(0)), forOf("x", nums(1, 2), [inner(cont())]), ret(local("s"))])).toMatch(/ 2$/)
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
    for (const s of keeps) expect(body([forOf("x", nums(), [s], "L"), ret(lit(0))])).toBe(`${F + B} 0`)
  })
})

describe("throw and try", () => {
  it("an uncaught throw fails the load of the module", () => {
    expect(body([throwOf(lit(1))])).toBe(THROWS)
    expect(body([tryOf([throwOf(lit(1))], null, [exprStmt(lit(0))])])).toBe(THROWS)
  })
  it("catch binds the thrown value; finally runs, and its own completion wins", () => {
    expect(body([tryOf([throwOf(lit(5))], [ret(local("e"))], null, "e")])).toBe(`${F + B} 5`)
    expect(body([tryOf([throwOf(lit(5))], [ret(lit(6))])])).toBe(`${F + B} 6`)
    expect(body([tryOf([ret(lit(1))], [ret(lit(6))])])).toBe(`${F + B} 1`)
    expect(body([tryOf([ret(lit(1))], null, [ret(lit(2))])])).toBe(`${F + B} 2`)
    expect(body([tryOf([ret(lit(1))], null, [exprStmt(lit(0))])])).toBe(`${F + B} 1`)
    expect(body([letOf("x", lit(0)), tryOf([throwOf(lit(5))], [assign(L("x"), lit(1))], [assign(L("x"), add(local("x"), lit(10)))]), ret(local("x"))])).toBe(`${F + 2 * B} 11`)
  })
  it("a model failure is not a JavaScript exception: catch does not see it", () => {
    expect(body([tryOf([ret(num("div", lit(1), lit(0)))], [ret(lit(0))])])).toBe(fails("`1 / 0`", "signOfZero"))
    expect(body([tryOf([ret(num("div", lit(1), lit(0)))], [ret(lit(0))], [ret(lit(3))])])).toBe(fails("`1 / 0`", "signOfZero"))
  })
  it("a throw inside a called function reaches the caller's catch", () => {
    const thrower = fnOf("t", [throwOf(lit(4))])
    expect(body([tryOf([ret(call("t"))], [ret(local("e"))], null, "e")], NUM, { functions: [thrower] })).toMatch(/ 4$/)
  })
})

describe("forms Lean's evaluator does not reduce, and the budgets", () => {
  it("a while/for/do loop is refused, a generator block is undecided", () => {
    expect(body([loop([brk()]), ret(lit(0))])).toBe("fails: a `while`/`for(;;)`/`do…while` loop is a `TsLean.Loop.run`, which Lean's evaluator does not reduce")
    expect(body([stmt({ k: "genBlock", body: [] }), ret(lit(0))])).toBe("undecided: a generator block")
  })
  it("a recursion deeper than DEPTH_BUDGET fails; a shallow one completes", () => {
    const r = fnOf("r", [ret(cond(num("le", local("n"), lit(0)), lit(0), add(call("r", num("sub", local("n"), lit(1))), lit(1))))], { n: NUM })
    expect(outcome(call("r", lit(2)), { functions: [r] })).toMatch(/^\d+ 2$/)
    expect(outcome(call("r", lit(100)), { functions: [r] })).toBe(`fails: its evaluation nests more than ${DEPTH_BUDGET} steps deep, the most the translator leaves to Lean's evaluator`)
  })
  it("a depth of exactly DEPTH_BUDGET completes; one more bind fails", () => {
    const chain = (k: number) => Array.from({ length: k }, (_, i) => letOf(`v${i}`, one()))
    const exact = (DEPTH_BUDGET - F) / B
    if (Number.isInteger(exact)) {
      expect(body([...chain(exact - 1), ret(lit(0))])).toBe(`${F + (exact - 1) * B} 0`)
    }
    expect(body([...chain(Math.ceil((DEPTH_BUDGET - F) / B) + 1), ret(lit(0))])).toMatch(/^fails: its evaluation nests more than/)
  })
  it("a run of more than STEP_BUDGET operations is undecided", () => {
    const many = Array.from({ length: STEP_BUDGET / 2 + 1 }, (_, i) => letOf(`v${i}`, lit(1)))
    expect(body([...many, ret(lit(0))])).toBe(`undecided: the run exceeds ${STEP_BUDGET} operations`)
  })
  it("a lambda typed without a function type ends without a value as `undefined`", () => {
    const f = at({ k: "lambda", params: [], body: [], captures: [] }, STR)
    expect(body([letOf("h", f), ret(call("l:h"))], option(NUM))).toBe(`${2 * F} undefined`)
  })
})
