import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirFunction, TsirModule } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { inWords, numberTerm as num } from "./support/scalar-terms.ts"
import { leanTerm } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-42: a user type predicate that narrows a discriminated union to an intersection of one of its members with an
 * extra record (`u is Extract<U, { _tag: "Ok" }> & Extra`). The checker types the narrowed value at a merged record, which
 * is no variant of the union, and the Lean union value holds only the member's fields. A read of a field of the member
 * itself (and of its tag) is emitted through the union's `tsAs_<tag>` (a narrowing converts nothing, D-02; a wrong
 * predicate is a model failure, as for every narrowing); a read of a field the member does not hold, and any use of the
 * narrowed value whole, is refused TSL-E500 naming the union and the narrowed record. It was emitted as a projection on
 * the union value (`Invalid field 'extra' … Union_OutAlt`), which lost the whole module in Lean. Each emitted row runs the
 * fixture function in Node (this process imports the fixture) and becomes a `#guard` through the real compiler. */

const REL = "packages/front/test/fixtures/predicate-intersection-narrowing/input.ts"
const TSCONFIG = "packages/front/test/fixtures/predicate-intersection-narrowing/tsconfig.json"

const EMITTED = ["isRich", "richData", "richTag", "altControl", "isLabelledCircle", "circleR", "shapeControl", "isGood", "goodData", "resControl", "holderData", "takesRich", "hasV", "nested"]

const REFUSED = ["circleLabel", "goodMeta", "holderExtra", "holderWhole", "maybeHolderData", "maybeRich", "optV", "rich", "richBack", "richChain", "richWhole"]

const ALTS = [{ _tag: "Ok", data: 7 }, { _tag: "Ok", data: -2 }, { _tag: "Bad", code: 3 }]
const SHAPES = [{ kind: "circle", r: 4 }, { kind: "square", side: 5 }]
const RESES = [{ success: true, data: 9 }, { success: false, error: "abc" }]

const ROWS: readonly { readonly fn: string; readonly arg: unknown }[] = [
  ...ALTS.flatMap((arg) => ["isRich", "richData", "richTag", "altControl"].map((fn) => ({ fn, arg }))),
  ...SHAPES.flatMap((arg) => ["isLabelledCircle", "circleR", "shapeControl"].map((fn) => ({ fn, arg }))),
  ...RESES.flatMap((arg) => ["isGood", "goodData", "resControl"].map((fn) => ({ fn, arg }))),
  ...ALTS.map((inner) => ({ fn: "holderData", arg: { inner } })),
  { fn: "takesRich", arg: { _tag: "Ok", data: 6, extra: 10 } },
  ...[{ _tag: "Some", v: 3 }, { _tag: "Some" }, { _tag: "None" }].map((arg) => ({ fn: "hasV", arg })),
  // The holder's own binding (`tsAs_A`) reaches the field-path receiver: A/Ok, A/Bad, B.
  ...[{ _tag: "A", inner: { _tag: "Ok", data: 4 } }, { _tag: "A", inner: { _tag: "Bad", code: 1 } }, { _tag: "B" }].map((arg) => ({ fn: "nested", arg })),
]

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)
/** The function of the module that a row runs. */
function functionNamed(mod: TsirModule, name: string): TsirFunction {
  const fn = mod.functions.find((f) => f.name === name)
  if (fn === undefined) throw new Error(`no function ${name}`)
  return fn
}

function guardFor(mod: TsirModule, row: { readonly fn: string; readonly arg: unknown }, node: unknown): string {
  const fn = functionNamed(mod, row.fn)
  const call = `(${row.fn} (ε := Empty) ${leanTerm(row.arg, fn.params[0]!.type, mod)})`
  return `-- ${row.fn}(${inWords(row.arg)}) — Node: ${inWords(node)}\n#guard (match ${call}.run with | some (.ok v) => v == ${leanTerm(node, fn.result, mod)} | _ => false)`
}

async function extracted(): Promise<TsirModule> {
  const { program } = await recorded(TSCONFIG)
  return program.modules.find((m) => m.path === REL) as TsirModule
}

type Fn = (...args: unknown[]) => unknown

