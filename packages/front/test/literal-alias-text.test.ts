import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { translate } from "../../translate/src/index.ts"
import { HEADER, REPO, lean, moduleText } from "../../translate/test/support/lean-probe.ts"

/** T-P2-78: `mapType` looked a type alias up by the text of the reference site
 * (`propertyNameOf(at)`), whatever node the site was. A string literal's text is
 * its value and an identifier expression's text is its name, so `"x"` was typed
 * `num` where the module declares `type x = number`, the tag `"A"` was typed as
 * the record `A` (and `mk` was refused TSL-E512 by the translator), and a
 * parameter `T` used in `T + 1` was the record `T` (refused TSL-E212). The
 * lookup now applies only at a type reference or at the name of a type alias or
 * interface declaration; every expression, and every variable's name (a local
 * `const T`), is typed by the checker. The translation of the fixture is
 * compared with Node in the real Lean compiler. Only the translator's entry is
 * imported (check step 84): the namespace is the module's `lean` name in the
 * `Translation`, and the fixture's strings are ASCII, so a JSON string literal
 * is the Lean `String` literal `jsStringTerm` would write. */

const DIR = "packages/front/test/fixtures/literal-alias-text"
const INPUT = `${DIR}/input.ts`
const FUNCTIONS = ["g", "tpl", "ret", "mk", "kindOf", "useT", "pickT", "viaLocal", "localT"] as const

