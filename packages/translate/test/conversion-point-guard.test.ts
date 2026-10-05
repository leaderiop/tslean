import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

/** T-FLOW-07 source guard (D-02 Decision 8c; replaces the black-box `widening-flows.test.ts`, C01.5).
 *
 * Every conversion of a value to the type of the flow site it lands in is emitted by `convert.ts#conversion` and
 * applied by `convert.ts#applyConversion`; `expr.ts#emitExpr` asks and applies ONCE per expression. A second
 * record rebuild, or a second caller of the conversion API, would be a flow nobody enumerates (`programFlows`) or
 * checks (`analyzeExactness`). This guard keeps that second point from appearing:
 *  - R1: the record-rebuild form (a `let`-bound term then an ascribed anonymous structure, in one template literal)
 *    occurs only in `convert.ts`;
 *  - R2: the conversion API (`conversion(`, `applyConversion(`, and the deleted `coerceValue` / `coerceTo` /
 *    `rebuildRecord`) is referenced only from `convert.ts`, plus exactly one `conversion(` and one
 *    `applyConversion(` call in `expr.ts`, both inside `emitExpr`;
 *  - R3: the flow-site lookup `siteOf(` (the translator's only read of a site's target type) is called only from
 *    `expr.ts#emitExpr` and `stmt.ts#emitKeptIndex` (the declared-index keep-option identity case).
 * Counts and enclosing functions are pinned, so renaming a helper cannot make the guard vacuous. */

/** Blank out comments (keeping offsets and newlines) so prose that NAMES a
 * banned identifier does not trip the guard; string literals are kept. Copied from `walk-guard.test.ts` (importing
 * that file would register its suite a second time; a third user moves both into `tsir/test/support/source-scan.ts`). */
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

const repoRoot = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const srcRoot = path.join(repoRoot, "packages", "translate", "src")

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

const CONVERT = "convert.ts"

/** Files that legitimately build record literals ascribed to a type without being a conversion: none today. A file
 * is added here only with a reason, and the allow list is reviewed with this test. */
const R1_ALLOWED: readonly string[] = [CONVERT]

/** The expected callers of each conversion API name outside `convert.ts`: `file#function` entries, one per call. */
const R2_EXTERNAL: Readonly<Record<string, readonly string[]>> = {
  "conversion(": ["expr.ts#emitExpr"],
  "applyConversion(": ["expr.ts#emitExpr"],
}
const R2_BANNED_OUTSIDE = ["coerceValue", "coerceTo", "rebuildRecord"] as const
const R3_EXTERNAL: readonly string[] = ["expr.ts#emitExpr", "stmt.ts#emitKeptIndex"]

