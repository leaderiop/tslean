import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirFunction, TsirType } from "@ts-lean/tsir"
import { writeBacksOf } from "../src/backward-mode.ts"
import type { ProgramIndex } from "../src/program.ts"
import { TranslatorRefusal } from "../src/refusal.ts"
import { AT, NUM, body, fails, letOf, local, option, ret, undef } from "./fixtures/mutation-model-run/harness.ts"

/** T-TRK-47 (C05.3): the translator's messages name a local by `idName`, its SOURCE name. The second binding of `x` in a
 * declaration is `l:x#2`; a message that cut the kind off by hand called it `x#2`, a name the source does not hold. */

const T: TsirType = { k: "num" }
const SPAN = { file: "m.ts", start: { line: 1, column: 0 }, end: { line: 1, column: 1 } } as never
const v = (ref: string): TsirExpr => ({ k: "var", ref, type: T, span: SPAN }) as unknown as TsirExpr
const field = (obj: TsirExpr, name: string): TsirExpr => ({ k: "field", obj, name, optionalChain: false, type: T, span: SPAN }) as TsirExpr

describe("a message names a numbered local by its source name", () => {
  it("overlapping write-back places of a backward call", () => {
    const callee = {
      id: "v:m.ts#bump", name: "bump",
      params: ["a", "b"].map((name) => ({ id: `l:${name}`, name, type: T })),
      effects: { throws: false, mutatesParams: ["l:a", "l:b"], mutatesCaptures: false, async: false, libEffects: [] },
      ownership: { ownedLocals: ["l:a", "l:b"], borrowedLocals: [], escapingLocals: [] },
      body: [],
    } as unknown as TsirFunction
    const program = { declaration: (id: string) => (id === callee.id ? { kind: "function", id, module: "m.ts", node: callee } : undefined), throws: () => false } as unknown as ProgramIndex
    const call = { k: "call", callee: "v:m.ts#bump", args: [field(v("l:o#2"), "inner"), v("l:o#2")], type: T, span: SPAN } as unknown as Extract<TsirExpr, { readonly k: "call" }>
    let thrown: unknown
    try {
      writeBacksOf(call, program)
    } catch (e) {
      thrown = e
    }
    expect(thrown).toBeInstanceOf(TranslatorRefusal)
    expect((thrown as TranslatorRefusal).detail).toContain("overlapping places (`o.inner` and `o`)")
  })

  it("a read of an absent value in the reference run", () => {
    expect(body([letOf("x#2", undef(), option(NUM)), ret(local("x#2", NUM))])).toBe(fails(`reading \`x\` at ${AT} (an absent value narrowed to its value type)`, "unsupported", false))
  })
})
