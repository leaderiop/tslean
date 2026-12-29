import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterEach, describe, expect, it } from "vitest"
import type { Place, TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { reference } from "../src/model-run.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { scalarTerm as term } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-243: `{ _tag: t as "A", v: 1 }` with a `t` that is `"Q"` was the variant `A` in Lean, and its tag `"A"`, where Node reads `"Q"`.
 * A record is of a type with a tag only if it has the tag, and `expr.ts#givenTags`, `#mergedTag` and `#assignedTag` check it where the
 * record is made. Every function of the fixture runs in Node and in the real Lean, with the tag and with another value: Lean gives Node's
 * value, or the model fails where Node's value is not the tag the record is made with. */

const DIR = "packages/translate/test/fixtures/text-cast-to-a-tag"
const REL = `${DIR}/input.ts`
const REFUSED = `${DIR}/refused.ts`
const NO_UNION = `${DIR}/no-union.ts`
const EFFECTS = `${DIR}/effects.ts`
const GENERIC = `${DIR}/generic.ts`
const OPTIONAL = `${DIR}/optional-tag.ts`
const CYCLE = [`${DIR}/cycle-a.ts`, `${DIR}/cycle-b.ts`]

type Arg = string | boolean
type Exports = Readonly<Record<string, unknown>>

const modules = async (config = "tsconfig.json"): Promise<ReadonlyMap<string, TsirModule>> => {
  const { program, outcomes } = await recorded(`${DIR}/${config}`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted")).toEqual([])
  return new Map(program.modules.map((m) => [m.path, m]))
}
const nodeExports = async (path = REL): Promise<Exports> => (await import(pathToFileURL(join(REPO, path)).href)) as Exports

/** The exported functions, by the kind of their argument, and the constants. The classes are neither. */
const functionsOf = (mod: TsirModule, node: Exports): readonly { readonly fn: string; readonly bool: boolean }[] =>
  mod.functions.filter((f) => typeof node[f.name] === "function").map((f) => ({ fn: f.name, bool: f.params[0]!.type.k === "bool" }))
const constantsOf = (node: Exports): readonly string[] => Object.keys(node).filter((n) => typeof node[n] === "string")

const linesOf = (mod: TsirModule, guards: readonly string[]): readonly string[] =>
  [HEADER([mod]), ...moduleText(mod), `open ${namespacePrefix(mod.path, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n").split("\n")

const valueGuard = (fn: string, arg: Arg, value: unknown): string => `#guard (match (${fn} (ε := Empty) ${term(arg)}).run with | some (.ok v) => v == ${term(value)} | _ => false) -- ${fn}(${JSON.stringify(arg)})`
const failGuard = (fn: string, arg: Arg): string => `#guard (match (${fn} (ε := Empty) ${term(arg)}).run with | some (.error (.model .unsupported)) => true | _ => false) -- ${fn}(${JSON.stringify(arg)})`

/** The values another than the tag for which the record has the tag: the one a later source gives, or no value of the argument at all. */
const HAS_TAG: Readonly<Record<string, readonly Arg[]>> = {
  conditional: ["QQ", ""],
  reassigned: [""],
  mergedWhen: [""],
  laterOptional: ["QQ"],
  laterKinds: ["QQ"],
  heldOptional: ["QQ"],
  optionalKinds: ["QQ"],
  overwritten: ["Q", "QQ", ""],
  written: ["Q", "QQ", ""],
  assignedVariant: [""],
  claimed: ["QQ", ""],
  claimedUnion: ["QQ", ""],
}

describe("a text or a boolean claimed to be the tag of a record (T-P6-243)", () => {
  afterEach(() => {
    reference.enabled = true
  })

  it("is Node's value in Lean where it is the tag, and a model failure where it is not", { timeout: 900000 }, async () => {
    const mod = (await modules()).get(REL)!
    const node = await nodeExports()
    const functions = functionsOf(mod, node)
    expect([functions.length, functions.filter((f) => f.bool).length, functions.filter((f) => f.fn.startsWith("kept")).length]).toEqual([70, 8, 6])
    const guards: string[] = []
    let failing = 0
    for (const { fn, bool } of functions) {
      const run = node[fn] as (arg: Arg) => unknown
      for (const arg of bool ? [true, false] : ["A", "Q", "QQ", ""]) {
        const kept = fn.startsWith("kept")
        const own = arg === "A" || arg === true || kept || HAS_TAG[fn]?.includes(arg) === true
        // A `switch` that no case takes gives `undefined`, which the type of the function does not say.
        if (own && run(arg) !== undefined) guards.push(valueGuard(fn, arg, run(arg)))
        else guards.push(failGuard(fn, arg))
        if (own || kept) continue
        failing++
        // The claim is false in Node: what is read there is not the tag.
        expect(run(arg), `${fn}(${JSON.stringify(arg)})`).not.toBe(run(bool ? true : "A"))
      }
    }
    // 57 functions of a text at 3 other values, less the 19 of `HAS_TAG`, and 7 of a boolean.
    expect(failing).toBe(159)
    const outcome = await lean(linesOf(mod, guards).join("\n") + "\n", { name: "TextCastToATag" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: Lean rejects the literal where Node reads the value", { timeout: 900000 }, async () => {
    const mod = (await modules()).get(REL)!
    const outcome = await lean(linesOf(mod, [valueGuard("inPlace", "Q", "A"), valueGuard("inPlace", "Q", "Q"), failGuard("inPlace", "A")]).join("\n") + "\n", { name: "TextCastToATagControl" })
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(3)
  })

  it("in a module constant is refused where it is not the tag, and Node's value in Lean everywhere else", { timeout: 900000 }, async () => {
    const mod = (await modules()).get(REL)!
    const node = await nodeExports()
    const constants = constantsOf(node)
    const lied = constants.filter((n) => n.startsWith("lied"))
    expect([lied.length, constants.length]).toEqual([18, 38])
    const { declarations } = translate([mod])
    for (const n of lied) {
      const made = /Assigned/.test(n) ? /the assignment at \d+:\d+ \(a tag that is not the one its type says\)/ : /Spread|Merged|Later/.test(n) ? /the spread at \d+:\d+ \(a record without the tag its type says\)/ : /the object literal at \d+:\d+ \(a record without the tag its type says\)/
      expect(declarations.get(`v:${REL}#${n}`), n).toMatchObject({ status: "refused", code: "TSL-E502", detail: expect.stringMatching(made) })
      expect(["Q", "no"], n).toContain(node[n])
    }
    for (const [id, d] of declarations) if (!lied.includes(id.split("#")[1]!)) expect(d, id).toMatchObject({ status: "emitted" })
    const outcome = await lean(linesOf(mod, constants.filter((n) => !lied.includes(n)).map((n) => `#guard ${n} == ${term(node[n])}`)).join("\n") + "\n", { name: "TextCastToATagConstants" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: without the reference run Lean rejects exactly the refused constants", { timeout: 900000 }, async () => {
    const mod = (await modules()).get(REL)!
    reference.enabled = false
    expect([...translate([mod]).declarations.values()].filter((d) => d.status !== "emitted")).toEqual([])
    const lines = linesOf(mod, [])
    const outcome = await lean(lines.join("\n") + "\n", { name: "TextCastToATagUnjudged" })
    const rejected = new Set([...outcome.output.matchAll(/^[^\n]*?:(\d+):\d+: error/gm)].map((m) => lines.slice(0, Number(m[1])).findLast((l) => l.startsWith("def "))?.split(" ")[1]))
    expect([...rejected].sort()).toEqual(constantsOf(await nodeExports()).filter((n) => n.startsWith("lied")).sort())
  })

  it("is not compared where the tag is written: a literal, a constant, a `const`, the field of a class", async () => {
    const mod = (await modules()).get(REL)!
    const text = moduleText(mod).join("\n")
    const bodyOf = (name: string): string => text.slice(text.indexOf(`\ndef ${name} `)).split(/\n(?=def |-- TSL|\/--|end )/)[1]!
    expect(bodyOf("written")).not.toContain("failModel")
    expect(bodyOf("trueWritten")).not.toContain("failModel")
    expect(bodyOf("«Fixed.constructor»")).not.toContain("failModel")
    expect(bodyOf("overwritten")).not.toContain("!=")
    expect(bodyOf("«Data.constructor»")).toContain("failModel")
    expect(bodyOf("conditional").match(/!=/g)).toHaveLength(1)
  })

  it("a union of literals as the tag of a union has no emission", async () => {
    const mod = (await modules()).get(REFUSED)!
    const { declarations } = translate([mod])
    for (const fn of ["castUnion", "paramUnion"]) expect(declarations.get(`v:${REFUSED}#${fn}`), fn).toMatchObject({ status: "refused", code: "TSL-E512" })
  })

  it("is compared where no union has the record: its type says the tag", { timeout: 900000 }, async () => {
    const all = await modules()
    const mod = all.get(NO_UNION)!
    const node = await nodeExports(NO_UNION)
    const fns = functionsOf(mod, node).map(({ fn }) => fn)
    expect(fns).toEqual(["bivariant", "bool", "claimed", "inPlace", "spread"])
    const outcome = await lean(linesOf(mod, fns.flatMap((fn) => [valueGuard(fn, "A", (node[fn] as (t: string) => unknown)("A")), failGuard(fn, "Q")])).join("\n") + "\n", { name: "TextCastToATagNoUnion" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    // A module with a union of such a variant, in the same program, changes nothing of it.
    const own = (given: readonly TsirModule[]): string => {
      const { files, modules: at } = translate(given)
      return files[at.get(NO_UNION)!.file]!
    }
    expect(own([mod]).match(/failModel/g)).toHaveLength(5)
    expect(own([mod, all.get(REL)!])).toBe(own([mod]))
  })

  it("is compared in an instance of a generic function: Node's value, or a model failure", { timeout: 900000 }, async () => {
    const mod = (await modules("tsconfig.generic.json")).get(GENERIC)!
    const node = await nodeExports(GENERIC)
    const fns = functionsOf(mod, node).map(({ fn }) => fn)
    expect(fns).toEqual(["copied", "generic", "given", "passed"])
    for (const fn of fns) for (const arg of ["A", "Q"]) expect((node[fn] as (t: string) => unknown)(arg), fn).toBe(arg)
    const outcome = await lean(linesOf(mod, fns.flatMap((fn) => [valueGuard(fn, "A", "A"), failGuard(fn, "Q")])).join("\n") + "\n", { name: "TextCastToATagGeneric" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("is compared inside an Effect: Node's value, or a model failure of the computation", { timeout: 900000 }, async () => {
    const mod = (await modules()).get(EFFECTS)!
    const node = await nodeExports(EFFECTS)
    const { Effect } = (await import("effect")) as unknown as { Effect: { runSync: (e: unknown) => unknown } }
    expect([...translate([mod]).declarations].filter(([, d]) => d.status !== "emitted")).toEqual([])
    const guards = ["yielded", "mapped"].flatMap((fn) => ["A", "Q"].map((arg) => {
      const value = Effect.runSync((node[fn] as (t: string) => unknown)(arg))
      expect(value).toBe(arg)
      const holds = arg === "A" ? `| some (.ok v) => v == ${term(value)}` : "| some (.error (.model .unsupported)) => true"
      return `#guard (match (${fn} (ε := Empty) ${term(arg)}).run with | some (.ok eff) => (match (eff ()).run with ${holds} | _ => false) | _ => false) -- ${fn}(${arg})`
    }))
    const outcome = await lean(linesOf(mod, guards).join("\n") + "\n", { name: "TextCastToATagEffects" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("is absent in the spread of a record that has none, which is no variant (T-P6-337): Node's value", { timeout: 900000 }, async () => {
    const mod = (await modules()).get(OPTIONAL)!
    const node = await nodeExports(OPTIONAL)
    const run = node["copied"] as (t: string) => string
    expect([run("A"), run("Q")]).toEqual(["A", "none"])
    const outcome = await lean(linesOf(mod, ["A", "Q"].map((arg) => valueGuard("copied", arg, run(arg)))).join("\n") + "\n", { name: "TextCastToATagOptional" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("a constant whose initialiser leads back to it writes no tag: it is refused, and so is the function that reads it", async () => {
    const all = await modules()
    const [a, b] = CYCLE.map((path) => all.get(path)!) as [TsirModule, TsirModule]
    const back = JSON.parse(JSON.stringify(a.constants.find((c) => c.name === "first")!.value).replaceAll("cycle-b.ts", "cycle-a.ts").replaceAll("second", "first")) as TsirModule["constants"][number]["value"]
    const { declarations } = translate([a, { ...b, constants: b.constants.map((c) => ({ ...c, value: back })) }])
    for (const id of [`v:${CYCLE[0]}#first`, `v:${CYCLE[0]}#made`, `v:${CYCLE[1]}#second`]) expect(declarations.get(id), id).toMatchObject({ status: "refused" })
  })

  it("is checked by an assignment to any place: a field of a field, a local of an option, and no array element", async () => {
    const mod = (await modules()).get(REL)!
    const box = mod.types.find((t) => t.k === "record" && t.name === "MBox")!
    /** `retagged`, whose `w._tag = t as "A"` is made to assign through `base` of a local of `type`: the front refuses these places today (TSL-E314). */
    const assigning = (type: (own: TsirType) => TsirType, base: (local: Place) => Place): string => {
      const own = mod.functions.find((f) => f.name === "retagged")!
      const text = own.params[0]!
      const held = type((own.body[0] as Extract<TsirStmt, { readonly k: "let" }>).type)
      const given = { ...text, id: "l:given", name: "given", type: held }
      const body = own.body.slice(0, 2).map((s) => (s.k === "let" ? { ...s, type: held, init: { k: "var", ref: given.id, type: held, span: own.span } } : s.k === "assign" && s.target.k === "field" ? { ...s, target: { ...s.target, base: base(s.target.base) } } : s))
      return moduleText({ ...mod, constants: [], functions: [{ ...own, params: [text, given], result: { k: "void" }, body }] } as unknown as TsirModule).join("\n").split("-- generated from").at(-1)!
    }
    const check = 'if t != (TsLean.JsString.ofUtf16 "A") then TsLean.failModel TsLean.ModelError.unsupported'
    expect(assigning((own) => own, (local) => local)).toContain(check)
    expect(assigning(() => ({ k: "ref", decl: box.id }), (local) => ({ k: "field", base: local, name: "w" }))).toContain(check)
    expect(assigning((own) => ({ k: "option", some: own, none: "undef" }), (local) => local)).toContain(check)
    expect(assigning((own) => ({ k: "array", elem: own, readonly: false }), (base) => ({ k: "index", base, index: { k: "lit", value: 0, type: { k: "num" }, span: mod.functions[0]!.span } }) as Place)).toContain("an assignment to an array element")
  })
})
