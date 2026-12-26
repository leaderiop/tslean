import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { Effect } from "effect"
import { describe, expect, it } from "vitest"
import { fieldValueType } from "@ts-lean/tsir"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { collectExternalSignatures } from "../src/externals.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-208: the result of a function annotated with the alias of a union's member was at another record than the variant, so Lean
 * rejected the module where the result was used as the union, and a cast to the alias was refused. Every row runs the fixture
 * function in Node (this process imports the fixture) and becomes a `#guard` on the emitted Lean, through the real compiler.
 * `packages/front/test/result-annotated-variant.test.ts` reads the declarations. */

const DIR = "packages/translate/test/fixtures/result-annotated-variant"

type Rows = Readonly<Record<string, readonly unknown[]>>

const NUMBERS = [0, 3]
const over = (names: string, args: readonly unknown[]): Rows => Object.fromEntries(names.split(" ").map((name) => [name, args]))
const UA = { k: "a", n: 4 }

const PLACES: Rows = {
  ...over("asUnion readMade ofConstant lambda listed first optional present hold succeedMade promised", NUMBERS),
  ...over("read cast arrayOf succeed", [UA]),
  held: [{ one: UA, many: [UA] }],
}
const leaf = { k: "leaf", v: 5 }
const fork = { k: "fork", left: leaf, rest: { k: "leaf", v: 6 } }
const B = { k: "b", n: 1 }
const MEMBERS: Rows = {
  ...over("grow sumGrown asFirst asSecond asIts asOther asSome asEvery named", NUMBERS),
  ...over("sum leftmost", [leaf, fork, { ...fork, over: fork }]),
  opened: [{ k: "c", o: { k: "a", x: B } }, { k: "a", x: B }, B],
  heldIts: [{ s: { k: "s", n: 1 }, own: { k: "o", n: 2 } }],
  inHolder: [{ p: { m: 8 } }],
}

const item = { k: "item", n: 2 }
const HOLDERS: Rows = {
  ...over("asTree forest asShape group firstKid pin asPlan asAction taken", NUMBERS),
  firstOf: [{ trees: [] }, { trees: [{ k: "leaf", n: 5 }] }, { trees: [{ k: "fork", left: { k: "leaf", n: 6 } }] }],
  page: [{ head: { first: item } }],
  pinned: [{ of: item, at: 1 }, { of: { k: "pin", spot: { of: item, at: 3 } }, at: 1 }],
}

