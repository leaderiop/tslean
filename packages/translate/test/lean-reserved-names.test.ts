import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { runCommand } from "../../../tests/support/run-command.mjs"
import { errorTypeOf } from "../src/funs.ts"
import { indexProgram } from "../src/program.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { LEAN_IDENT_TOKENS } from "../src/lean-tokens.ts"
import { isPlainLeanIdent, mangleIdent } from "../src/names.ts"
import { declLeanName } from "../src/lean-names.ts"
import { jsStringTerm } from "../src/print.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm as num } from "./support/scalar-terms.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanCorpus")

const recorded = recordings(import.meta.url)

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-P2-46: every TypeScript name is emitted as a Lean identifier that parses
 * and names the same binding — guillemet-quoted exactly when Lean's tokenizer
 * (the pinned toolchain, the corpus header, `open TsLean`) would not read it
 * as one plain identifier. Before, `names.ts` escaped a hand-written keyword
 * list and took every non-ASCII character for a letter, so a local, parameter
 * or function spelled `mut`, `Type`, `local`, `sorry`, `λ`, `nоne` (Cyrillic
 * о) or `ｎｏｎｅ` emitted Lean that did not parse. Real Lean against FRESH
 * Node runs, over EVERY identifier-like token of the toolchain. */

/** JavaScript reserved words (strict mode, module code): no binding spells them. */
const JS_RESERVED = new Set([
  "break", "case", "catch", "class", "const", "continue", "debugger", "default", "delete", "do", "else", "enum", "export",
  "extends", "false", "finally", "for", "function", "if", "import", "in", "instanceof", "new", "null", "return", "super",
  "switch", "this", "throw", "true", "try", "typeof", "var", "void", "while", "with", "yield", "let", "static",
  "implements", "interface", "package", "private", "protected", "public", "await", "arguments", "eval",
])

/** Names Lean spells differently from TypeScript's view of a letter: Greek
 * Lean excludes (`λ Π Σ`), Greek and mathematical letters it accepts, Cyrillic
 * and fullwidth look-alikes, Latin-1 and CJK letters, `$`, underscores. */
const UNICODE_SAMPLE = [
  "λ", "Σ", "Π", "α", "ε", "Ω", "ℕ", "\u{1D4B3}", "nоne", "ｎｏｎｅ", "café", "日本", "ª", "ǅ", "Ⅷ",
  "$", "$x", "a$b", "_", "__", "_x", "x_", "ÿ", "ʰ", "ⅽ",
]

/** A token as the name of a module function, a parameter, a local, and the
 * callee of a call — each a separate declaration, so one bad spelling
 * fails its own rows. */
function rows(names: readonly string[]): { readonly source: string; readonly calls: readonly { readonly fn: string; readonly lean: string; readonly arg: number }[] } {
  const lines: string[] = []
  const calls: { fn: string; lean: string; arg: number }[] = []
  names.forEach((name, i) => {
    lines.push(
      `export function ${name}(x: number): number { return x * 2 + ${i} }`,
      `export function p${i}(${name}: number): number { return ${name} + 1 }`,
      `export function l${i}(n: number): number { const ${name} = n * 3; return ${name} - 1 }`,
      `export function c${i}(n: number): number { return ${name}(n) + 1 }`,
    )
    calls.push({ fn: name, lean: declLeanName(name, DEFAULT_LEAN_ROOT), arg: 5 }, { fn: `p${i}`, lean: `p${i}`, arg: 5 }, { fn: `l${i}`, lean: `l${i}`, arg: 5 }, { fn: `c${i}`, lean: `c${i}`, arg: 5 })
  })
  return { source: `${lines.join("\n")}\n`, calls }
}

