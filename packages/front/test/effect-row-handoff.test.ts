import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirProgram, TsirStmt, TsirType } from "@ts-lean/tsir"
import { extractProgram, type ExtractResult } from "../src/extract.ts"
import { externalHandOffViolations } from "../src/ownership/external.ts"
import { EFFECT_ROWS, effectRowContract } from "../src/registry/effect.ts"
import { syntheticProgram } from "../../tsir/test/support/positions.ts"

/** T-P5-13 (EL-COMP-007 §9 R-External, `TSL-E309`; EL-COMP-011 §10): a value handed to an Effect row.
 *
 * Every `pkg:effect/Effect#…` row the adapter lowers to a `libCall` carries a contract (`EFFECT_ROWS[row].contract`):
 * it captures every argument place and modifies none. The capture is MODELLED: the row retains the operand in the
 * Effect value it returns, and the Lean encoding holds it there too, so `ownership/external.ts` accepts the hand-off
 * (`Effect.fail(e)` of a record parameter, T-P5-03b finding F6). What a write after it could make observable stays
 * refused: a write by the program is a write to a value another name holds (TSL-E314 / TSL-E313, spec 007 §3, §4a),
 * and an Effect whose success or error channel can hold a writable slot is a writable operand for code whose body is
 * not in the program (TSL-E309), which could run it and write what it fails or succeeds with. */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/front/test/fixtures/effect-row-handoff"
let fixture: Promise<ExtractResult> | undefined
/** The fixture as the pipeline extracts it: every ownership finding refuses its declaration. */
const extracted = (): Promise<ExtractResult> => (fixture ??= extractProgram(`${DIR}/tsconfig.json`, { repoRoot: repositoryRoot() }))
const outcomeOf = (x: ExtractResult, name: string) => x.outcomes.find((o) => o.decl === `v:${DIR}/input.ts#${name}`)
const SOURCE = readFileSync(join(repositoryRoot(), DIR, "input.ts"), "utf8").split("\n")
/** The 1-based lines of the declaration `name` in the fixture: from its `const` line to the next declaration. */
const linesOf = (name: string): readonly [number, number] => {
  const start = SOURCE.findIndex((line) => line.replace(/^export /, "").startsWith(`const ${name} `))
  const next = SOURCE.findIndex((line, i) => i > start && /^(export|const) /.test(line))
  return [start + 1, next < 0 ? SOURCE.length : next]
}
/** The located error `code` inside the declaration `name`. */
const messageOf = (x: ExtractResult, code: string, name: string) => {
  const [from, to] = linesOf(name)
  return x.program.diagnostics.find((d) => d.category === "error" && d.code === code && d.span.file === `${DIR}/input.ts` && d.span.line >= from && d.span.line <= to)?.message
}

describe("T-P5-13 the Effect rows' R-External contract", () => {
  it("captures every argument place of every row and modifies none", () => {
    expect(Object.keys(EFFECT_ROWS).sort()).toEqual(["all", "catch", "catchTag", "fail", "flatMap", "map", "option", "result", "succeed", "sync"])
    for (const [name, row] of Object.entries(EFFECT_ROWS)) {
      const places = Array.from({ length: row.arity }, (_, place) => place)
      expect(row.contract, name).toEqual({ modifies: [], captures: places })
      expect(effectRowContract(`pkg:effect/Effect#${name}`), name).toBe(row.contract)
    }
    expect(EFFECT_ROWS["catchTag"]!.contract.captures).toEqual([0, 1, 2])
  })

  it("contracts the generator block's owner, and no other model: the port forms stay uncontracted", () => {
    expect(effectRowContract("pkg:effect/Effect#gen")).toEqual({ modifies: [], captures: [0] })
    for (const model of [
      "pkg:effect/Context#Service",
      "pkg:effect/Context#Service.op",
      "pkg:effect/Effect#Effect",
      "pkg:effect/Effect#runSync",
      "pkg:effect/Effect#toString",
      "pkg:effect/Effect#constructor",
      "pkg:effect/Option#map",
      "pkg:other/Effect#fail",
      "pkg:effect/Effect#fail.x",
      "x:pkg:effect/Effect#fail",
    ]) {
      expect(effectRowContract(model), model).toBeUndefined()
    }
  })
})

