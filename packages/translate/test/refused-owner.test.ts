import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirTypeDecl } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { translate } from "../src/translation.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { jsStringTerm, lineCommentText } from "../src/print.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-P2-54: emissions that did not elaborate where a refusal belonged. Every declaration the pipeline reports extracted
 * elaborates in the real Lean compiler and agrees with FRESH Node; what it cannot emit is refused with a located,
 * registered code.
 *
 * 1. A method of a class types pass 4 refuses (TSL-E107: every class that is not an Effect data or service class) was
 *    emitted against `self : Record_<Class>`, a record no module declares. The translator refuses it (TSL-E507, located
 *    at the method), and the rest of the module elaborates; a function that reads a value of the class's instance type
 *    (`useNamed`, structural) is emitted and agrees with Node.
 * 2. A `switch` (or a ternary) on a data-class union's `_tag` narrows the value to the CLASS record (`Plain`: `_tag` and
 *    the data fields), not the union's variant record, and `e.n` was projected from the union (`Invalid field 'n'`).
 *    The value is narrowed through the variant and rebuilt as the class record, so field reads, the tag read, a call
 *    that takes the class and a conversion back to the union elaborate and agree with Node.
 * 3. A union's common field read without narrowing (`u.x`, `u["x"]`) and (4) an object literal whose tag is a
 *    union-typed value (`{ kind: t, x: n }` with `t: "a" | "b"`) are refused by the translator (TSL-E500, TSL-E512),
 *    located at the declaration, never emitted as a projection or an argument Lean rejects. */

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)
const DIR = "packages/front/test/fixtures/refused-owner"
const CLASSES = `${DIR}/classes.ts`
const TAGGED = `${DIR}/tagged.ts`
const PLAIN = `${DIR}/plain.ts`

const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
const term = (v: unknown): string => (typeof v === "string" ? jsStringTerm(v) : num(v as number))

async function fixture() {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  const moduleOf = (path: string): TsirModule => program.modules.find((m) => m.path === path) as TsirModule
  const status = new Map(outcomes.filter((o) => o.decl.includes(DIR)).map((o) => [o.decl.split(":").slice(1).join(":").slice(DIR.length + 1), { status: o.status, codes: o.codes }]))
  const located = (program.diagnostics as readonly { readonly code: string; readonly span: { readonly file: string; readonly line: number; readonly column: number } }[])
    .filter((d) => d.span.file.startsWith(DIR))
    .map((d) => [d.span.file.slice(DIR.length + 1), d.code, d.span.line, d.span.column] as const)
  return { program, moduleOf, status, located }
}

/** The tagged.ts functions of one numeric parameter of a data-class union, with the union's Lean constructors. */
const TAGGED_FNS = ["boomN", "boomT", "boomPass", "boomPlain", "boomTagged"] as const
const LR_FNS = ["lrN", "lrT"] as const

/** `boomN`'s emitted `def`, from `mod` with the record declarations `edit` changes. */
const boomNText = (mod: TsirModule, edit: (decl: TsirTypeDecl) => TsirTypeDecl): string => {
  const text = moduleText({ ...mod, types: mod.types.map(edit) }).join("\n")
  return text.slice(text.indexOf("def boomN "), text.indexOf("\ndef ", text.indexOf("def boomN ") + 1))
}

