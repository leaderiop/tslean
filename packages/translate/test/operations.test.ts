import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { readTsirGoldens } from "./support/golden-source.ts"
import { translate } from "../src/index.ts"
import type { SourceOperation } from "../src/index.ts"
import { raw } from "../src/leandoc.ts"
import { OperationLog, operationName } from "../src/operations.ts"
import { REPO } from "./support/lean-probe.ts"

/* T-P6-429 (EL-COMP-013 §2.2): each outcome says which Lean names the text of each expression adds, so `ts-lean verify` can name the line
 * where the model may stop. */

type Expr = Parameters<typeof operationName>[0]
type Body = Extract<Parameters<OperationLog["operations"]>[0], readonly unknown[]>
const at = (start: number, end: number, line = 1) => ({ file: "p.ts", start, end, line, column: 1 })
const node = (over: Record<string, unknown>): Expr => ({ type: { k: "num" }, ...over }) as unknown as Expr
const text = (doc: string, bindings: readonly string[] = []) => ({ bindings, doc: raw(doc) })

describe("what the text of each expression adds", () => {
  it("is of the innermost expression whose text has it, and a second one of the same name is the outer's", () => {
    const log = new OperationLog()
    const inner = node({ k: "num", op: "add", args: [], span: at(0, 5) })
    const outer = node({ k: "num", op: "div", args: [], span: at(0, 9) })
    const sum = node({ k: "num", op: "add", args: [], span: at(0, 12, 2) })
    log.emitted(sum, () => {
      log.emitted(outer, () => {
        log.emitted(inner, () => text("a", ["let a ← TsLean.JsNum.add x y"]))
        return text("b", ["let a ← TsLean.JsNum.add x y", "let b ← TsLean.JsNum.div a z"])
      })
      return text("c", ["let a ← TsLean.JsNum.add x y", "let b ← TsLean.JsNum.div a z", "let c ← TsLean.JsNum.add b b"])
    })
    expect(log.operations([])).toEqual([
      { operation: "+", span: at(0, 5), names: ["TsLean.JsNum.add"] },
      { operation: "/", span: at(0, 9), names: ["TsLean.JsNum.div"] },
      { operation: "+", span: at(0, 12, 2), names: ["TsLean.JsNum.add"] },
    ])
  })
  it("counts an expression that is emitted twice once: what the outer adds is not lost", () => {
    const log = new OperationLog()
    const inner = node({ k: "num", op: "add", args: [], span: at(0, 5) })
    log.emitted(node({ k: "num", op: "add", args: [], span: at(0, 9) }), () => {
      log.emitted(inner, () => text("TsLean.JsNum.add x y"))
      log.emitted(inner, () => text("TsLean.JsNum.add x y"))
      return text("TsLean.JsNum.add (TsLean.JsNum.add x y) z")
    })
    expect(log.operations([]).map((o) => o.span.end)).toEqual([5, 9])
  })
  it("gives what an expression without a span adds to the one around it", () => {
    const log = new OperationLog()
    log.emitted(node({ k: "eq", negate: true, span: at(0, 5) }), () => log.emitted(node({ k: "num", op: "add", args: [] }), () => text("TsLean.JsNum.add x y")))
    expect(log.operations([])).toEqual([{ operation: "!==", span: at(0, 5), names: ["TsLean.JsNum.add"] }])
  })
  it("notes a text that an expression writes for one inside it as beside that one, also where it refuses", () => {
    const log = new OperationLog()
    const receiver = node({ k: "num", op: "add", args: [], span: at(0, 3) })
    log.emitted(node({ k: "not", span: at(0, 9) }), () => {
      const here = log.here()
      log.emitted(node({ k: "eq", negate: false, span: at(0, 6) }), () => {
        here(() => log.emitted(receiver, () => text("TsLean.JsNum.add x y")))
        expect(() => here(() => { throw new Error("refused") })).toThrow("refused")
        return text("TsLean.JsNum.lt link z")
      })
      return text("TsLean.JsNum.lt link z", ["let link ← TsLean.JsNum.add x y"])
    })
    expect(log.operations([]).map((o) => [o.operation, o.names])).toEqual([["+", ["TsLean.JsNum.add"]], ["===", ["TsLean.JsNum.lt"]]])
  })
  it("goes on after an emission that refuses", () => {
    const log = new OperationLog()
    const outer = node({ k: "not", span: at(0, 9) })
    log.emitted(outer, () => {
      expect(() => log.emitted(node({ k: "num", op: "add", args: [], span: at(0, 5) }), () => { throw new Error("refused") })).toThrow("refused")
      return text("TsLean.JsNum.lt x y")
    })
    expect(log.operations([]).map((o) => o.operation)).toEqual(["!"])
  })
  it("has the call of an operation of a service, by its name", () => {
    const log = new OperationLog()
    const fn = node({ k: "field", obj: node({ k: "var", ref: "l:db" }), name: "findUser" })
    log.emitted(node({ k: "libCall", model: "pkg:effect/Context#Service.op", form: null, receiver: fn, args: [], span: at(0, 4) }), () => text("op_1"))
    expect(log.operations([])).toEqual([{ operation: "db.findUser", span: at(0, 4), names: [], calls: "given" }])
  })
  it("has no call of a function that the declaration writes itself, unless the local gets another", () => {
    const lambda = node({ k: "lambda", params: [], captures: [], body: [], span: at(0, 1) })
    const holds = (init: Expr, mutable = false): Body => [{ k: "let", id: "l:f", name: "f", type: { k: "num" }, mutable, init, span: at(0, 1) }] as unknown as Body
    const log = new OperationLog()
    log.emitted(node({ k: "call", callee: "l:f", args: [], span: at(0, 4) }), () => text("f_1"))
    expect(log.operations(holds(lambda))).toEqual([])
    expect(log.operations(holds(lambda, true)).map((o) => o.operation)).toEqual(["f"])
    expect(log.operations(holds(node({ k: "call", callee: "l:g", args: [], span: at(0, 1) }))).map((o) => o.operation)).toEqual(["f"])
    // Inside the value of a constant.
    expect(log.operations(node({ k: "lambda", params: [], captures: [], body: holds(lambda), span: at(0, 1) }))).toEqual([])
  })
  it("has a call of a parameter or a local, which adds no name of a library", () => {
    const log = new OperationLog()
    log.emitted(node({ k: "call", callee: "l:f", args: [], span: at(0, 4) }), () => text("f", ["let f_1 ← f x"]))
    log.emitted(node({ k: "call", callee: "v:p.ts#g", args: [], span: at(5, 9) }), () => text("g_1"))
    expect(log.operations([])).toEqual([{ operation: "f", span: at(0, 4), names: [], calls: "given" }])
  })
})

