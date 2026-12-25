import { describe, expect, it } from "vitest"
import type { TsirConst, TsirFunction, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, leanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { probeScope } from "./support/probe-scope.ts"
import { functionOf, moduleOf } from "./support/translate-one.ts"

/** The one constructor of the internal `DeclarationScope` (`scope.ts` `declarationScope`, D-05 Decision 6, T-FLOW-37):
 * every field is derived from the program and the declaration. A field it leaves out is a type error; these rows pin
 * what each derived field holds for each kind of declaration and mode. */

const P = "input.ts"
const SPAN = { file: P, start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const BOX = `t:${P}#Box`
const ERR = `t:${P}#Err`
const TYPES = [
  { k: "record", id: BOX, name: "Box", fields: [{ name: "v", type: NUM, optional: false }], exact: false },
  { k: "record", id: ERR, name: "Err", fields: [{ name: "code", type: NUM, optional: false }], exact: false },
] as unknown as TsirTypeDecl[]

const plain = functionOf(P, "plain", { params: { x: NUM }, result: NUM, body: [] })
const declared = functionOf(P, "declared", { result: NUM, body: [], throws: { k: "ref", decl: ERR } as TsirType })
const opaque = functionOf(P, "opaque", { result: NUM, body: [], throws: { k: "str" } })
/** A function that writes its uniquely owned parameter `o`: emitted in backward mode (T-OUT-03). */
const writer = ((f: TsirFunction): TsirFunction => ({
  ...f,
  effects: { ...f.effects, mutatesParams: ["l:o"] },
  ownership: { ownedLocals: ["l:o"], escapingLocals: [] },
}) as unknown as TsirFunction)(functionOf(P, "writer", { params: { o: { k: "ref", decl: BOX } as TsirType }, result: { k: "void" }, body: [] }))
/** A backward function over an array parameter: its post-state type is more than one token (`List …`). */
const listWriter = ((f: TsirFunction): TsirFunction => ({
  ...f,
  effects: { ...f.effects, mutatesParams: ["l:xs"] },
  ownership: { ownedLocals: ["l:xs"], escapingLocals: [] },
}) as unknown as TsirFunction)(functionOf(P, "listWriter", { params: { xs: { k: "array", elem: NUM, readonly: false } as TsirType }, result: { k: "void" }, body: [] }))
const constant = { id: `v:${P}#K`, name: "K", exported: true, type: NUM, value: { k: "lit", value: 1, type: NUM, span: SPAN }, span: SPAN } as unknown as TsirConst

/** The scope of `decl` in a program of the types and `decl` alone (the speller hands out a declaration's names once,
 * in emission order, so each probe is the only declaration of its program). */
function scopeOf(decl: TsirFunction | TsirConst) {
  const isConstant = !("params" in decl)
  const program = indexProgram([moduleOf(P, { types: TYPES, functions: isConstant ? [] : [decl as TsirFunction], constants: isConstant ? [decl as TsirConst] : [] })])
  const lean = leanNames(program, DEFAULT_LEAN_ROOT)
  return { s: probeScope(program, lean, decl.id as string), program, lean }
}

describe("declarationScope derives every field from the program and the declaration", () => {
  it("a forward function that never throws: generic ε, no backward state, its result type, empty locals", () => {
    const { s, program, lean } = scopeOf(plain)
    expect(s.program).toBe(program)
    expect(s.lean).toBe(lean)
    expect(s.names.source.id).toBe(plain.id)
    expect(s.errName).toBe("ε")
    expect(s.backward).toBeNull()
    expect(s.thrownType).toBeNull()
    expect(s.resultType).toEqual(NUM)
    expect([...s.writtenBack]).toEqual([])
    expect([...s.locals]).toEqual([])
    expect(s.flows.sites).toEqual([])
    expect([...s.names.invented]).toEqual([])
  })

  it("a function that throws a declared record: the record's Lean name is the error type, and the thrown type is kept", () => {
    const { s, lean } = scopeOf(declared)
    expect(s.errName).toBe(lean.ref(ERR))
    expect(s.thrownType).toEqual({ k: "ref", decl: ERR })
  })

  it("a function with an opaque thrown value: TsLean.TslValue, no thrown type", () => {
    const { s } = scopeOf(opaque)
    expect(s.errName).toBe("TsLean.TslValue")
    expect(s.thrownType).toBeNull()
  })

  it("a backward function: the throw channel pairs the error type with the mutated parameters' post-state", () => {
    const { s, lean } = scopeOf(writer)
    expect(s.backward).toEqual({ mutated: ["l:o"], errBase: "ε", postType: lean.ref(BOX), returns: true })
    expect(s.errName).toBe(`(ε × ${lean.ref(BOX)})`)
  })

  it("a backward function whose post-state type has a space: it is parenthesised in the pair", () => {
    const { s } = scopeOf(listWriter)
    // `leanType` spells the array `(List TsLean.JsNum)`; a post-state type with a space is parenthesised once more,
    // exactly as `emitFunction` did before the constructor (byte-identical signatures).
    expect(s.backward?.postType).toBe("((List TsLean.JsNum))")
    expect(s.errName).toBe(`(ε × ${s.backward?.postType})`)
  })

  it("a module constant whose type holds a function: ε, which its own type binds", () => {
    const { s } = scopeOf({ ...constant, type: { k: "array", elem: { k: "fn", params: [NUM], result: NUM }, readonly: false } } as unknown as TsirConst)
    expect(s.errName).toBe("ε")
  })

  it("no declaration starts in a block of a carrying `try`", () => {
    expect([scopeOf(plain).s.carrying, scopeOf(constant).s.carrying]).toEqual([false, false])
  })

  it("a module constant: the empty error type, forward, a void result, its own flow sites", () => {
    const { s } = scopeOf(constant)
    expect(s.errName).toBe("_root_.Empty")
    expect(s.backward).toBeNull()
    expect(s.thrownType).toBeNull()
    expect(s.resultType).toEqual({ k: "void" })
    expect([...s.writtenBack]).toEqual([])
    expect(s.flows.sites.length).toBeGreaterThan(0)
  })
})