describe("a union narrowed by a type predicate to an intersection with an extra record (T-P6-42)", () => {
  it("member-field reads are emitted through the union's `tsAs_<tag>`, never projected on the union value", async () => {
    const emitted = moduleText(await extracted()).join("\n")
    for (const fn of EMITTED) expect(emitted, fn).toMatch(new RegExp(`^def ${fn} `, "m"))
    expect(emitted.match(/^-- TSL-E\d+: function \w+/gm)).toEqual(REFUSED.map((fn) => `-- TSL-E500: function ${fn}`))
    expect(emitted).toMatch(/def richData [^\n]*\n(?:[^\n]*\n)*? *let u_Ok_\d+ ← \(TsLeanCorpus\.[\w.]*\.Union_OutAlt\.tsAs_Ok u\)\.getDM/)
    expect(emitted).toMatch(/def circleR [^\n]*\n(?:[^\n]*\n)*? *let s_circle_\d+ ← \(TsLeanCorpus\.[\w.]*\.Union_Shape\.tsAs_circle s\)\.getDM/)
    expect(emitted).toMatch(/def goodData [^\n]*\n(?:[^\n]*\n)*? *let r_true_\d+ ← \(TsLeanCorpus\.[\w.]*\.Union_Res\.tsAs_true r\)\.getDM/)
    // The holder's own narrowing binding is emitted before the field-path receiver that reads through it.
    expect(emitted).toMatch(/def nested [^\n]*\n(?:[^\n]*\n)*? *let (x_A_\d+) ← \(TsLeanCorpus\.[\w.]*\.Union_Outer\.tsAs_A x\)\.getDM[^\n]*\n(?:[^\n]*\n)*? *let inner_Ok_\d+ ← \(TsLeanCorpus\.[\w.]*\.Union_OutAlt\.tsAs_Ok \1\.inner\)\.getDM/)
    expect(emitted).toMatch(/def holderData [^\n]*\n(?:[^\n]*\n)*? *let inner_Ok_\d+ ← \(TsLeanCorpus\.[\w.]*\.Union_OutAlt\.tsAs_Ok h\.inner\)\.getDM/)
    // The tag of the narrowed value is the tag of the union value, which the predicate may have claimed wrongly (T-P6-145).
    expect(emitted).toMatch(/def richTag [^\n]*\n(?:[^\n]*\n)*?[^\n]*then \(TsLeanCorpus\.[\w.]*\.Union_OutAlt\.tsTag u\)/)
    // No field is projected on a union value.
    expect(emitted).not.toMatch(/\b(?:u|s|r|o|h\.inner)\.(?:data|code|error|extra|r|side|label|meta|_tag|kind|success|«meta»|v)\b/)
  })

  it("a read of a field the member does not hold, and the narrowed value used whole, are refused TSL-E500 naming the union and the narrowed record", async () => {
    const mod = await extracted()
    const translation = translate([mod])
    const refused = [...translation.declarations.values()].flatMap((d) => (d.status === "refused" ? [d] : []))
    expect(refused.map((d) => [d.id, d.code]).sort()).toEqual(REFUSED.map((fn) => [`v:${REL}#${fn}`, "TSL-E500"]))
    const detailOf = (fn: string): string => refused.find((d) => d.id === `v:${REL}#${fn}`)?.detail ?? ""
    const merged = (fields: string): string => {
      const decl = mod.types.find((t) => t.k === "record" && t.name.startsWith(`Merged${fields}`))
      expect(decl, fields).toBeDefined()
      return (decl as { readonly name: string }).name
    }
    const field = (name: string, union: string, record: string, tag: string): string =>
      `\`.${name}\` of a value of the union \`${union}\` narrowed to \`${record}\` (an intersection of its \`${tag}\` member with a record the union does not hold, as a type predicate narrows it) has no emission: the Lean value is the union's, which holds only the \`${tag}\` member's fields, and the member holds no field \`${name}\` of the narrowed record's optionality and type`
    expect(detailOf("rich")).toBe(field("extra", "OutAlt", merged("_tagDataExtra"), "Ok"))
    expect(detailOf("holderExtra")).toBe(field("extra", "OutAlt", merged("_tagDataExtra"), "Ok"))
    expect(detailOf("circleLabel")).toBe(field("label", "Shape", merged("KindLabelR"), "circle"))
    expect(detailOf("goodMeta")).toBe(field("meta", "Res", merged("DataMetaSuccess"), "true"))
    // Held by the member, but optional there and required in the narrowed record: not the same read.
    expect(detailOf("optV")).toBe(field("v", "Opt", merged("_tagV"), "Some"))
    const whole = `a value of the union \`OutAlt\` narrowed to \`${merged("_tagDataExtra")}\` (an intersection of its \`Ok\` member with a record the union does not hold, as a type predicate narrows it) has no emission as a value: only the \`Ok\` member's own fields are read from it`
    expect(detailOf("richBack")).toBe(whole)
    expect(detailOf("richWhole")).toBe(whole)
    // The narrowed path read whole, and an optional-chain read (no member-field read: the value is read whole).
    expect(detailOf("holderWhole")).toBe(whole)
    expect(detailOf("richChain")).toBe(whole)
    // Declared optional (a local, a field): the value narrowed through the option is read whole.
    expect(detailOf("maybeRich")).toBe(whole)
    expect(detailOf("maybeHolderData")).toBe(whole)
  })

  it("the module elaborates and every emitted row agrees with Node", { timeout: 600000 }, async () => {
    const mod = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const guards = ROWS.map((row) => guardFor(mod, row, (exports[row.fn] as Fn)(row.arg)))
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`, { name: "PredicateIntersectionNarrowingProbe" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard asserting a wrong result is rejected by the same probe", { timeout: 600000 }, async () => {
    const mod = await extracted()
    // `richData({ _tag: "Ok", data: 7 })` is 7 in Node; claiming 0 (the other branch) must fail.
    const wrong = `#guard (match (richData (ε := Empty) ${leanTerm({ _tag: "Ok", data: 7 }, functionNamed(mod, "richData").params[0]!.type, mod)}).run with | some (.ok v) => v == ${num(0)} | _ => false)`
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${wrong}\n`, { name: "PredicateIntersectionNarrowingControl" })
    expectRejected(result, FALSE_GUARD)
  })
})
