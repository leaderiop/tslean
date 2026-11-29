import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"

/** T-BLT-31 (C03.38, D-03 §3): a member call that is part of an optional chain is selected on the PAYLOAD of its option
 * receiver, so the front records the row's form (a `libCall`), not an opaque `extCall`. The node keeps its shape
 * (`tsir/0.3`, D-10 §5): `receiver` is the chain (`P | undefined`), `type` the chain's type. A call no form accepts on
 * the payload (`thisArg`) stays an external, and a call that is not part of a chain is recorded as before. */

const DIR = "packages/translate/test/fixtures/optional-chain-calls"
const REL = `${DIR}/forms.ts`
const REPO = new URL("../../..", import.meta.url).pathname

type Call = Extract<TsirExpr, { readonly k: "libCall" | "extCall" }>

let cached: Promise<TsirModule> | undefined
const fixture = (): Promise<TsirModule> =>
  (cached ??= extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO }).then(({ program, outcomes }) => {
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
    return program.modules.find((m) => m.path === REL) as TsirModule
  }))

/** The library calls of one function's body, outermost first. */
async function callsOf(fn: string): Promise<Call[]> {
  const mod = await fixture()
  const out: Call[] = []
  const walk = (n: unknown): void => {
    if (Array.isArray(n)) return n.forEach(walk)
    if (typeof n !== "object" || n === null) return
    const e = n as { k?: string }
    if (e.k === "libCall" || e.k === "extCall") out.push(n as Call)
    Object.values(n).forEach(walk)
  }
  walk(mod.functions.find((f) => f.name === fn)!.body)
  return out
}

const opt = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" })
const NUM_ARR: TsirType = { k: "array", elem: { k: "num" }, readonly: false }

describe("the front selects the call form on an optional chain's payload (T-BLT-31)", () => {
  it.each([
    ["includesC", "Array.includes:num"],
    ["findC", "Array.find"],
    ["splitC", "String.split"],
    ["hasC", "Set.has"],
    ["mapC", "Array.map"],
    ["sliceC", "Array.slice"],
  ])("%s records the libCall of %s", async (fn, form) => {
    const [call] = await callsOf(fn)
    expect(call).toMatchObject({ k: "libCall", form })
  })

  it("the recorded receiver is the chain (`P | undefined`) and the type the chain's type", async () => {
    const [map] = await callsOf("mapC")
    expect(map).toMatchObject({ k: "libCall", form: "Array.map", type: opt(NUM_ARR) })
    expect((map as Extract<Call, { k: "libCall" }>).receiver!.type).toMatchObject(opt(NUM_ARR))
    const [find] = await callsOf("findC")
    expect(find).toMatchObject({ type: opt({ k: "num" }) })
    const [slice] = await callsOf("sliceC")
    expect((slice as Extract<Call, { k: "libCall" }>).receiver!.type).toMatchObject(opt(NUM_ARR))
  })

  it("a call no form accepts on the payload stays an opaque external (`thisArg`)", async () => {
    const [call] = await callsOf("thisArgC")
    expect(call).toMatchObject({ k: "extCall", ext: "x:es/Array#prototype.map" })
  })

  it("a call that is not part of an optional chain is recorded as before (plain receiver, plain type)", async () => {
    const [includes] = await callsOf("includesP")
    expect(includes).toMatchObject({ k: "libCall", form: "Array.includes:num", type: { k: "bool" } })
    expect((includes as Extract<Call, { k: "libCall" }>).receiver!.type).toMatchObject(NUM_ARR)
    const [map] = await callsOf("mapP")
    expect(map).toMatchObject({ k: "libCall", form: "Array.map", type: NUM_ARR })
  })
})
