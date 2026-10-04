import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

/** T-P0-38 repo-level guard (grep-style, in the manner of the front-hygiene
 * gate): no hand-rolled structural walk over TSIR remains in the package source trees.
 *
 * The idiom `Object.values(node)` filtered by `"k" in item` skips every untagged
 * `ExprField` record `{ name, value }` (object literal fields, spreadUpdate
 * fields, spreadMerge props); a per-analysis list of statement kinds skips
 * `if`/loop conditions, iterables and discriminants. Both hid real calls from
 * the thrown-type analysis (T-P0-33) and from R-Exact / R-UniqueParam /
 * R-LiveIteration / the effect summary (T-P0-38). Every walk goes through
 * `packages/tsir/src/walk.ts` (`walkStmts` / `walkExpr` / `stmtParts` /
 * `exprParts`), whose `switch`es and field-role tables are compile-time total.
 * This test is deliberately NOT part of `scripts/` and weakens no gate. */

const repoRoot = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))

/** Directory listing, or `undefined` for a file (the workspace typechecks
 * against tiny `node:fs` stubs: no `withFileTypes`). */
function listing(target: string): string[] | undefined {
  try {
    return readdirSync(target)
  } catch {
    return undefined
  }
}

function sourceFiles(directory: string): string[] {
  const out: string[] = []
  for (const name of (listing(directory) ?? []).sort()) {
    const target = path.join(directory, name)
    if (listing(target) !== undefined) out.push(...sourceFiles(target))
    else if (/\.[cm]?tsx?$/.test(name)) out.push(target)
  }
  return out
}

/** Blank out comments (keeping offsets and newlines) so prose that NAMES the
 * banned idiom does not trip the guard; string literals are kept. */
export function withoutComments(source: string): string {
  let out = ""
  let i = 0
  let quote: string | null = null
  while (i < source.length) {
    const c = source[i]!
    const next = source[i + 1]
    if (quote !== null) {
      out += c
      if (c === "\\") { out += next ?? ""; i += 2; continue }
      if (c === quote) quote = null
      i += 1
    } else if (c === '"' || c === "'" || c === "`") {
      quote = c
      out += c
      i += 1
    } else if (c === "/" && next === "/") {
      while (i < source.length && source[i] !== "\n") { out += " "; i += 1 }
    } else if (c === "/" && next === "*") {
      while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) { out += source[i] === "\n" ? "\n" : " "; i += 1 }
      out += "  "
      i += 2
    } else {
      out += c
      i += 1
    }
  }
  return out
}

const RULES: ReadonlyArray<readonly [string, RegExp]> = [
  ["`\"k\" in <node>` structural discriminator (skips untagged { name, value } records)", /["'`]k["'`]\s+in\s/g],
  ["hand-rolled `nestedBlocks` statement-kind list", /\bnestedBlocks\b/g],
  ["hand-rolled `allStatements` statement-kind walk", /\ballStatements\b/g],
  ["`Object.values` / `Object.entries` over a TSIR node", /\bObject\.(?:values|entries)\(\s*(?:expr|node|arg|statement|stmt|item|e|s)\s*\)/g],
]

export function violationsIn(file: string, source: string): string[] {
  const stripped = withoutComments(source)
  const found: string[] = []
  for (const [label, pattern] of RULES) {
    for (const match of stripped.matchAll(pattern)) {
      const line = stripped.slice(0, match.index ?? 0).split("\n").length
      found.push(`${file}:${line}: ${label}: ${match[0]}`)
    }
  }
  return found
}

/** Names imported (with any `as` alias) from `specifier`, `type` modifiers dropped. */
function importedFrom(source: string, specifier: string): string[] {
  const names: string[] = []
  for (const match of withoutComments(source).matchAll(/import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+["']([^"']+)["']/g)) {
    if (match[2] !== specifier) continue
    for (const part of match[1]!.split(",")) {
      const name = part.trim().replace(/^type\s+/, "")
      if (name !== "") names.push(name)
    }
  }
  return names
}

describe("no hand-rolled TSIR walk remains (T-P0-38)", () => {
  const roots = (listing(path.join(repoRoot, "packages")) ?? []).map((name) => path.join(repoRoot, "packages", name, "src")).filter((directory) => listing(directory) !== undefined)
  const files = roots.flatMap((root) => sourceFiles(root))

  it("scans the source trees", () => {
    expect(files.length).toBeGreaterThan(20)
    expect(files.some((file) => file.endsWith(path.join("tsir", "src", "walk.ts")))).toBe(true)
  })

  it("`packages/*/src` contains none of the banned structural-walk idioms", () => {
    const violations = files.flatMap((file) => violationsIn(file.slice(repoRoot.length + 1), readFileSync(file, "utf8")))
    expect(violations).toEqual([])
  })

  it("the analyses that walk lowered bodies go through the @ts-lean/tsir walker", () => {
    for (const relative of [
      "packages/front/src/effects.ts",
      "packages/front/src/throws.ts",
      "packages/front/src/lower/module.ts",
      "packages/front/src/ownership/exact.ts",
      "packages/front/src/ownership/local.ts",
      "packages/front/src/ownership/params.ts",
    ]) {
      expect(importedFrom(readFileSync(path.join(repoRoot, relative), "utf8"), "@ts-lean/tsir"), relative).toEqual(expect.arrayContaining([expect.stringMatching(/^(?:walkStmts|walkExpr|stmtParts|exprParts)(?: as \w+)?$/)]))
    }
  })

  it("the detector itself flags the old idiom (guard is live)", () => {
    const old = `for (const value of Object.values(expr)) {\n  if (Array.isArray(value)) {\n    for (const item of value) if (item !== null && typeof item === "object" && "k" in item) walk(item)\n  }\n}\n`
    expect(violationsIn("x.ts", old).length).toBeGreaterThanOrEqual(2)
    expect(violationsIn("x.ts", `// "k" in item is banned\n/* nestedBlocks */\nconst a = 1`)).toEqual([])
    expect(violationsIn("x.ts", "function nestedBlocks() {}").length).toBe(1)
  })
})