describe("emissions that did not elaborate are emitted or refused, located (T-P2-54)", () => {
  it("refuses a method of a refused class, located at the method, and emits no `def` against an undeclared record", async () => {
    const { moduleOf, status, located } = await fixture()
    // The front end lowers the method (the TSIR class contract of T-P0-70/T-P0-71: a record plus methods with `self`);
    // the class itself is refused by types pass 4, so no module declares `self`'s record.
    expect(status.get("classes.ts#Named.m")).toEqual({ status: "extracted", codes: [] })
    expect(located.filter(([file]) => file === "classes.ts")).toEqual([["classes.ts", "TSL-E107", 3, 1]])
    const translation = translate([moduleOf(CLASSES)])
    const m = translation.declarations.get(`v:${CLASSES}#Named.m`)
    expect(m?.status === "refused" ? { code: m.code, line: m.span?.line, column: m.span?.column, detail: m.detail } : m?.status).toEqual({
      code: "TSL-E507",
      line: 5,
      column: 3,
      detail: "uses the type Named, which is not a declaration of the translated program",
    })
    const text = moduleText(moduleOf(CLASSES)).join("\n")
    expect(text).not.toContain("Record_Named")
    expect(text).not.toMatch(/^def «?Named\.m/m)
    expect(text).toContain("-- TSL-E507: function Named.m: uses the type Named")
  })

  it("refuses, located at the declaration, a union's common field read without narrowing and a literal tagged by a union value", async () => {
    const { moduleOf, status } = await fixture()
    for (const fn of ["common", "commonElem", "build"]) expect(status.get(`plain.ts#${fn}`), fn).toEqual({ status: "extracted", codes: [] })
    const translation = translate([moduleOf(PLAIN)])
    const outcome = (fn: string) => {
      const d = translation.declarations.get(`v:${PLAIN}#${fn}`)
      return d?.status === "refused" ? { code: d.code, line: d.span?.line, column: d.span?.column } : d?.status
    }
    expect(outcome("common")).toEqual({ code: "TSL-E500", line: 5, column: 23 })
    expect(outcome("commonElem")).toEqual({ code: "TSL-E500", line: 6, column: 27 })
    expect(outcome("build")).toEqual({ code: "TSL-E512", line: 8, column: 22 })
    const text = moduleText(moduleOf(PLAIN)).join("\n")
    expect(text).not.toMatch(/^def (common|commonElem|build) /m)
    expect(text).toContain("-- TSL-E500: function common:")
    expect(text).toContain("-- TSL-E512: function build:")
  })

  it("reads a tag-narrowed data-class value through its variant: every row agrees with Node in the real Lean compiler", { timeout: 600000 }, async () => {
    const { moduleOf, status } = await fixture()
    for (const fn of [...TAGGED_FNS, ...LR_FNS, "holderN", "optN"]) expect(status.get(`tagged.ts#${fn}`), fn).toEqual({ status: "extracted", codes: [] })
    expect(status.get("classes.ts#useNamed")).toEqual({ status: "extracted", codes: [] })
    const modules = [moduleOf(CLASSES), moduleOf(TAGGED)]
    const translation = translate(modules)
    expect([...translation.declarations.values()].filter((d) => d.status !== "emitted").map((d) => d.id)).toEqual([`v:${CLASSES}#Named.m`])
    const tagged = (await import(pathToFileURL(join(REPO, TAGGED)).href)) as Record<string, unknown> & {
      readonly Plain: new (a: { readonly n: number }) => unknown
      readonly Other: new (a: { readonly n: number }) => unknown
      readonly Left: new (a: { readonly n: number }) => unknown
      readonly Right: new (a: { readonly m: number }) => unknown
    }
    const classes = (await import(pathToFileURL(join(REPO, CLASSES)).href)) as { readonly useNamed: (x: unknown) => number }
    const guards: string[] = []
    const guard = (label: string, call: string, node: unknown): void => {
      guards.push(`-- ${lineCommentText(label)} — Node: ${lineCommentText(JSON.stringify(node))}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${term(node)}) | _ => false)`)
    }
    const ns = namespacePrefix(TAGGED)
    for (const n of [0, 2, -3]) {
      for (const [cls, ctor] of [[tagged.Plain, "Boom"], [tagged.Other, "Bam"]] as const) {
        const label = `new ${ctor === "Boom" ? "Plain" : "Other"}({ n: ${n} })`
        for (const fn of TAGGED_FNS) {
          guard(`${fn}(${label})`, `(${ns}.${fn} (ε := Empty) (.${ctor} ⟨${num(n)}⟩))`, (tagged[fn] as (e: unknown) => unknown)(new cls({ n })))
        }
        // The narrowed value is a union field (`h.e`), or an optional union unwrapped first.
        guard(`holderN({ e: ${label} })`, `(${ns}.holderN (ε := Empty) ⟨.${ctor} ⟨${num(n)}⟩⟩)`, (tagged.holderN as (h: unknown) => unknown)({ e: new cls({ n }) }))
        guard(`optN(${label})`, `(${ns}.optN (ε := Empty) (some (.${ctor} ⟨${num(n)}⟩)))`, (tagged.optN as (e: unknown) => unknown)(new cls({ n })))
      }
      for (const fn of LR_FNS) {
        guard(`${fn}(new Left({ n: ${n} }))`, `(${ns}.${fn} (ε := Empty) (.L ⟨${num(n)}⟩))`, (tagged[fn] as (e: unknown) => unknown)(new tagged.Left({ n })))
        guard(`${fn}(new Right({ m: ${n} }))`, `(${ns}.${fn} (ε := Empty) (.R ⟨${num(n)}⟩))`, (tagged[fn] as (e: unknown) => unknown)(new tagged.Right({ m: n })))
      }
      // `useNamed` reads a field of a value of the class's instance type (structural; the class itself is refused).
      guard(`useNamed({ a: ${n}, m: () => 2 })`, `(${namespacePrefix(CLASSES)}.useNamed (ε := Empty) ⟨${num(n)}, fun () => pure ${num(2)}⟩)`, classes.useNamed({ a: n, m: () => 2 }))
    }
    guard("optN(undefined)", `(${ns}.optN (ε := Empty) none)`, (tagged.optN as (e: unknown) => unknown)(undefined))
    expect(guards.length).toBe(3 * (2 * (TAGGED_FNS.length + 2) + 2 * LR_FNS.length + 1) + 1)
    const emitted = modules.flatMap((m) => moduleText(m)).join("\n")
    expect(emitted.match(/-- TSL-E5\d\d: function [^:]*/g)).toEqual(["-- TSL-E507: function Named.m"])
    const result = await lean(`${HEADER(modules)}\n${emitted}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("rebuilds the narrowed value only as a record that is the variant's fields plus the tag", async () => {
    const { moduleOf } = await fixture()
    const mod = moduleOf(TAGGED)
    const plain = `t:${TAGGED}#Plain`
    const boom = `t:${TAGGED}#BoomsBoom`
    const rebuilt = /tsAs_Boom e\)\.getDM[^\n]*\n\s*return \(\{ _tag := \(TsLean\.JsString\.ofUtf16 "Boom"\), n := e_Boom_\d+\.n \} : [^)]*Record_Plain\)\.n/
    expect(boomNText(mod, (d) => d)).toMatch(rebuilt)
    const fieldsOf = (id: string, f: (fields: Extract<TsirTypeDecl, { k: "record" }>["fields"]) => Extract<TsirTypeDecl, { k: "record" }>["fields"]) => (d: TsirTypeDecl): TsirTypeDecl =>
      d.id === id && d.k === "record" ? { ...d, fields: f(d.fields) } : d
    // Not the variant's fields plus the tag: never rebuilt as the record. A record that holds one of the union's tags is
    // a member narrowed to a record with fields of its own or fewer (T-P6-42): a field the member holds at the same
    // optionality and Lean type is read on the union's own variant, any other is refused TSL-E500, never projected on
    // the union value. A record that holds no tag of the union is no narrowing of it: the read stays a projection.
    const read = /tsAs_Boom e\)\.getDM[^\n]*\n\s*return e_Boom_\d+\.n\n/
    const variants: readonly [string, (d: TsirTypeDecl) => TsirTypeDecl, "read" | "refused" | "projection"][] = [
      ["the class has a field the variant lacks", fieldsOf(plain, (fs) => [...fs, { name: "k", type: { k: "num" }, optional: false }]), "read"],
      ["the variant has a field the class lacks", fieldsOf(boom, (fs) => [...fs, { name: "k", type: { k: "num" }, optional: false }]), "read"],
      ["a field of another type", fieldsOf(plain, (fs) => fs.map((f) => (f.name === "n" ? { ...f, type: { k: "str" } } : f))), "refused"],
      ["a field of another optionality", fieldsOf(plain, (fs) => fs.map((f) => (f.name === "n" ? { ...f, optional: true } : f))), "refused"],
      ["a field of another name", fieldsOf(plain, (fs) => fs.map((f) => (f.name === "n" ? { ...f, name: "q" } : f))), "refused"],
      ["a tag that is no variant's", fieldsOf(plain, (fs) => fs.map((f) => (f.name === "_tag" ? { ...f, type: { k: "lit", value: "Nope" } } : f))), "projection"],
    ]
    for (const [why, edit, outcome] of variants) {
      const edited = { ...mod, types: mod.types.map(edit) }
      const decl = translate([edited]).declarations.get(`v:${TAGGED}#boomN`)
      if (outcome === "refused") {
        expect(decl?.status, why).toBe("refused")
        expect(decl?.status === "refused" ? [decl.code, decl.detail] : undefined, why).toEqual(["TSL-E500", expect.stringContaining("narrowed to `Plain` (an intersection of its `Boom` member") as unknown])
        continue
      }
      const text = boomNText(mod, edit)
      expect(text, why).not.toMatch(/Record_Plain\)\.n/)
      if (outcome === "read") expect(text, why).toMatch(read)
      else {
        expect(text, why).not.toContain("tsAs_Boom")
        expect(text, why).toMatch(/ e\.n\b/)
      }
    }
  })
})