/** An answer that is not Node's for the argument 3, per table: the control. */
const CONTROLS = { places: ["asUnion", { k: "a", n: 7 }], members: ["asIts", { k: "o", n: 7 }], holders: ["asTree", { k: "leaf", n: 7 }] } as const

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, mod: TsirModule): string {
  switch (type.k) {
    case "num":
      return `(TsLean.JsNum.int (${v as number}))`
    case "str":
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "array":
      return `[${(v as readonly unknown[]).map((x) => term(x, type.elem, mod)).join(", ")}]`
    case "option":
      return v === undefined ? "none" : `(some ${term(v, type.some, mod)})`
    case "ref": {
      const decl = mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "union") {
        const tag = (v as Record<string, unknown>)[decl.tagField]
        return `(.${String(tag)} ${term(v, { k: "ref", decl: decl.variants.find((x) => x.tag === tag)!.record }, mod)})`
      }
      if (decl?.k === "record") return `{ ${decl.fields.map((f) => `«${f.name}» := ${term((v as Record<string, unknown>)[f.name], fieldValueType(f), mod)}`).join(", ")} }`
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

/** The Lean test that the term `x` is the value `v`, part by part: a union derives no equality. */
function is(x: string, v: unknown, type: TsirType, mod: TsirModule): string {
  const arms = (pattern: string, test: string): string => `(match ${x} with | ${pattern} => ${test} | _ => false)`
  if (type.k === "option") return v === undefined ? arms("none", "true") : arms("some o", is("o", v, type.some, mod))
  if (type.k === "array") {
    const names = (v as readonly unknown[]).map((_, i) => `e${i}`)
    return arms(`[${names.join(", ")}]`, ["true", ...names.map((e, i) => is(e, (v as readonly unknown[])[i], type.elem, mod))].join(" && "))
  }
  const decl = type.k === "ref" ? mod.types.find((t) => t.id === type.decl) : undefined
  if (decl?.k === "union") {
    const tag = (v as Record<string, unknown>)[decl.tagField]
    return arms(`.${String(tag)} r`, is("r", v, { k: "ref", decl: decl.variants.find((variant) => variant.tag === tag)!.record }, mod))
  }
  if (decl?.k === "record") return `(${["true", ...decl.fields.map((f) => is(`${x}.${f.name}`, (v as Record<string, unknown>)[f.name], fieldValueType(f), mod))].join(" && ")})`
  return `(${x} == ${term(v, type, mod)})`
}

/** A row as a `#guard` that the Lean run gives `answer`, Node's: the value of a computation or of a promise is its result. */
function guard(name: string, arg: unknown, answer: unknown, mod: TsirModule, text: string): string {
  const fn = mod.functions.find((f) => f.name === name)!
  const call = `(${name}${text.includes(`def ${name} {ε : Type}`) ? " (ε := TsLean.TslValue)" : ""} ${term(arg, fn.params[0]!.type, mod)})`
  const gives = (run: string, type: TsirType): string => `(match ${run}.run with | some (.ok v) => ${is("v", answer, type, mod)} | _ => false)`
  if (fn.result.k !== "lib") return `#guard ${gives(call, fn.result)}`
  return `#guard (match ${call}.run with | some (.ok computation) => ${gives("(computation ())", fn.result.args[0]!)} | _ => false)`
}

/** The external the module calls: `Array.of` is the list of its argument. */
function externals(mod: TsirModule): string {
  const listed = collectExternalSignatures([mod]).map(({ id, decl }) => {
    expect(id).toBe("x:es/ArrayConstructor#of")
    return `${decl.replace(/^opaque /, "def ")} := pure [p0]`
  })
  return ["namespace TsLeanCorpus.External", ...listed, "end TsLeanCorpus.External"].join("\n")
}

/** The header without the externals of the corpus: the probe declares the ones the module calls. */
const header = (mod: TsirModule): string => HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")

const settled = async (value: unknown): Promise<unknown> => (Effect.isEffect(value) ? Effect.runSync(value as Effect.Effect<unknown>) : await value)

describe("the alias of a union's member is the variant (T-P6-208)", () => {
  it.each([
    ["alias-first.ts", PLACES],
    ["union-first.ts", PLACES],
    ["members.ts", MEMBERS],
    ["holders-first.ts", HOLDERS],
    ["holders-last.ts", HOLDERS],
  ])("%s: Node's value, in the real Lean compiler", { timeout: 900000 }, async (file, rows) => {
    const path = `${DIR}/${file}`
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    expect(outcomes.filter((o) => o.decl.includes(path) && o.codes.length > 0)).toEqual([])
    const mod = program.modules.find((m) => m.path === path) as TsirModule
    const node = (await import(pathToFileURL(join(REPO, path)).href)) as Record<string, unknown>
    expect(Object.keys(rows).sort()).toEqual(Object.keys(node).filter((name) => typeof node[name] === "function" && name !== "makerOf").sort())
    expect([...translate([mod]).declarations].filter(([, d]) => d.status !== "emitted")).toEqual([])
    const emitted = moduleText(mod).join("\n")
    const guards: string[] = []
    for (const [name, args] of Object.entries(rows)) {
      for (const arg of args) guards.push(guard(name, arg, await settled((node[name] as (x: unknown) => unknown)(arg)), mod, emitted))
    }
    const text = [header(mod), externals(mod), emitted, `open ${namespacePrefix(path, DEFAULT_LEAN_ROOT)}`]
    const outcome = await lean([...text, ...guards].join("\n"), { name: "ResultVariant", runTimeoutMs: 600000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    // Control: another value is not the answer.
    const [name, wrong] = CONTROLS[rows === MEMBERS ? "members" : rows === HOLDERS ? "holders" : "places"]
    const rejected = await lean([...text, guard(name, 3, wrong, mod, emitted)].join("\n"), { name: "ResultVariantControl", runTimeoutMs: 600000 })
    expect(rejected.output).toContain("did not evaluate to `true`")
  })
})