describe("T-P5-13 a value handed to an Effect row (extraction, ownership applied)", () => {
  const KEPT = ["keptFailParam", "keptSucceedParam", "keptFailLocal", "keptFailCallResult", "keptFailLiteral", "keptGenFail", "keptRefail", "keptMkFail", "keptHandNumber"]
  it.each(KEPT)("%s is extracted", async (name) => {
    const x = await extracted()
    expect(outcomeOf(x, name), name).toMatchObject({ status: "extracted", codes: [] })
    expect(x.program.modules.some((m) => m.functions.some((f) => f.name === name)), name).toBe(true)
  })

  const REFUSED: ReadonlyArray<readonly [string, string, readonly string[]]> = [
    // A write between building the effect and running it (the negative case of the admission).
    ["refusedWriteAfterFail", "TSL-E314", ["`e.code` is assigned in place"]],
    ["refusedWriteAfterCall", "TSL-E314", ["`e.code` is assigned in place"]],
    ["refusedPushAfterSucceed", "TSL-E313", ["`Array#push`", "the local `xs`"]],
    // An Effect whose error, or success, channel holds a record, handed to a function value whose body is not in the program.
    ["refusedHandFailure", "TSL-E309", ["the function value `run`", "a write by it would not reach the model"]],
    ["refusedHandSuccess", "TSL-E309", ["the function value `run`", "a write by it would not reach the model"]],
  ]
  it.each(REFUSED)("%s is refused %s", async (name, code, fragments) => {
    const x = await extracted()
    expect(outcomeOf(x, name), name).toMatchObject({ status: "refused", codes: [code] })
    const message = messageOf(x, code, name)
    for (const fragment of fragments) expect(message, name).toContain(fragment)
  })

  it("no hand-off to an Effect row is a TSL-E309 finding", async () => {
    const x = await extracted()
    expect(x.program.diagnostics.filter((d) => d.code === "TSL-E309" && /pkg:effect\//.test(d.message))).toEqual([])
  })
})

describe("T-P5-13 the T-P5-03b rows (finding F6): Effect.fail(e) of a record parameter", () => {
  it("rows.ts#failRow and #genRow are extracted in the production extraction", async () => {
    const x = await extractProgram("packages/front/test/fixtures/effect-adapter/tsconfig.json", { repoRoot: repositoryRoot() })
    for (const name of ["failRow", "genRow"]) {
      expect(x.outcomes.find((o) => o.decl === `v:packages/front/test/fixtures/effect-adapter/rows.ts#${name}`), name).toMatchObject({ status: "extracted", codes: [] })
    }
    expect(x.program.diagnostics.filter((d) => d.code === "TSL-E309" && d.span.file.endsWith("effect-adapter/rows.ts"))).toEqual([])
  })
})

/** Hand-built TSIR for what the fixture cannot vary one channel at a time. */
describe("T-P5-13 R-External over hand-built TSIR", () => {
  const span = (start: number) => ({ file: "input.ts", start, end: start + 1, line: 1, column: start })
  const NUM: TsirType = { k: "num" }
  const NEVER: TsirType = { k: "lib", model: "lib:ts/never#type" as never, args: [] }
  const REC: TsirType = { k: "ref", decl: "t:input.ts#Rec" as never }
  const effect = (a: TsirType, e: TsirType, r: TsirType): TsirType => ({ k: "lib", model: "pkg:effect/Effect#Effect" as never, args: [a, e, r] })
  const v = (ref: string, type: TsirType, start = 10): TsirExpr => ({ k: "var", ref: ref as never, type, span: span(start) })
  const ret = (value: TsirExpr): TsirStmt => ({ k: "return", value })
  const messages = (p: TsirProgram) => externalHandOffViolations(p).map((x) => x.message)
  const withRec = (p: TsirProgram): TsirProgram => {
    ;(p.modules[0] as { types: unknown }).types = [{ k: "record", id: "t:input.ts#Rec", name: "Rec", fields: [{ name: "n", type: NUM, optional: false }], exact: true }]
    return p
  }

  it("an Effect handed to a function value is writable exactly when its success or error channel is; the requirement is not carried", () => {
    const handed = (type: TsirType) => {
      const fnType: TsirType = { k: "fn", params: [type], result: NUM, throws: null }
      const body = [ret({ k: "call", callee: "l:probe_run" as never, args: [v("l:probe_eff", type)], type: NUM, span: span(30) })]
      return messages(withRec(syntheticProgram([{ name: "probe", exported: false, params: [{ name: "eff", type }, { name: "run", type: fnType }], body }])))
    }
    expect(handed(effect(NUM, NEVER, NEVER))).toEqual([])
    expect(handed(effect(REC, NEVER, NEVER))).toHaveLength(1)
    expect(handed(effect(NUM, REC, NEVER))).toHaveLength(1)
    expect(handed(effect(NUM, { k: "option", some: REC, none: "undef" }, NEVER))).toHaveLength(1)
    expect(handed(effect(NUM, NEVER, REC))).toEqual([])
    expect(handed(effect(NUM, NEVER, NEVER))).toEqual([])
  })

  it("a record parameter handed to an Effect row is accepted; to a port operation, or a row-like model outside the table, it is refused", () => {
    const handedTo = (model: string) => {
      const call: TsirExpr = { k: "libCall", model: model as never, form: null, receiver: null, args: [v("l:probe_e", REC)], type: effect(NEVER, REC, NEVER), span: span(30) }
      return messages(withRec(syntheticProgram([{ name: "probe", exported: true, params: [{ name: "e", type: REC }], body: [ret(call)] }])))
    }
    expect(handedTo("pkg:effect/Effect#fail")).toEqual([])
    expect(handedTo("pkg:effect/Effect#succeed")).toEqual([])
    const port = handedTo("pkg:effect/Context#Service.op")
    expect(port).toHaveLength(1)
    expect(port[0]).toContain("the external `pkg:effect/Context#Service.op`, and nothing says that it leaves the value unchanged")
    expect(handedTo("pkg:effect/Effect#runSync")).toHaveLength(1)
  })
})
