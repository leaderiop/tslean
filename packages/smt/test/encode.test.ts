import { describe, expect, it } from "vitest"
import type { TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { encodeFunction, RECORD_TREE_LIMIT, recordDeclsOf } from "../src/encode.ts"

const STR = { k: "str" } as TsirType
const NUM = { k: "num" } as TsirType
const ENTRY_REF = { k: "ref", decl: "t:ledger#Entry" } as TsirType
const ENTRY_ARRAY = { k: "array", elem: ENTRY_REF, readonly: false } as TsirType

/** The EV-13 transfer model hand-authored as TSIR: `transfer(accounts, from,
 * to, amount)` debits every entry whose name matches `from` and credits
 * every entry whose name matches `to`, then returns the updated array. The
 * for-of loop unrolls at encode time to N bounded iterations. */
const transferModule: TsirModule = {
  path: "fixtures/apps/ledger-service.ts",
  types: [
    {
      k: "record",
      id: "t:ledger#Entry",
      name: "Entry",
      fields: [
        { name: "name", type: STR, optional: false },
        { name: "balance", type: NUM, optional: false },
      ],
      exact: true,
    },
  ],
  functions: [],
  constants: [],
  externals: [],
  assumptions: [],
  functions_override: undefined,
} as unknown as TsirModule

const transferFn = {
  id: "v:ledger#transfer",
  name: "transfer",
  exported: true,
  typeParams: [],
  params: [
    { id: "l:accounts", name: "accounts", type: ENTRY_ARRAY },
    { id: "l:from", name: "from", type: STR },
    { id: "l:to", name: "to", type: STR },
    { id: "l:amount", name: "amount", type: NUM },
  ],
  result: ENTRY_ARRAY,
  throws: null,
  effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] },
  ownership: null,
  specs: null,
  span: { file: "ledger.ts", start: 0, end: 0, line: 1, column: 1 },
  body: [
    {
      k: "forOf",
      binding: "l:entry",
      iterable: { k: "var", ref: "l:accounts" },
      body: [
        {
          k: "if",
          cond: {
            k: "eq",
            strict: true,
            negate: false,
            l: { k: "field", obj: { k: "var", ref: "l:entry" }, name: "name" },
            r: { k: "var", ref: "l:from" },
          },
          then: [
            {
              k: "assign",
              target: {
                k: "field",
                obj: { k: "var", ref: "l:entry" },
                name: "balance",
              },
              value: {
                k: "num",
                op: "sub",
                args: [
                  { k: "field", obj: { k: "var", ref: "l:entry" }, name: "balance" },
                  { k: "var", ref: "l:amount" },
                ],
              },
            },
          ],
          else: [],
        },
        {
          k: "if",
          cond: {
            k: "eq",
            strict: true,
            negate: false,
            l: { k: "field", obj: { k: "var", ref: "l:entry" }, name: "name" },
            r: { k: "var", ref: "l:to" },
          },
          then: [
            {
              k: "assign",
              target: {
                k: "field",
                obj: { k: "var", ref: "l:entry" },
                name: "balance",
              },
              value: {
                k: "num",
                op: "add",
                args: [
                  { k: "field", obj: { k: "var", ref: "l:entry" }, name: "balance" },
                  { k: "var", ref: "l:amount" },
                ],
              },
            },
          ],
          else: [],
        },
      ],
    },
  ] as unknown as TsirStmt[],
} as never

const moduleWithTransfer: TsirModule = {
  ...transferModule,
  functions: [transferFn],
}

