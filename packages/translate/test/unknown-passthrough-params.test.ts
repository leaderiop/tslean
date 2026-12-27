import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P0-46: an `unknown` value that is only passed through, on T-P0-45's carrier `TsLean.Unknown`. A parameter typed
 * `unknown` is the carrier (an omitted optional one is its `undefined`); a required record field typed `unknown` is the
 * carrier; an optional one is `Option TsLean.Unknown`, `none` for an absent key and `some` of the carrier's `undefined`
 * for a key present with `undefined`. `hasCustom` is `fixtures/apps/policy-relationship-signature.ts#hasCustom`
 * verbatim. The emitted Lean is elaborated and each function is `#guard`ed against the value Node computes by running
 * the fixture: the key's presence (`"params" in r`), the value it holds, and the fields beside it. */

const DIR = "packages/translate/test/fixtures/unknown-passthrough-params"
const REL = `${DIR}/input.ts`
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

async function fixture(): Promise<{ mod: TsirModule; outcomes: readonly { readonly decl: string; readonly status: string }[] }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, outcomes }
}

type Fn = (...args: unknown[]) => unknown
const node = async (): Promise<Record<string, Fn>> => (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>

const s = (x: string): string => `(TsLean.JsString.ofUtf16 ${JSON.stringify(x)})`
const n = (k: number): string => `(TsLean.JsNum.int (${k}))`
const strs = (xs: readonly string[]): string => `[${xs.map(s).join(", ")}]`

/** A JSON-like JavaScript value as the `TsLean.Unknown` carrier (integers, strings, booleans, `null`, `undefined`,
 * dense arrays and plain objects in their own-key order). */
function unknownTerm(v: unknown): string {
  if (v === null) return "TsLean.Unknown.null"
  if (v === undefined) return "TsLean.Unknown.undef"
  if (typeof v === "boolean") return `(TsLean.Unknown.bool ${v})`
  if (typeof v === "number") {
    if (!Number.isInteger(v)) throw new Error(`unknownTerm: ${v} is not an integer`)
    return `(TsLean.Unknown.num ${n(v)})`
  }
  if (typeof v === "string") return `(TsLean.Unknown.str ${s(v)})`
  if (Array.isArray(v)) return `(TsLean.Unknown.arr [${v.map(unknownTerm).join(", ")}])`
  if (typeof v === "object") return `(TsLean.Unknown.obj [${Object.keys(v).map((k) => `(${s(k)}, ${unknownTerm((v as Record<string, unknown>)[k])})`).join(", ")}])`
  throw new Error(`unknownTerm: ${typeof v}`)
}

/** The optional field `key` of a Node result as the Lean option: `none` when the key is absent. */
function optionalTerm(o: object, key: string, term: (v: never) => string): string {
  return key in o ? `(some ${term((o as Record<string, never>)[key]!)})` : "none"
}

/** `#guard` that `call` runs to `.ok r` and `pred` holds of `r` (the fault type, free in every emitted function, fixed). */
const holds = (call: string, pred: string): string => `#guard (match ((${call} : TsLean.JsResult Empty _)).run with | some (.ok r) => ${pred} | _ => false)`

const VALUES: readonly unknown[] = [undefined, null, 0, -3, "", "s", true, false, [], {}, [1, [2, "x"]], { a: { b: null }, c: [undefined] }]

const OPTIONS: readonly (readonly string[] | undefined)[] = [undefined, [], ["a", "b"]]

function program(mod: TsirModule, guards: readonly string[]): string {
  return [HEADER([mod]), moduleText(mod).join("\n"), `open ${namespacePrefix(REL)}`, ...guards].join("\n")
}

describe("an `unknown` value passed through a parameter, a required field and an optional field (T-P0-46)", () => {
  it("every declaration of the fixture extracts", async () => {
    const { outcomes } = await fixture()
    const mine = outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`)).map((o) => [o.decl.slice(`v:${REL}#`.length), o.status])
    expect(mine.sort()).toEqual(
      ["envelope", "fieldsKey", "forward", "hasCustom", "merged", "payloadIsNull", "payloadOf", "relabel", "resourceIdentity", "setPayload", "stamp", "withPresent"].map((name) => [name, "extracted"]),
    )
  })

  it("the optional field is `Option TsLean.Unknown`, set to `none` or `some` of the parameter by the conditional spread; its codec has it", async () => {
    const { mod } = await fixture()
    const header = HEADER([mod])
    expect(header).toMatch(/structure Shape_tag_fields_name_params_\w+ where\n {2}_tag : TsLean\.JsString\n {2}fields : \(Option \(List TsLean\.JsString\)\)\n {2}name : TsLean\.JsString\n {2}params : \(Option TsLean\.Unknown\)\n {2}deriving Repr, BEq/)
    expect(header).toMatch(/structure Shape_id_payload_\w+ where\n {2}id : TsLean\.JsNum\n {2}payload : TsLean\.Unknown\n {2}deriving Repr, BEq/)
    const body = moduleText(mod).join("\n")
    expect(body).toMatch(/def hasCustom \{ε : Type\} \(name : TsLean\.JsString\) \(params : TsLean\.Unknown\) \(options : \(Option /)
    expect(body).toContain("if (TsLean.Unknown.isUndef params) then")
    expect(body).toContain("params := none")
    expect(body).toContain("params := (some params)")
    expect(body).not.toContain("no codec for")
    expect(body).toContain('TsLean.Oracle.optField fields "params" TsLean.Oracle.decUnknown')
  })

  it("type-checks with the real compiler and evaluates to the Node results", { timeout: 600000 }, async () => {
    const { mod } = await fixture()
    const js = await node()
    const guards: string[] = []
    for (const v of VALUES) {
      const u = unknownTerm(v)
      for (const fields of OPTIONS) {
        const out = js.hasCustom!("n", v, fields === undefined ? undefined : { fields }) as object
        const options = fields === undefined ? "none" : `(some ({ fields := (some ${strs(fields)}) } : Record_FieldOptions))`
        const params = optionalTerm(out, "params", unknownTerm)
        const outFields = optionalTerm(out, "fields", (xs: readonly string[]) => strs(xs))
        guards.push(holds(`hasCustom ${s("n")} ${u} ${options}`, `r._tag == ${s("HasCustom")} && r.name == ${s("n")} && r.params == ${params} && r.fields == ${outFields}`))
      }
      const forwarded = js.forward!("m", v) as object
      guards.push(holds(`forward ${s("m")} ${u}`, `r.params == ${optionalTerm(forwarded, "params", unknownTerm)} && r.fields == none`))
      const present = js.withPresent!("p", v) as object
      guards.push(holds(`withPresent ${s("p")} ${u}`, `r._tag == ${s("Present")} && r.params == ${optionalTerm(present, "params", unknownTerm)}`))
      guards.push(holds(`envelope ${n(1)} ${u} >>= payloadOf`, `r == ${unknownTerm(js.payloadOf!(js.envelope!(1, v)))}`))
      const relabelled = js.relabel!(js.envelope!(1, v), 2) as { readonly id: number; readonly payload: unknown }
      guards.push(holds(`envelope ${n(1)} ${u} >>= fun e => relabel e ${n(2)}`, `r.id == ${n(relabelled.id)} && r.payload == ${unknownTerm(relabelled.payload)}`))
      // The spread update overwriting the passthrough field with the carrier (the base's payload is `0`).
      const repaid = js.setPayload!(js.envelope!(1, 0), v) as { readonly id: number; readonly payload: unknown }
      guards.push(holds(`envelope ${n(1)} ${unknownTerm(0)} >>= fun e => setPayload e ${u}`, `r.id == ${n(repaid.id)} && r.payload == ${unknownTerm(repaid.payload)}`))
      guards.push(holds(`envelope ${n(1)} ${u} >>= payloadIsNull`, `r == ${String(js.payloadIsNull!(js.envelope!(1, v)))}`))
      for (const renumber of [false, true]) {
        const mergedOut = js.merged!(js.envelope!(1, v), renumber) as { readonly id: number; readonly payload: unknown }
        guards.push(holds(`envelope ${n(1)} ${u} >>= fun e => merged e ${renumber}`, `r.id == ${n(mergedOut.id)} && r.payload == ${unknownTerm(mergedOut.payload)}`))
      }
    }
    // Node's values for the shapes the guards pin: an omitted or `undefined` argument leaves the key absent, any other
    // value (`null` included) is stored; a key written with `undefined` is present.
    expect("params" in (js.hasCustom!("n") as object)).toBe(false)
    expect("params" in (js.hasCustom!("n", undefined) as object)).toBe(false)
    expect((js.hasCustom!("n", null) as { readonly params?: unknown }).params).toBe(null)
    expect("params" in (js.withPresent!("p", undefined) as object)).toBe(true)
    const result = await lean(program(mod, guards))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(guards.length).toBe(VALUES.length * (OPTIONS.length + 8))
  })

  it("control: a guard that contradicts Node fails (an omitted `params` is an absent key, not a stored `undefined`)", { timeout: 600000 }, async () => {
    const { mod } = await fixture()
    const result = await lean(program(mod, [holds(`hasCustom ${s("n")} TsLean.Unknown.undef none`, "r.params == (some TsLean.Unknown.undef)")]))
    expectRejected(result, FALSE_GUARD)
    expect(result.output).toContain("did not evaluate to `true`")
  })

  it("control: a key written with `undefined` is present, not absent", { timeout: 600000 }, async () => {
    const { mod } = await fixture()
    const result = await lean(program(mod, [holds(`withPresent ${s("p")} TsLean.Unknown.undef`, "r.params == none")]))
    expectRejected(result, FALSE_GUARD)
    expect(result.output).toContain("did not evaluate to `true`")
  })
})
