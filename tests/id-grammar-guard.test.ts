import { readFileSync, readdirSync } from "node:fs"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"

/* T-TRK-47 (C05.3; D-05, D-10 §2): `packages/tsir/src/ids.ts` is the only parser of `v:`, `t:` and `l:` ids. A source
 * that reads the module or the name of an id by hand differs from `idModule`/`idName` on a numbered local (`l:x#2`) and
 * on a malformed id, and nothing else in `pnpm check` notices a new copy. This is a text scan of `packages/<pkg>/src` and
 * `scripts`, line by line, comments included: a line that needs one of these forms for something that is not an id is
 * named in ALLOWED with its reason. */

const REPO = resolve(import.meta.dirname, "..")

/** The id grammar itself: its parser and its validator. */
const OWNERS: ReadonlySet<string> = new Set(["packages/tsir/src/ids.ts", "packages/tsir/src/schema.ts"])

const PATTERNS = {
  "a search for the `#`": /[iI]ndexOf\(\s*["'`]#/,
  "a split at the `#`": /split\(\s*["'`]#/,
  "a regular expression up to the `#`": /\[\^#/,
  "a regular expression that strips the kind": /\.replace\(\s*\/\^(?:[vtl]|\[[vtl]+\]|\(\??:?[vtl](?:\|[vtl])+\)):/,
  "a cut of the kind by its length": /slice\(\s*["'`][vtl]:["'`]\.length/,
  "a kind test and a cut of the kind": /startsWith\(\s*["'`][vtl]:["'`]\s*\).*\.slice\(2\b/,
  "a cut of the kind of an id": /\b(?:id|ref|decl|target|callee|key)\)?\.slice\(2\b/,
} as const satisfies Record<string, RegExp>
type Pattern = keyof typeof PATTERNS

/** The lines that match a pattern and parse no TSIR id. Each entry must still match a line (no stale exemption). */
const ALLOWED: readonly { readonly file: string; readonly text: string; readonly why: string }[] = [
  { file: "scripts/check-harness.mjs", text: "target.split('#')[0]", why: "a Markdown link target" },
  { file: "scripts/mutation-policy.mjs", text: 'task.text.indexOf("## Handoff log")', why: "a Markdown heading" },
  { file: "packages/cli/src/commands/verify.ts", text: "id: `s:${d.decl.slice(2)}.${d.paramName}`", why: "a register id: the kind is replaced, nothing is parsed" },
  { file: "packages/cli/src/claims.ts", text: "idModule(id) ?? id.slice(2)", why: "the text of an untrusted id that `idModule` has no module for" },
  { file: "packages/front/src/specs.ts", text: "a.id.slice(2)", why: "an assumption id (`a:`)" },
  { file: "packages/translate/src/lean-names.ts", text: 'text.startsWith("l:") ? text.slice(2) : idName(text)', why: "`localName` keeps the number of a shadowing local (`x#2`) on purpose" },
]

interface Hit {
  readonly file: string
  readonly line: number
  readonly pattern: Pattern
  readonly text: string
}

function hitsOf(file: string, source: string): readonly Hit[] {
  if (OWNERS.has(file)) return []
  return source.split("\n").flatMap((text, i) =>
    (Object.keys(PATTERNS) as Pattern[]).filter((p) => PATTERNS[p].test(text)).map((pattern) => ({ file, line: i + 1, pattern, text: text.trim() })))
}

const allowed = (hit: Hit): boolean => ALLOWED.some((a) => a.file === hit.file && hit.text.includes(a.text))

function sources(): readonly string[] {
  const roots = ["scripts", ...readdirSync(join(REPO, "packages"), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => `packages/${e.name}/src`)]
  return roots.flatMap((root) => {
    try {
      return readdirSync(join(REPO, root), { recursive: true, encoding: "utf8" }).filter((f) => /\.[cm]?[jt]sx?$/.test(f)).map((f) => `${root}/${f}`)
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return [] // a directory of packages/ without a src/
      throw e
    }
  }).sort()
}

describe("ids.ts is the only parser of a TSIR id (T-TRK-47)", () => {
  const files = sources()
  const hits = files.flatMap((file) => hitsOf(file, readFileSync(join(REPO, file), "utf8")))

  it("scans every package's src and the scripts, nested directories included", () => {
    for (const file of [...OWNERS, "packages/front/src/lower/expr/call.ts", "packages/cli/src/commands/verify.ts", "packages/drt/src/run.ts", "packages/smt/src/index.ts", "packages/translate/src/funs.ts", "scripts/lib/census-generality.mjs", "scripts/check-harness.mjs"]) {
      expect(files).toContain(file)
    }
  })

  it("no source outside ids.ts and schema.ts parses an id by hand", () => {
    expect(hits.filter((h) => !allowed(h)).map((h) => `${h.file}:${h.line}: ${h.pattern}: ${h.text}`)).toEqual([])
  })

  it("every exemption still names a line", () => {
    for (const a of ALLOWED) expect(hits.filter((h) => h.file === a.file && h.text.includes(a.text)).length, `${a.file}: ${a.text}`).toBeGreaterThan(0)
  })

  // Planted lines: the hand parses this task removed, and the spellings next to them.
  const planted: readonly (readonly [Pattern, string])[] = [
    ["a search for the `#`", 'const name = target.slice(target.indexOf("#") + 1)'],
    ["a search for the `#`", "const name = target.slice(target.lastIndexOf('#') + 1)"],
    ["a split at the `#`", 'const module = declared.split("#")[0]!'],
    ["a regular expression up to the `#`", "const module = /^v:([^#]+)#/.exec(text)?.[1]"],
    ["a regular expression that strips the kind", 'const name = path[0]!.replace(/^l:/, "")'],
    ["a regular expression that strips the kind", 'const rest = text.replace(/^[vt]:/, "")'],
    ["a regular expression that strips the kind", 'const rest = text.replace(/^(?:v|t):/, "")'],
    ["a cut of the kind by its length", 'const rest = receiver.slice("t:".length)'],
    ["a kind test and a cut of the kind", 'const name = text.startsWith("l:") ? text.slice(2) : text'],
    ["a cut of the kind of an id", "const name = `reading \\`${ref.slice(2)}\\``"],
    ["a cut of the kind of an id", "const name = String(e.ref).slice(2)"],
  ]
  it.each(planted)("%s is red: %s", (pattern, line) => {
    const found = hitsOf("packages/front/src/planted.ts", `const before = 1\n${line}\n`)
    expect(found.map((h) => [h.pattern, h.line])).toEqual([[pattern, 2]])
    expect(found.some(allowed)).toBe(false)
  })

  it("plants a line for every pattern", () => {
    expect([...new Set(planted.map(([p]) => p))].sort()).toEqual(Object.keys(PATTERNS).sort())
  })

  it("an exemption holds in its own file only, and the owners are not scanned", () => {
    const line = "const pathOnly = target.split('#')[0]"
    expect(hitsOf("scripts/check-harness.mjs", line).every(allowed)).toBe(true)
    expect(hitsOf("scripts/other.mjs", line).some(allowed)).toBe(false)
    expect(hitsOf("packages/tsir/src/ids.ts", line)).toEqual([])
  })

  it("leaves the readers, the kind tests and the builders of an id alone", () => {
    for (const line of ['if (ref.startsWith("l:")) return idName(ref)', "const module = idModule(id)", "const id = `v:${rel}#${name}`", "const args = process.argv.slice(2)"]) {
      expect(hitsOf("packages/front/src/planted.ts", line)).toEqual([])
    }
  })
})
