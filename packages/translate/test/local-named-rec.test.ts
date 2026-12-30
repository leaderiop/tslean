import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, declLeanName, namespacePrefix } from "../src/lean-names.ts"
import { LEAN_IDENT_TOKENS } from "../src/lean-tokens.ts"
import { isPlainLeanIdent } from "../src/names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm } from "./support/scalar-terms.ts"
import { resultGuard } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-276: a word that is no token of Lean can still be syntax at one place where a name is written: `let rec := r.n` begins a
 * recursive definition. The generator takes these words from Lean's parsers into the table of the tokens, and a name spelled like
 * one is quoted. Functions, parameters, locals and callees of every word are `lean-reserved-names.test.ts`'s; here the other binders of the
 * place words, and every word as a type, a field and a variant. */

/** What `gen-lean-tokens.mjs` reports as no token. */
const PLACE_WORDS = ["assert", "ensures", "rec", "requires"]
const DIR = "packages/translate/test/fixtures/local-named-rec"

const guard = (mod: TsirModule, text: string, name: string, arg: number, node: number): string => {
  const spelled = declLeanName(name, DEFAULT_LEAN_ROOT)
  const errors = text.includes(`def ${spelled} {ε`) ? "(ε := Empty) " : ""
  return resultGuard(`${spelled} ${errors}${numberTerm(arg)}`, node, mod.functions.find((f) => f.name === name)!.result, mod)
}
const probe = (mod: TsirModule, text: string, guards: readonly string[]): string =>
  `${HEADER([mod])}\n${text}\nopen ${namespacePrefix(mod.path, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`

/** No type may have the name (TS2427, and a word of the language). */
const NO_TYPE = new Set(["any", "unknown", "never", "number", "string", "boolean", "symbol", "object", "bigint", "undefined", "void", "null", "true", "false", "this", "typeof", "in", "if", "else", "for", "do", "while", "with", "try", "catch", "finally", "throw", "return", "break", "continue", "class", "extends", "export", "import", "function", "new", "case", "switch", "default", "delete", "var", "let", "const", "enum", "super", "static", "instanceof", "interface", "package", "private", "protected", "public", "implements", "yield", "debugger", "await"])

/** `words` as types, as the fields of a record (made, and taken apart) and as the tags of a union. */
const group = (words: readonly string[], i: number): string => `${words.map((w) => `interface ${w} { readonly n: number }\n`).join("")}interface F${i} { ${words.map((w) => `readonly ${w}: ${w}`).join("; ")} }
type U${i} = ${words.map((w) => `{ readonly kind: "${w}"; readonly n: number }`).join(" | ")}
const f${i} = (n: number): F${i} => ({ ${words.map((w, j) => `${w}: { n: n + ${j} }`).join(", ")} })
export const t${i} = (n: number): number => { const { ${words.join(", ")} } = f${i}(n); return ${words.map((w, j) => `${w}.n * ${j + 1}`).join(" + ")} }
const m${i} = (n: number): U${i} => { switch (n) { ${words.slice(1).map((w, j) => `case ${j + 1}: return { kind: "${w}", n }`).join("; ")}; default: return { kind: "${words[0]!}", n } } }
export const u${i} = (n: number): number => { const u = m${i}(n); switch (u.kind) { ${words.map((w, j) => `case "${w}": return u.n + ${j * 10}`).join("; ")} } }
`
const GROUP = 12

describe("a name spelled like a word that Lean reads as syntax at one place (T-P6-276)", () => {
  it("each binder of `rec` and the others agrees with Node in the real Lean compiler", { timeout: 600000 }, async () => {
    const { program: read, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    expect(outcomes.filter((o) => o.status === "refused")).toEqual([])
    const mod = read.modules.find((m) => m.path === `${DIR}/input.ts`)!
    expect([...translate([mod]).declarations].filter(([, d]) => d.status !== "emitted")).toEqual([])
    // The fixture has the words that are no token, at each place.
    const source = readFileSync(join(REPO, DIR, "input.ts"), "utf8")
    for (const word of PLACE_WORDS) expect(isPlainLeanIdent(word), word).toBe(false)
    for (const word of PLACE_WORDS) for (const place of [`readonly ${word}:`, `const ${word} =`, `let ${word} =`, `for (const ${word} of`, `((${word}) =>`, `, ${word}: number|(${word}: number`]) expect(place.split("|").some((text) => source.includes(text)), place).toBe(true)
    const node = (await import(pathToFileURL(join(REPO, DIR, "input.ts")).href)) as Record<string, (n: number) => number>
    const text = moduleText(mod).join("\n")
    const names = ["destructured", "constants", "reassigned", "loops", "lambdas", "allGiven", "caught", "rec", "requires", "functions"]
    const outcome = await lean(probe(mod, text, names.flatMap((name) => [0, 1, 2, 3].map((n) => guard(mod, text, name, n, node[name]!(n))))), { name: "PlaceWords" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("every word as a type, a field and a variant agrees with Node in the real Lean compiler", { timeout: 900000 }, async () => {
    const words = [...LEAN_IDENT_TOKENS].filter((word) => /^[\p{ID_Start}$_][\p{ID_Continue}$]*$/u.test(word) && !NO_TYPE.has(word))
    expect(words.length).toBeGreaterThan(150)
    expect(words.filter(isPlainLeanIdent)).toEqual([])
    const root = mkdtempSync(join(tmpdir(), "place-words-"))
    try {
      mkdirSync(join(root, "gen"))
      const groups = Array.from({ length: Math.ceil(words.length / GROUP) }, (_, i) => words.slice(i * GROUP, (i + 1) * GROUP))
      writeFileSync(join(root, "gen/input.ts"), groups.map(group).join(""))
      writeFileSync(join(root, "gen/tsconfig.json"), readFileSync(join(REPO, DIR, "tsconfig.json"), "utf8"))
      const mod = (await recorded("gen/tsconfig.json", { root })).program.modules.find((m) => m.path === "gen/input.ts")!
      expect([...translate([mod]).declarations].filter(([, d]) => d.status !== "emitted")).toEqual([])
      const node = (await import(pathToFileURL(join(root, "gen/input.ts")).href)) as Record<string, (n: number) => number>
      // Without the codecs of the types: they are half of the time, and write the names of the fields as the rest does.
      const text = moduleText(mod).join("\n").replace(/^namespace (\S+\.Codec)\n[^]*?^end \1$/gm, "")
      expect(text).not.toContain(".Codec\n")
      const guards = groups.flatMap((_, i) => [guard(mod, text, `t${i}`, 5, node[`t${i}`]!(5)), ...Array.from({ length: GROUP }, (_, n) => guard(mod, text, `u${i}`, n, node[`u${i}`]!(n)))])
      const outcome = await lean(probe(mod, text, guards), { name: "WordsAsTypes", runTimeoutMs: 600000 })
      expect(outcome.output).not.toContain("error")
      expect(outcome.status).toBe(0)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})
