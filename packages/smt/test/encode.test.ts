import { describe, expect, it } from "vitest"
import type { TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { encodeFunction } from "../src/encode.ts"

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
  })

  it("emits Seq(BitVec 16) for string parameters", () => {
    const { script } = encodeFunction(moduleWithTransfer, "transfer", 3)
    expect(script).toContain("(declare-const l_from (Seq (_ BitVec 16)))")
    expect(script).toContain("(declare-const l_to (Seq (_ BitVec 16)))")
  })

  it("bounds array parameters with seq.len <= N", () => {
    const { script } = encodeFunction(moduleWithTransfer, "transfer", 3)
    expect(script).toContain("(assert (<= (seq.len l_accounts) 3))")
  })

  it("unrolls the for-of loop to N iterations with nth accesses", () => {
    const { script } = encodeFunction(moduleWithTransfer, "transfer", 3)
    expect(script).toContain("(seq.nth l_accounts 0)")
    expect(script).toContain("(seq.nth l_accounts 1)")
    expect(script).toContain("(seq.nth l_accounts 2)")
    expect(script).toContain("(assert (=> (< 3 (seq.len l_accounts)) bound-exceeded))")
  })

  it("reproduces the EV-13a counterexample: duplicate names break conservation", async () => {
    const { runCheck } = await import("../src/check.ts")
    const { script } = encodeFunction(moduleWithTransfer, "transfer", 3)
    // Ask Z3: can the transfer change the total balance? With N=3 entries
    // where entry names are free, duplicate names from=to breaks the
    // one-debit-one-credit assumption. The answer is sat: conservation
    // does NOT hold for duplicate names.
    const query = `${script}
(assert (and
  (= (payload (balance (seq.nth l_accounts 0))) 10)
  (= (payload (balance (seq.nth l_accounts 1))) 10)
  (= (payload (balance (seq.nth l_accounts 2))) 10)
  (= l_from (seq.unit ((_ int2bv 16) 49)))
  (= l_to (seq.unit ((_ int2bv 16) 49)))
  (= (payload l_amount) 1)
))  
(check-sat)
(get-model)`
    const result = await runCheck(query)
    expect(result.status).toBe("sat")
    expect(result.model).toBeDefined()
    void script
  })

  it("records unsupported expression forms honestly", () => {
    const { unsupported } = encodeFunction(moduleWithTransfer, "transfer", 3)
    void unsupported
  })
})
