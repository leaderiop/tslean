import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { Effect } from "effect"
import { beforeAll, describe, expect, it } from "vitest"
import { fieldValueType } from "@ts-lean/tsir"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-258: the value a row of `Effect` hands to its callback lands at the parameter the callback declares. Each function of
 * `input.ts` is run in Node and in the real Lean compiler, on the same arguments. */

const DIR = "packages/translate/test/fixtures/effect-callback-parameter"
const REL = `${DIR}/input.ts`
const REFUSED = `${DIR}/refused.ts`

type Args = readonly unknown[]
type Fn = (...args: Args) => Effect.Effect<unknown, unknown>

const l = { v: 3, n: 4 }
const none = { v: undefined, n: 4 }
const a = { _tag: "A", v: 5 }
const c = { _tag: "C", v: 6 }
const missing = { _tag: "Missing", key: 7 }
const closed = { _tag: "Closed", key: 8 }
const CASES: readonly (readonly [string, Args])[] = [
  ["mapped", [l]], ["mapped", [none]], ["mappedBindings", [l]], ["flatMapped", [l]], ["flatMapped", [none]], ["flatMappedBindings", [l]],
  ["caught", [l]], ["caught", [none]],
  ["tagged", [a]], ["tagged", [c]], ["taggedUnion", [a]], ["taggedUnion", [c]],
  ["taggedInterface", [missing]], ["taggedInterface", [closed]], ["taggedTag", [missing]], ["taggedTag", [closed]],
  ["mapYield", [l]], ["flatMapYield", [l]], ["catchYield", [l]], ["taggedYield", [a]], ["taggedYield", [c]],
  ["optional", [0]], ["absent", [undefined]], ["optionalParameter", [9]], ["nullable", [9]], ["nullable", [null]],
  ["variant", [a]], ["widerUnion", [a]], ["widerUnion", [c]], ["eitherKind", [9]],
  ["list", [[]]], ["list", [[none, l]]], ["pair", [l]], ["pair", [none]], ["entries", [9]], ["computation", [l]], ["computation", [none]],
  ["narrower", [9]], ["neverFails", [9]],
  ["rest", [9]], ["restConverted", [l]], ["restConverted", [none]], ["restAlias", [l]],
  ["shadowed", [10, l]], ["nested", [l]], ["nested", [none]],
]

let modules: readonly TsirModule[]
let status: ReadonlyMap<string, { readonly status: string; readonly codes: readonly string[] }>
beforeAll(async () => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  modules = program.modules
  status = new Map(outcomes.map((o) => [o.decl, o]))
}, 600000)
const moduleAt = (path: string): TsirModule => modules.find((m) => m.path === path)!

const num = (v: unknown): string => `(TsLean.JsNum.int (${v as number}))`

