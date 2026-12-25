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

/** T-P6-172: a module constant whose initialiser reads a value a written type predicate narrowed falsely is refused where it
 * is (`TSL-E502`), and no other one is. The two sides are held by the real compiler: the constants the reference run lets
 * through elaborate with Node's values, and with the run switched off Lean rejects exactly the ones it refuses. */

const DIR = "packages/translate/test/fixtures/narrowed-constant"
const REL = `${DIR}/input.ts`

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
    case "bool":
      return String(v)
    case "str":
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "array":
      return `[${(v as readonly unknown[]).map((x) => term(x, type.elem, mod)).join(", ")}]`
    case "option":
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

/** The constants whose `def` the real compiler reports an error in. */
async function rejected(mod: TsirModule, name: string): Promise<string[]> {
  const text = [HEADER([mod]), ...moduleText(mod)].join("\n") + "\n"
  const lines = text.split("\n")
  const outcome = await lean(text, { name })
  const found = [...outcome.output.matchAll(/^[^\n]*?:(\d+):\d+: error/gm)].map((m) => {
    for (let i = Number(m[1]) - 1; i >= 0; i--) {
      const def = /^def (\S+)/.exec(lines[i]!)
      if (def !== null) return def[1]!
    }
    return m[0]
  })
  return [...new Set(found)]
}

describe("a constant that reads a narrowed value (T-P6-172)", () => {
  afterEach(() => {
    reference.enabled = true
  })

  it("is refused where the predicate is false, and elaborates with Node's value where it is true or narrows nothing", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const node = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, unknown>
    const names = Object.keys(node)
    const lied = names.filter((n) => n.startsWith("lied"))
    const kept = names.filter((n) => n.startsWith("true"))
    expect(lied.length + kept.length).toBe(names.length)
    expect([lied.length, kept.length]).toEqual([48, 95])
    const declarations = declarationsOf(mod)
    for (const n of lied) expect(declarations.get(`v:${REL}#${n}`), n).toMatchObject({ status: "refused", code: "TSL-E502", detail: expect.stringMatching(/(reading `.*`|the index read) at \d+:\d+ \((a value narrowed to a type it does not have|an absent value narrowed to its value type)\)/) })
    for (const [id, d] of declarations) if (!lied.includes(id.split("#")[1]!)) expect(d, id).toMatchObject({ status: "emitted" })
    // Node reads the value whatever the claim.
    expect([node["liedOneOf"], node["liedKind"], node["liedTagChained"], node["trueTag"], node["trueTagSwitched"]]).toEqual([undefined, 1, "b", "b", 3])
    const guards = kept.map((n) => `#guard ${n} == ${term(node[n], mod.constants.find((c) => c.name === n)!.type, mod)}`)
    const text = moduleText(mod)
    const unions = [...text.join("\n").matchAll(/^inductive (Union_\S+)/gm)].map((m) => `deriving instance BEq for ${m[1]!}`)
    const outcome = await lean([HEADER([mod]), ...text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...unions, ...guards].join("\n") + "\n", { name: "NarrowedConstant" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: without the reference run Lean rejects exactly the refused constants", { timeout: 900000 }, async () => {
    const mod = await fixture()
    reference.enabled = false
    expect([...declarationsOf(mod).values()].filter((d) => d.status !== "emitted")).toEqual([])
    expect((await rejected(mod, "NarrowedConstantControl")).sort()).toEqual(mod.constants.map((c) => c.name).filter((n) => n.startsWith("lied")).sort())
  })
})