async function fixture() {
  const { program, outcomes } = await extractProgram(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  const module = program.modules.find((m) => m.path === INPUT) as TsirModule
  const status = new Map(outcomes.filter((o) => o.decl.startsWith(`v:${INPUT}#`)).map((o) => [o.decl.slice(`v:${INPUT}#`.length), [o.status, o.codes] as const]))
  /** Every literal and local read of a function body: `line:column value-or-local type`. */
  const sites = (name: string): string[] => {
    const found: string[] = []
    const fn = module.functions.find((f) => f.name === name)
    JSON.stringify(fn?.body ?? null, (_key, v: { readonly k?: string; readonly span?: { readonly line: number; readonly column: number }; readonly value?: unknown; readonly ref?: string; readonly type?: TsirType }) => {
      if (v !== null && typeof v === "object" && (v.k === "lit" || v.k === "var") && v.span !== undefined) {
        found.push(`${v.span.line}:${v.span.column} ${JSON.stringify(v.k === "lit" ? v.value : v.ref)} ${JSON.stringify(v.type)}`)
      }
      return v
    })
    return found.sort()
  }
  return { program, module, status, sites }
}

describe("a literal or expression named like a type alias is typed by itself (T-P2-78)", () => {
  it("every function of the fixture is extracted, with no diagnostic", async () => {
    const { program, status } = await fixture()
    for (const fn of FUNCTIONS) expect(status.get(fn), fn).toEqual(["extracted", []])
    expect(program.diagnostics.filter((d) => d.span.file === INPUT)).toEqual([])
  })

  it("a string literal whose value is an alias name is its literal type", async () => {
    const { sites } = await fixture()
    expect(sites("g")).toEqual([`4:42 "l:s" {"k":"str"}`, `4:48 "x" {"k":"lit","value":"x"}`])
    expect(sites("tpl")).toEqual([`5:44 "l:s" {"k":"str"}`, `5:50 "x" {"k":"lit","value":"x"}`])
    expect(sites("ret")).toEqual([`6:44 "l:n" {"k":"num"}`, `6:48 0 {"k":"lit","value":0}`, `6:52 "x" {"k":"lit","value":"x"}`, `6:58 "y" {"k":"lit","value":"y"}`])
    // The tag `"A"` beside the record alias `A`: its literal, as `"a"` is.
    expect(sites("mk")).toEqual([`10:38 "l:n" {"k":"num"}`, `10:42 0 {"k":"lit","value":0}`, `10:54 "a" {"k":"lit","value":"a"}`, `10:70 "A" {"k":"lit","value":"A"}`])
  })

  it("an identifier expression named like an alias is the value's type", async () => {
    const { sites } = await fixture()
    expect(sites("useT")).toEqual([`16:44 "l:T" {"k":"num"}`, `16:48 1 {"k":"lit","value":1}`])
    expect(sites("pickT").filter((s) => s.includes(`"l:T"`) || s.includes(`"T"`))).toEqual([`17:57 "l:T" {"k":"num"}`, `17:69 "T" {"k":"lit","value":"T"}`])
    // A declarator's initializer is not its name: `const v = T` reads the number.
    expect(sites("viaLocal")).toEqual([`19:13 "l:T" {"k":"num"}`, `20:10 "l:v" {"k":"num"}`, `20:14 1 {"k":"lit","value":1}`])
    // A local's name names a value: `const T = n * 2` is the number.
    expect(sites("localT")).toEqual([`23:13 "l:n" {"k":"num"}`, `23:17 2 {"k":"lit","value":2}`, `24:10 "l:T" {"k":"num"}`, `24:14 1 {"k":"lit","value":1}`])
  })

  it("the alias references themselves still resolve to the alias", async () => {
    const { module } = await fixture()
    const mk = module.functions.find((f) => f.name === "mk")
    expect(mk?.result).toEqual({ k: "ref", decl: `t:${INPUT}#S` })
    expect(module.functions.find((f) => f.name === "kindOf")?.result).toEqual({ k: "str" })
  })

  it("the translation agrees with Node in the real Lean compiler", { timeout: 600000 }, async () => {
    const { module } = await fixture()
    const node = (await import(pathToFileURL(join(REPO, INPUT)).href)) as Record<string, (...args: never[]) => unknown>
    const ns = translate([module]).modules.get(INPUT)!.lean
    const jsStringTerm = (s: string): string => {
      if (!/^[\x20-\x7e]*$/.test(s)) throw new Error(`jsStringTerm: ${JSON.stringify(s)} is not printable ASCII`)
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(s)})`
    }
    const lineCommentText = (s: string): string => s.replace(/\n/g, "\\n")
    const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
    const term = (v: unknown): string => (typeof v === "string" ? jsStringTerm(v) : typeof v === "boolean" ? (v ? "true" : "false") : num(v as number))
    const guards: string[] = []
    const guard = (label: string, call: string, value: unknown): void => {
      guards.push(`-- ${lineCommentText(label)} — Node: ${lineCommentText(JSON.stringify(value))}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${term(value)}) | _ => false)`)
    }
    const call = node as unknown as Record<string, (...args: unknown[]) => unknown>
    for (const s of ["x", "y", "X", ""]) {
      guard(`g(${JSON.stringify(s)})`, `(${ns}.g (ε := Empty) ${jsStringTerm(s)})`, call.g!(s))
      guard(`tpl(${JSON.stringify(s)})`, `(${ns}.tpl (ε := Empty) ${jsStringTerm(s)})`, call.tpl!(s))
    }
    for (const n of [-1, 0, 1, 2]) {
      guard(`ret(${n})`, `(${ns}.ret (ε := Empty) ${num(n)})`, call.ret!(n))
      guard(`kindOf(${n})`, `(${ns}.kindOf (ε := Empty) ${num(n)})`, call.kindOf!(n))
      guard(`useT(${n})`, `(${ns}.useT (ε := Empty) ${num(n)})`, call.useT!(n))
      guard(`viaLocal(${n})`, `(${ns}.viaLocal (ε := Empty) ${num(n)})`, call.viaLocal!(n))
      guard(`localT(${n})`, `(${ns}.localT (ε := Empty) ${num(n)})`, call.localT!(n))
      guard(`pickT(${n}, "s")`, `(${ns}.pickT (ε := Empty) ${num(n)} ${jsStringTerm("s")})`, call.pickT!(n, "s"))
    }
    // `mk` itself: its kind is read back through `kindOf` above, and its result
    // is the variant whose tag Node reports.
    for (const n of [0, 1]) {
      const kind = (call.mk!(n) as { readonly kind: string }).kind
      guards.push(`-- mk(${n}).kind — Node: ${JSON.stringify(kind)}\n#guard (match (${ns}.mk (ε := Empty) ${num(n)}).run with | some (.ok (.${MK_VARIANT[kind]!} _)) => true | _ => false)`)
    }
    expect(guards.length).toBe(4 * 2 + 4 * 6 + 2)
    const emitted = moduleText(module).join("\n")
    expect(emitted).not.toMatch(/TSL-E5\d\d/)
    const result = await lean(`${HEADER([module])}\n${emitted}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })
})

/** The constructor of `S`'s variant per tag (the variant names T-P2-51 synthesizes). */
const MK_VARIANT: Readonly<Record<string, string>> = { a: "a", A: "A" }