/** The Lean term of an argument of a case. */
function term(v: unknown, type: TsirType, mod: TsirModule): string {
  switch (type.k) {
    case "num": return num(v)
    case "undef": return "()"
    case "array": return `[${(v as Args).map((e) => term(e, type.elem, mod)).join(", ")}]`
    case "option": return v === undefined || v === null ? "none" : `(some ${term(v, type.some, mod)})`
    case "ref": {
      const decl = mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "union") {
        const variant = decl.variants.find((w) => w.tag === (v as { readonly _tag: string })._tag)!
        return `(.${variant.tag as string} ${term(v, { k: "ref", decl: variant.record } as TsirType, mod)})`
      }
      if (decl?.k === "record") return `{ ${decl.fields.map((f) => `${f.name} := ${term((v as Record<string, unknown>)[f.name], fieldValueType(f), mod)}`).join(", ")} }`
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

/** The Lean pattern and test that a run of the computation gives what Node gives: its success, or a typed failure, a variant of one
 * number. */
function outcomeOf(computation: Effect.Effect<unknown, unknown>): string {
  const run = Effect.map(computation, (value) => ({ value, failed: false }))
  const { value, failed } = Effect.runSync(Effect.catch(run, (error) => Effect.succeed({ value: error, failed: true })))
  if (failed) {
    const { _tag, ...fields } = value as { readonly _tag: string }
    return `some (.error (.thrown (.fail (.${_tag} e)))) => ${Object.entries(fields).map(([name, field]) => `decide (e.${name} = ${num(field)})`).join(" && ")}`
  }
  // `narrower`: a function, read at two arguments.
  if (typeof value === "function") return `some (.ok f) => (match (f ${num(2)} ${num(3)}).run with | some (.ok r) => decide (r = ${num(value(2, 3))}) | _ => false)`
  return `some (.ok r) => decide (r = ${typeof value === "string" ? `TsLean.JsString.ofUtf16 ${JSON.stringify(value)}` : num(value)})`
}

const refusals = (mod: TsirModule): ReadonlyMap<string, { readonly code?: string; readonly detail?: string }> =>
  new Map([...translate([mod]).declarations].filter(([, d]) => d.status !== "emitted").map(([id, d]) => [id.split("#")[1]!, d as { readonly code?: string }]))

describe("the parameter of the callback of an Effect row (T-P6-258)", () => {
  it("is the value Node hands over, at the type the callback declares, in the real Lean compiler", { timeout: 900000 }, async () => {
    const mod = moduleAt(REL)
    const node = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    expect(new Set(CASES.map(([name]) => name))).toEqual(new Set(Object.keys(node)))
    expect(refusals(mod)).toEqual(new Map())
    const emitted = moduleText(mod).join("\n")
    // `absent`: the value is not read, and Lean's linter is told so.
    expect(emitted).toMatch(/fun \(_ : Unit\) => let x : \(Option TsLean\.JsNum\) := none; /)
    const guard = (name: string, args: Args, outcome: string = outcomeOf(node[name]!(...args))): string => {
      const { params } = mod.functions.find((f) => f.name === name)!
      const call = `(${name}${emitted.includes(`def ${name} {ε : Type}`) ? " (ε := TsLean.TslValue)" : ""} ${params.map((p, i) => term(args[i], p.type, mod)).join(" ")})`
      return `#guard (match ${call}.run with | some (.ok computation) => (match (computation ()).run with | ${outcome} | _ => false) | _ => false)`
    }
    const head = [HEADER([mod]), emitted, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`]
    const outcome = await lean([...head, ...CASES.map(([name, args]) => guard(name, args))].join("\n"), { name: "EffectCallbackParameter", runTimeoutMs: 600000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    // Control: a guard rejects another value.
    const rejected = await lean([...head, guard("mapped", [l], `some (.ok r) => decide (r = ${num(4)})`)].join("\n"), { name: "EffectCallbackParameterControl", runTimeoutMs: 600000 })
    expect(rejected.output).toContain("did not evaluate to `true`")
  })

  it("is refused at its function where it has no conversion, and the rest of the module elaborates", { timeout: 900000 }, async () => {
    const mod = moduleAt(REFUSED)
    const excess = (row: string, path: string): string => `parameter at \`Effect.${row}\`'s callback: the value the row hands over converts through a position nothing checks for an excess key (${path})`
    const refused = refusals(mod)
    expect(Object.fromEntries([...refused].map(([name, d]) => [name, `${d.code}: ${d.detail}`]))).toEqual({
      gains: `TSL-E512: ${excess("map", "z")}`,
      gainsInList: `TSL-E512: ${excess("flatMap", "[].z")}`,
      gainsInRest: `TSL-E512: ${excess("map", "z")}`,
      gainsCaught: `TSL-E512: ${excess("catch", "z")}`,
      tupleAsList: "TSL-E512: parameter at `Effect.map`'s callback: [num, 1] → num[] has no conversion",
      defaulted: expect.stringMatching(/^TSL-E500: `Effect\.map` whose callback is not an arrow of at most one parameter with an expression body/),
      destructured: expect.stringMatching(/^TSL-E500: `Effect\.map` whose callback is not an arrow of at most one parameter with an expression body/),
    })
    for (const [name, code] of [["keys", "TSL-E305"], ["same", "TSL-E303"], ["written", "TSL-E313"]] as const) expect(status.get(`v:${REFUSED}#${name}`), name).toMatchObject({ status: "refused", codes: [code] })
    const text = moduleText(mod).join("\n")
    expect(text).toContain("def converted ")
    const outcome = await lean([HEADER([mod]), text].join("\n"), { name: "EffectCallbackParameterRefused", runTimeoutMs: 600000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })
})