describe("encodeFunction", () => {
  it("emits the JsNum algebraic datatype declaration", () => {
    const { script } = encodeFunction(moduleWithTransfer, "transfer", 3)
    expect(script).toContain("(declare-datatypes ((JsNum 0))")
    expect(script).toContain("(jsInt (payload Int))")
    // A fraction carries its exact value, split at its floor (spec 010 §2).
    expect(script).toContain("(jsFrac (fint Int) (fpart Real))")
  })

  it("emits Seq(BitVec 16) for string parameters", () => {
    const { script } = encodeFunction(moduleWithTransfer, "transfer", 3)
    expect(script).toContain("(declare-const |v:l:from| (Seq (_ BitVec 16)))")
    expect(script).toContain("(declare-const |v:l:to| (Seq (_ BitVec 16)))")
  })

  it("bounds array parameters with seq.len <= N", () => {
    const { script } = encodeFunction(moduleWithTransfer, "transfer", 3)
    expect(script).toContain("(assert (<= (seq.len |v:l:accounts|) 3))")
  })

  it("unrolls the for-of loop to N iterations with nth accesses, each guarded by the length", () => {
    const { script } = encodeFunction(moduleWithTransfer, "transfer", 3)
    expect(script).toContain("(seq.nth |v:l:accounts| 0)")
    expect(script).toContain("(seq.nth |v:l:accounts| 1)")
    expect(script).toContain("(seq.nth |v:l:accounts| 2)")
    // Iteration k only runs on paths where the array has more than k items.
    expect(script).toContain("(< 2 (seq.len |v:l:accounts|))")
    expect(script).toMatch(/\(assert \(=> \(and \S+ \(< 3 \(seq\.len \|v:l:accounts\|\)\)\) bound-exceeded\)\)/)
  })

  it("reports the EV-13 element write as unsupported instead of dropping the branch (T-PS-10)", () => {
    // The write `entry.balance = …` sits inside an `if` inside the for-of.
    // The old encoder lost that branch's unsupported entry in its fork and
    // asserted `(=> cond bound-exceeded)`, silently excluding every input
    // that takes the branch: the EV-13a query was sat only vacuously.
    const { unsupported } = encodeFunction(moduleWithTransfer, "transfer", 3)
    expect(unsupported).toContain("write through a field/index place (heap mutation is outside the bounded model)")
  })

  it("reads a constant of a record's type as its value: the datatype has no selector for it (EL-COMP-018)", () => {
    const BOOL = { k: "bool" }
    /** `e.name === value`. */
    const is = (name: string, value: string | boolean) => {
      const type = typeof value === "string" ? STR : BOOL
      return { k: "eq", strict: true, negate: false, l: { k: "field", obj: { k: "var", ref: "l:e", type: ENTRY_REF }, name, optionalChain: false, type }, r: { k: "lit", value, type }, type: BOOL }
    }
    const mod = {
      ...transferModule,
      types: [{ ...(transferModule.types[0] as object), constants: [{ name: "kind", value: "entry" }, { name: "live", value: true }] }],
      functions: [{ ...(transferFn as object), id: "v:ledger#kind", name: "kind", params: [{ id: "l:e", name: "e", type: ENTRY_REF }], result: { k: "bool" }, body: [{ k: "return", value: { k: "logic", op: "and", l: is("kind", "entry"), r: is("live", true), type: BOOL } }] }],
    } as unknown as TsirModule
    const { script, unsupported } = encodeFunction(mod, "kind", 3)
    expect(unsupported).toEqual([])
    expect(script).not.toMatch(/sel:t:ledger#Entry\/(kind|live)/)
    expect(script).toMatch(/\(= true true\)/)
  })

  it("declares the records a query has a value of, and those of their fields and lists, in the order they need; no other (T-P6-448)", () => {
    const record = (name: string, type: TsirType) => ({ k: "record", id: `t:ledger#${name}`, name, exact: true, fields: [{ name: "f", type, optional: false }] })
    const ref = (name: string) => ({ k: "ref", decl: `t:ledger#${name}` }) as TsirType
    const mod = {
      ...transferModule,
      types: [record("Outer", { k: "array", elem: ref("Middle"), readonly: true } as TsirType), record("Other", ref("Inner")), record("Middle", ref("Inner")), record("Inner", NUM)],
      functions: [{ ...(transferFn as object), id: "v:ledger#one", name: "one", params: [{ id: "l:o", name: "o", type: ref("Outer") }], result: NUM, body: [{ k: "return", value: { k: "lit", value: 1, type: NUM } }] }],
    } as unknown as TsirModule
    const { script } = encodeFunction(mod, "one", 3)
    expect([...script.matchAll(/\(declare-datatypes \(\(\|rec:t:ledger#(\w+)\|/g)].map((match) => match[1])).toEqual(["Inner", "Middle", "Outer"])
  })

  it("declares records that each hold the next one with a step for each, in the order in which they can be declared", () => {
    let read = 0
    const chain = (n: number): TsirModule => ({
      ...transferModule,
      types: Array.from({ length: n }, (_, i) => ({ k: "record" as const, id: `t:m#R${i}`, name: `R${i}`, exact: true, get fields() {
        read++
        return [{ name: "n", type: i === n - 1 ? NUM : ({ k: "ref", decl: `t:m#R${i + 1}` } as TsirType), optional: false }]
      } })),
    })
    expect([...recordDeclsOf(chain(4)).keys()]).toEqual(["t:m#R3", "t:m#R2", "t:m#R1", "t:m#R0"])
    read = 0
    expect(recordDeclsOf(chain(1000)).size).toBe(1000)
    expect(read).toBeLessThan(10_000)
  })

  it("a record whose value is made of too many records has no declaration, nor has one that holds it; a list of them is one value (T-P6-448)", () => {
    const ref = (i: number): TsirType => ({ k: "ref", decl: `t:m#R${i}` }) as TsirType
    const record = (i: number, types: readonly TsirType[]) => ({ k: "record", id: `t:m#R${i}`, name: `R${i}`, exact: true, fields: types.map((type, at) => ({ name: `f${at}`, type, optional: false })) })
    // A value of R0 is one record, and one of Ri holds two of the one before: 2 ** (i + 1) - 1 records.
    const pairs = Array.from({ length: 28 }, (_, i) => record(i, i === 0 ? [NUM] : [ref(i - 1), ref(i - 1)]))
    const list = record(28, [{ k: "array", elem: ref(24), readonly: true } as TsirType, ref(24)])
    const declared = [...recordDeclsOf({ ...transferModule, types: [...pairs, list] } as unknown as TsirModule).keys()]
    expect(2 ** 25 - 1).toBeLessThanOrEqual(RECORD_TREE_LIMIT)
    expect(2 ** 26 - 1).toBeGreaterThan(RECORD_TREE_LIMIT)
    expect(declared).toEqual([...Array.from({ length: 25 }, (_, i) => `t:m#R${i}`), "t:m#R28"])
  })

  it("a record that holds itself, or one that does, has no declaration", () => {
    const record = (name: string, holds: string) => ({ k: "record", id: `t:m#${name}`, name, exact: true, fields: [{ name: "n", type: { k: "ref", decl: `t:m#${holds}` }, optional: false }] })
    expect(recordDeclsOf({ ...transferModule, types: [record("A", "B"), record("B", "A"), record("C", "A")] } as unknown as TsirModule).size).toBe(0)
  })

  it("declares record datatypes with qualified selectors", () => {
    const { script } = encodeFunction(moduleWithTransfer, "transfer", 3)
    expect(script).toContain("(declare-datatypes ((|rec:t:ledger#Entry| 0)) (((|mk:t:ledger#Entry| (|sel:t:ledger#Entry/name| (Seq (_ BitVec 16))) (|sel:t:ledger#Entry/balance| JsNum)))))")
  })
})