/** The name of the top-level `function` declaration that encloses `offset` in comment-stripped source. */
export function enclosingFunction(stripped: string, offset: number): string {
  let name = "<module>"
  for (const match of stripped.matchAll(/^(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/gm)) {
    if ((match.index ?? 0) > offset) break
    name = match[1]!
  }
  return name
}

/** Every template literal of the stripped source (nested ones included), with its offset. A template's `text` is its
 * own text: each `${...}` substitution is replaced by `${}`, so a nested template or a `}` inside an interpolation
 * never reads as part of the outer literal. */
function templateLiterals(stripped: string): Array<{ readonly at: number; readonly text: string }> {
  const out: Array<{ readonly at: number; readonly text: string }> = []
  const skipString = (from: number): number => {
    const quote = stripped[from]!
    let k = from + 1
    while (k < stripped.length && stripped[k] !== quote) k += stripped[k] === "\\" ? 2 : 1
    return k + 1
  }
  // Scans code from `from` up to the unmatched `}` that closes a substitution (or the end); returns the index after it.
  const scanCode = (from: number): number => {
    let depth = 0
    let k = from
    while (k < stripped.length) {
      const c = stripped[k]!
      if (c === '"' || c === "'") k = skipString(k)
      else if (c === "`") k = scanTemplate(k).end
      else if (c === "{") { depth += 1; k += 1 }
      else if (c === "}") { if (depth === 0) return k + 1; depth -= 1; k += 1 }
      else k += 1
    }
    return k
  }
  const scanTemplate = (from: number): { readonly end: number } => {
    let text = "`"
    let k = from + 1
    while (k < stripped.length) {
      const c = stripped[k]!
      if (c === "\\") { text += c + (stripped[k + 1] ?? ""); k += 2 }
      else if (c === "`") { out.push({ at: from, text: text + "`" }); return { end: k + 1 } }
      else if (c === "$" && stripped[k + 1] === "{") { text += "${}"; k = scanCode(k + 2) }
      else { text += c; k += 1 }
    }
    return { end: k }
  }
  scanCode(0)
  return out
}

/** Offsets of the call/reference `name` as an identifier of its own (not a suffix of a longer name, not a method). */
function occurrences(stripped: string, name: string): number[] {
  const bare = name.replace(/\($/, "")
  const pattern = new RegExp(`(?<![\\w$.])${bare.replace(/\$/g, "\\$")}${name.endsWith("(") ? "\\s*\\(" : "\\b"}`, "g")
  return [...stripped.matchAll(pattern)].map((m) => m.index ?? 0)
}

const lineOf = (stripped: string, offset: number): number => stripped.slice(0, offset).split("\n").length

/** Violations of R1-R3 in one translator source file (`file` is its path relative to `packages/translate/src`). */
export function violationsIn(file: string, source: string): string[] {
  const stripped = withoutComments(source)
  const base = path.basename(file)
  const found: string[] = []

  if (!R1_ALLOWED.includes(base)) {
    for (const template of templateLiterals(stripped)) {
      if (/\blet [A-Za-z_]\w* := /.test(template.text) && /\s\}\s*:\s/.test(template.text)) {
        found.push(`${file}:${lineOf(stripped, template.at)}: R1 record-rebuild form outside convert.ts`)
      }
    }
  }

  if (base !== CONVERT) {
    for (const name of R2_BANNED_OUTSIDE) {
      for (const at of occurrences(stripped, name)) found.push(`${file}:${lineOf(stripped, at)}: R2 \`${name}\` outside convert.ts`)
    }
    for (const [name, allowed] of Object.entries(R2_EXTERNAL)) {
      const seen: string[] = []
      for (const at of occurrences(stripped, name)) {
        const where = `${base}#${enclosingFunction(stripped, at)}`
        seen.push(where)
        if (!allowed.includes(where)) found.push(`${file}:${lineOf(stripped, at)}: R2 \`${name}\` called from ${where}`)
      }
      for (const where of allowed.filter((w) => w.startsWith(`${base}#`))) {
        const count = seen.filter((s) => s === where).length
        if (count !== 1) found.push(`${file}: R2 expected exactly one \`${name}\` in ${where}, found ${count}`)
      }
      if (seen.length > 0 && !allowed.some((w) => w.startsWith(`${base}#`))) {
        found.push(`${file}: R2 \`${name}\` appears in a file that may not call it`)
      }
    }
  }

  if (base !== CONVERT) {
    const seen: string[] = []
    for (const at of occurrences(stripped, "siteOf(")) {
      const where = `${base}#${enclosingFunction(stripped, at)}`
      seen.push(where)
      if (!R3_EXTERNAL.includes(where)) found.push(`${file}:${lineOf(stripped, at)}: R3 \`siteOf(\` called from ${where}`)
    }
    for (const where of R3_EXTERNAL.filter((w) => w.startsWith(`${base}#`))) {
      const count = seen.filter((s) => s === where).length
      if (count !== 1) found.push(`${file}: R3 expected exactly one \`siteOf(\` in ${where}, found ${count}`)
    }
  }
  return found
}

describe("one conversion point (T-FLOW-07, D-02 Decision 8c)", () => {
  const files = sourceFiles(srcRoot)
  const relative = (file: string): string => file.slice(srcRoot.length + 1)

  it("scans the translator sources", () => {
    expect(files.length).toBeGreaterThan(10)
    for (const name of [CONVERT, "expr.ts", "stmt.ts"]) expect(files.some((f) => f.endsWith("/" + name)), name).toBe(true)
  })

  it("`packages/translate/src` has one record rebuild, one conversion call and one site read (R1, R2, R3)", () => {
    const violations = files.flatMap((file) => violationsIn(relative(file), readFileSync(file, "utf8")))
    expect(violations).toEqual([])
  })

  it("convert.ts really contains the rebuild form and the definitions the guard protects (the allow-list is not vacuous)", () => {
    const stripped = withoutComments(readFileSync(path.join(srcRoot, CONVERT), "utf8"))
    expect(templateLiterals(stripped).some((t) => /\blet [A-Za-z_]\w* := /.test(t.text) && /\s\}\s*:\s/.test(t.text))).toBe(true)
    expect(occurrences(stripped, "function conversion(").length + occurrences(stripped, "conversion(").length).toBeGreaterThan(0)
    expect(/export function conversion\(/.test(stripped) && /export function applyConversion\(/.test(stripped)).toBe(true)
    // emitExpr is where the single application lives: the enclosing-function parser finds it.
    const expr = withoutComments(readFileSync(path.join(srcRoot, "expr.ts"), "utf8"))
    expect(occurrences(expr, "conversion(").map((at) => enclosingFunction(expr, at))).toEqual(["emitExpr"])
    expect(occurrences(expr, "applyConversion(").map((at) => enclosingFunction(expr, at))).toEqual(["emitExpr"])
  })

  it("the detector flags a second rebuild and a second `conversion(` call (guard is live)", () => {
    const second = [
      "export function emitExpr() { return conversion(a, b, c, d) }",
      "export function emitExpr2() { return applyConversion(e, conversion(a, b, c, d), s) }",
      "function rebuild(term: string, into: string) { return `(let x := ${term}; ({ a := x.a } : ${into}))` }",
      "const coerceTo = 1",
    ].join("\n")
    const found = violationsIn("other.ts", second)
    expect(found.filter((f) => f.includes("R1")).length).toBe(1)
    expect(found.filter((f) => f.includes("R2") && f.includes("conversion(")).length).toBeGreaterThanOrEqual(2)
    expect(found.some((f) => f.includes("coerceTo"))).toBe(true)
    // a second `conversion(` inside expr.ts itself (right function name, wrong count; or another function) is flagged
    const inExpr = "export function emitExpr() { conversion(a); applyConversion(a, conversion(b)) }\nfunction other() { conversion(c) }"
    expect(violationsIn("expr.ts", inExpr).length).toBeGreaterThanOrEqual(2)
    expect(violationsIn("stmt.ts", "function emitStmt() { return siteOf(f, e) }").length).toBeGreaterThanOrEqual(1)
  })

  it("the detector ignores comments, helpers whose names merely contain the banned names, and structure updates", () => {
    const clean = [
      "// conversion(a, b) and coerceTo and `(let x := t; ({ a := 1 } : T))` are prose",
      "export function emitExpr() { return `({ ${base} with ${fields} } : ${ty})` }",
      "const m = keptIndexConversion(k, e, d, s, c)",
    ].join("\n")
    expect(violationsIn("other.ts", clean)).toEqual([])
  })
})