async function extractDir(root: string, rel: string): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${rel}/tsconfig.json`, { root })
  expect(outcomes.filter((o) => o.status !== "extracted" && o.status !== "typeOnly").map((o) => `${o.decl} ${o.status} ${o.codes.join(",")}`)).toEqual([])
  return program.modules.find((m) => m.path === `${rel}/input.ts`) as TsirModule
}

const TSCONFIG = JSON.stringify({ compilerOptions: { strict: true, noEmit: true, module: "nodenext", moduleResolution: "nodenext", target: "es2022", skipLibCheck: true, types: [] }, files: ["input.ts"] })

function genericNames(mod: TsirModule): ReadonlySet<string> {
  const index = indexProgram([mod])
  return new Set(mod.functions.filter((f) => errorTypeOf(f, index.throws(f.id as string)) === "generic").map((f) => f.name))
}

describe("every name Lean does not read as one plain identifier is quoted (T-P2-46)", () => {
  it("the committed token table equals the pinned toolchain's", { timeout: 600000 }, () => {
    const run = runCommand(process.execPath, ["scripts/gen-lean-tokens.mjs", "--check"], { cwd: REPO })
    expect(`${run.stdout}${run.stderr}`).toMatch(/committed table matches the toolchain/)
    expect(run.code).toBe(0)
  })

  it("every identifier-like token and a Unicode sample, as function, parameter, local and callee, agrees with Node in the real Lean compiler", { timeout: 900000 }, async () => {
    const names = [...new Set([...[...LEAN_IDENT_TOKENS].filter((t) => !JS_RESERVED.has(t) && /^[\p{ID_Start}$_][\p{ID_Continue}$‌‍]*$/u.test(t)), ...UNICODE_SAMPLE])]
    // The reviewer's 31 failing spellings are all covered.
    for (const t of ["mut", "unless", "Type", "Prop", "Sort", "nomatch", "nofun", "λ", "Σ", "Π", "termination_by", "decreasing_by", "partial_fixpoint", "local", "opaque", "noncomputable", "using", "sorry", "omit", "include", "scoped", "initialize", "builtin_initialize", "meta", "nat_lit", "show_term", "dbg_trace", "haveI", "letI", "nоne", "ｎｏｎｅ"]) expect(names, t).toContain(t)
    expect(names.length).toBeGreaterThan(200)
    const root = mkdtempSync(join(tmpdir(), "reserved-names-"))
    const rel = "gen"
    try {
      mkdirSync(join(root, rel))
      const { source, calls } = rows(names)
      writeFileSync(join(root, rel, "input.ts"), source)
      writeFileSync(join(root, rel, "tsconfig.json"), TSCONFIG)
      const mod = await extractDir(root, rel)
      const generic = genericNames(mod)
      // Node runs the generated module in a fresh process, imported statically:
      // a module exporting a function named `then` is a thenable, so `await
      // import()` of it never settles.
      writeFileSync(join(root, rel, "run.mjs"), `import * as m from "./input.ts"\nconsole.log(JSON.stringify(${JSON.stringify(calls.map((c) => [c.fn, c.arg]))}.map(([f, x]) => m[f](x))))`)
      const ran = runCommand(process.execPath, ["--experimental-strip-types", "--no-warnings", join(root, rel, "run.mjs")])
      expect(ran.stderr).toBe("")
      const results = JSON.parse(ran.stdout) as readonly number[]
      const guards = calls.map(({ fn, lean: leanFn, arg }, i) => {
        const node = results[i]!
        return `-- ${fn}(${arg}) — Node: ${node}\n#guard (match (${leanFn}${generic.has(fn) ? " (ε := Empty)" : ""} ${num(arg)}).run with | some (.ok v) => decide (v = ${num(node)}) | _ => false)`
      })
      expect(guards.length).toBe(names.length * 4)
      const emitted = moduleText(mod).join("\n")
      expect(emitted).not.toMatch(/-- TSL-E5/)
      const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(mod.path)}\n${guards.join("\n")}\n`)
      expect(result.output).not.toContain("error")
      expect(result.status).toBe(0)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it("fields, a record literal, a bigint concatenation and shadowed tokens agree with Node", { timeout: 600000 }, async () => {
    const DIR = "packages/translate/test/fixtures/lean-reserved-names"
    const mod = await extractDir(REPO, DIR)
    const generic = genericNames(mod)
    const g = (fn: string): string => `${declLeanName(fn, DEFAULT_LEAN_ROOT)}${generic.has(fn) ? " (ε := Empty)" : ""}`
    const exports = (await import(pathToFileURL(join(REPO, DIR, "input.ts")).href)) as Record<string, (x: never) => unknown>
    const guards = [
      ...[0, 7, -3].map((n) => `#guard (match (do let k ← ${g("makeKnobs")} ${num(n)}; ${g("sumKnobs")} k).run with | some (.ok v) => decide (v = ${num(exports.sumKnobs!(exports.makeKnobs!(n as never) as never) as number)}) | _ => false)`),
      ...[0n, 42n, -7n].map((b) => `#guard (match (${g("bigConcat")} (${b} : Int)).run with | some (.ok v) => decide (v = ${jsStringTerm(exports.bigConcat!(b as never) as string)}) | _ => false)`),
      ...[1, 4].map((n) => `#guard (match (${g("unless")} ${num(n)}).run with | some (.ok v) => decide (v = ${num(exports.unless!(n as never) as number)}) | _ => false)`),
    ]
    const emitted = moduleText(mod).join("\n")
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(DIR + "/input.ts")}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("quotes exactly the names Lean does not read as one plain identifier, injectively", () => {
    for (const t of LEAN_IDENT_TOKENS) expect(mangleIdent(t)).toBe(`«${t}»`)
    expect(["x", "fooBar", "α", "ℕ", "x'", "_x", "\u{1D4B3}"].map(isPlainLeanIdent)).toEqual([true, true, true, true, true, true, true])
    expect(["_", "λ", "Σ", "Π", "nоne", "ｎｏｎｅ", "café", "$x", "x#2", "a b", ""].map(isPlainLeanIdent)).toEqual(Array(11).fill(false))
    expect(mangleIdent("a»b")).toBe("«a⟪00BB⟫b»")
    expect(mangleIdent("a⟪00BB⟫b")).toBe("«a⟪27EA⟫00BB⟫b»")
    expect(mangleIdent("\uD800")).toBe("«⟪D800⟫»")
    expect(mangleIdent("\uDC00")).not.toBe(mangleIdent("\uD800"))
  })
})
