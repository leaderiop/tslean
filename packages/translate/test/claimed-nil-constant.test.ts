import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { reference } from "../src/model-run.ts"
import { translate } from "../src/translation.ts"
import type { DeclarationOutcome } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-P6-180: a module constant whose initialiser casts a union to a member it is not, or claims a nil of a present value, is
 * refused where it is (`TSL-E502`), and no other one is. The real compiler holds both sides: the constants the reference run
 * lets through elaborate with Node's values, and with the run switched off Lean rejects the ones named `lied…` and gives the ones
 * named `wrong…` (a claimed nil only tested) another value than Node's. */

const DIR = "packages/translate/test/fixtures/claimed-nil-constant"
const REL = `${DIR}/input.ts`

const CLAIM = /(reading `.*`|the index read) at \d+:\d+ \(a value narrowed to a type it does not have\)/
const CAST = /the assumed cast at \d+:\d+ \(`a:cast\.\d+`\) is violated: the value is not of the type asserted/

const nodeValues = async (): Promise<Readonly<Record<string, unknown>>> => (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, unknown>

const fixture = async (): Promise<TsirModule> => {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

/** The Lean term of the value `v` of a constant, at its type. */
function term(v: unknown, type: TsirType, mod: TsirModule): string {
  switch (type.k) {
    case "num":
      return `(TsLean.JsNum.int (${v as number}))`
    case "null":
    case "undef":
      return "()"
    case "bool":
      return String(v)
    // The only literal here is the string tag of a record of its own.
    case "lit":
    case "str":
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "array":
      return `[${(v as readonly unknown[]).map((x) => term(x, type.elem, mod)).join(", ")}]`
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, mod)})`
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, mod)})`
    case "ref": {
      const decl = mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "alias") return term(v, decl.target, mod)
      if (decl?.k === "union") {
        const tag = (v as Record<string, string>)[decl.tagField]!
        return `(.${tag} ${term(v, { k: "ref", decl: decl.variants.find((x) => x.tag === tag)!.record } as TsirType, mod)})`
      }
      if (decl?.k === "record") return `{ ${decl.fields.map((f) => `${f.name} := ${term((v as Record<string, unknown>)[f.name], f.type, mod)}`).join(", ")} }`
      if (decl?.k === "typeofUnion") return `(.${typeof v} ${term(v, { k: typeof v === "string" ? "str" : typeof v === "boolean" ? "bool" : "num" } as TsirType, mod)})`
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

const declarationsOf = (mod: TsirModule): ReadonlyMap<string, DeclarationOutcome> => translate([mod]).declarations

/** The module elaborated by the real compiler, then a guard per constant of `names`: it `is` Node's value, or not. */
const elaborated = (mod: TsirModule, node: Readonly<Record<string, unknown>>, names: readonly string[], is: boolean, name: string) => {
  const guards = names.map((n) => `#guard ${n} ${is ? "==" : "!="} ${term(node[n], mod.constants.find((c) => c.name === n)!.type, mod)}`)
  const text = moduleText(mod)
  const unions = [...text.join("\n").matchAll(/^inductive (Union_\S+)/gm)].map((m) => `deriving instance BEq for ${m[1]!}`)
  const lines = [HEADER([mod]), ...text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...unions, ...guards].join("\n").split("\n")
  return lean(lines.join("\n") + "\n", { name }).then((outcome) => ({
    outcome,
    // The `def` or the guard each error is in.
    rejected: [...new Set([...outcome.output.matchAll(/^[^\n]*?:(\d+):\d+: error/gm)].map((m) => {
      for (let i = Number(m[1]) - 1; i >= 0; i--) {
        const at = /^(?:def (\S+)|#guard .*)/.exec(lines[i]!)
        if (at !== null) return at[1] ?? at[0]
      }
      return m[0]
    }))],
  }))
}

describe("a constant that casts a union or claims a nil (T-P6-180)", () => {
  afterEach(() => {
    reference.enabled = true
  })

  it("is refused where the cast or the claim is false, and elaborates with Node's value where it is true or is not checked", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const node = await nodeValues()
    const [lied, wrong, kept] = ["lied", "wrong", "true"].map((prefix) => Object.keys(node).filter((n) => n.startsWith(prefix))) as [string[], string[], string[]]
    expect([lied.length, wrong.length, kept.length, Object.keys(node).length]).toEqual([33, 8, 56, 97])
    const declarations = declarationsOf(mod)
    const refused = [...lied, ...wrong]
    for (const n of refused) expect(declarations.get(`v:${REL}#${n}`), n).toMatchObject({ status: "refused", code: "TSL-E502", detail: expect.stringMatching(n.includes("Cast") ? CAST : CLAIM) })
    for (const [id, d] of declarations) if (!refused.includes(id.split("#")[1]!)) expect(d, id).toMatchObject({ status: "emitted" })
    // Node reads the value whatever the claim.
    expect([node["liedCastStr"], node["liedNil"], node["trueLandReturn"], node["wrongHeldTest"]]).toEqual([1, "q", "q", 1])
    const { outcome } = await elaborated(mod, node, kept, true, "ClaimedNilConstant")
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: without the reference run Lean rejects the refused constants, or holds another value than Node's", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const node = await nodeValues()
    reference.enabled = false
    expect([...declarationsOf(mod).values()].filter((d) => d.status !== "emitted")).toEqual([])
    const names = Object.keys(node)
    const { rejected } = await elaborated(mod, node, names.filter((n) => n.startsWith("wrong")), false, "ClaimedNilConstantControl")
    expect(rejected.sort()).toEqual(names.filter((n) => n.startsWith("lied")).sort())
  })

  it("a declaration that calls a function the program lacks is still run: the call is its refusal", async () => {
    const mod = await fixture()
    const without = { ...mod, functions: mod.functions.filter((f) => f.name !== "id") }
    expect(declarationsOf(without).get(`v:${REL}#trueLandArgument`)).toMatchObject({ status: "refused" })
    expect(declarationsOf(without).get(`v:${REL}#trueLandReturn`)).toMatchObject({ status: "emitted" })
  })
})