describe("the name of an operation", () => {
  const read = node({ k: "field", obj: node({ k: "var", ref: "l:o" }), name: "a" })
  it.each([
    [node({ k: "num", op: "mod" }), "%"],
    [node({ k: "rel", op: "le" }), "<="],
    [node({ k: "logic", op: "nullish" }), "??"],
    [node({ k: "eq", negate: false }), "==="],
    [node({ k: "libCall", model: "lib:es/Math#floor", form: "Math.floor" }), "Math.floor"],
    [node({ k: "libCall", model: "lib:es/Set#constructor", form: "Set.new:array" }), "Set.new"],
    [node({ k: "libCall", model: "lib:es/globalThis#parseFloat", form: "globalThis.parseFloat" }), "parseFloat"],
    [node({ k: "libCall", model: "pkg:effect/Effect#gen", form: null }), "gen"],
    [node({ k: "extCall", ext: "x:es/NumberConstructor#isSafeInteger" }), "Number.isSafeInteger"],
    [node({ k: "extCall", ext: "x:es/Array#prototype.push" }), "Array.push"],
    [node({ k: "extCall", ext: "x:p.ts#ask" }), "ask"],
    [node({ k: "call", callee: "v:p.ts#half" }), "half"],
    [read, "o.a"],
    [node({ k: "index", arr: read }), "o.a[…]"],
    [node({ k: "assumeCast", arg: read }), "o.a"],
    [node({ k: "typeTest", op: "typeof" }), "typeof"],
    [node({ k: "lambda" }), "lambda"],
  ])("%#: %o", (expr, name) => expect(operationName(expr)).toBe(name))
})

describe("the corpus", () => {
  const modules = readTsirGoldens(join(REPO, "fixtures/golden/tsir")).modules
  const outcomes = [...translate(modules).declarations.values()]
  const of = (id: string): readonly SourceOperation[] => {
    const found = outcomes.find((o) => o.id === id)!
    return found.status === "emitted" ? found.operations : []
  }
  it("has a place for a narrowing that the emission inserts, at its line", () => {
    const narrowings = of("v:apps/json-get-by-path.ts#getByPathAt").filter((o) => o.names.includes("TsLean.ModelError.unsupported"))
    expect(narrowings.map((o) => [o.operation, o.span.line])).toEqual([["parts[…]", 43]])
  })
  it("is in the order of the source in every declaration", () => {
    for (const o of outcomes) if (o.status === "emitted") expect(o.operations.map((x) => x.span.end)).toEqual(o.operations.map((x) => x.span.end).toSorted((a, b) => a - b))
  })
})
