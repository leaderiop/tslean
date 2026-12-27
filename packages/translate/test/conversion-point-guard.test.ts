import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

/** T-FLOW-07 source guard (D-02 Decision 8c; replaces the black-box `widening-flows.test.ts`, C01.5).
 *
 * Every conversion of a value to the type of the flow site it lands in is emitted by `convert.ts#conversion` and
 * applied by `convert.ts#applyConversion`; `expr/emit.ts#emitExpr` asks and applies ONCE per expression. A second
 * record rebuild, or a second caller of the conversion API, would be a flow nobody enumerates (`programFlows`) or
 * checks (`analyzeExactness`). This guard keeps that second point from appearing:
 *  - R1: the record-rebuild form (a `let`-bound term then an ascribed anonymous structure, in one template literal)
 *    occurs only in `convert.ts`;
 *  - R2: the conversion API (`conversion(`, `applyConversion(`, and the deleted `coerceValue` / `coerceTo` /
 *    `rebuildRecord`) is referenced only from `convert.ts`, plus exactly one `conversion(` and one
 *    `applyConversion(` call in `expr/`, the first inside `expr/landing.ts#landingClaims`, which says how a value lands (T-P6-232), the second
 *    inside `expr/emit.ts#emitExpr`, which asks it once, and one `conversion(` in `model-run.ts#converts`: the
 *    reference run emits nothing, it asks whether an operand of a tested `||` or `&&` has a conversion, as the emission
 *    then tests each operand where it is held (T-P6-203). One pair more is in `expr/claims.ts#widening` (T-P6-262): what a function of the
 *    module is, or gives, is taken from the type its declaration says to the one it is read or called at, before it lands. That step
 *    is no flow site, so nothing checks its exactness: it takes no conversion that fills a field with `none`;
 *  - R3: the flow-site lookup `siteOf(` (the translator's only read of a site's target type) is called only from
 *    `expr/emit.ts#emitExpr` and `stmt.ts#emitKeptIndex` (the declared-index keep-option identity case), and from
 *    `expr/landing.ts#checkedClaims` and `model-run.ts#landingOf`. `checkedClaims` emits nothing: it gives the reference run the answer of
 *    `landingClaims`, by which it judges a value (T-P6-232). `landingOf` asks whether the
 *    emission checks a read narrowed to a nil or passes its option on (T-P6-180). `expr/landing.ts#landsUnchanged` emits nothing either: it
 *    asks whether a conditional lands in the one before it as it is, by `landingClaims` again, so that both are one chain (T-P6-234).
 * Counts and enclosing functions are pinned, so renaming a helper cannot make the guard vacuous. A file is named by its path under
 * `packages/translate/src`: a module of a directory is not the file of the same name above it (T-P6-360). */

/** If a regular-expression literal starts at `i` (a `/` after an operator, bracket or the start, not a comment),
 * the index after it; otherwise `undefined`. Needed because a regex such as `/^[\w.']+$/` holds quotes. */
function regexEnd(source: string, i: number): number | undefined {
  if (source[i] !== "/" || source[i + 1] === "/" || source[i + 1] === "*") return undefined
  let back = i - 1
  while (back >= 0 && /[ \t]/.test(source[back]!)) back -= 1
  if (back >= 0 && !/[(,=:[!&|?{};>+\-*%^~<\n]/.test(source[back]!)) return undefined
  let k = i + 1
  let inClass = false
  while (k < source.length && source[k] !== "\n") {
    const c = source[k]!
    if (c === "\\") k += 2
    else if (c === "[") { inClass = true; k += 1 }
    else if (c === "]") { inClass = false; k += 1 }
    else if (c === "/" && !inClass) {
      k += 1
      while (k < source.length && /[a-z]/.test(source[k]!)) k += 1
      return k
    } else k += 1
  }
  return undefined
}

/** Blank out comments (keeping offsets and newlines) so prose that NAMES a banned identifier does not trip the
 * guard; string, regex and template literals are kept. Unlike `walk-guard.test.ts`'s copy this one understands
 * `${...}` substitutions (they hold code, including nested templates, regexes and comments), because the translator
 * sources build Lean text in templates. */
export function withoutComments(source: string): string {
  let out = ""
  let i = 0
  const blank = (from: number, to: number): void => {
    for (let k = from; k < to; k += 1) out += source[k] === "\n" ? "\n" : " "
  }
  const quoted = (): void => {
    const quote = source[i]!
    const from = i
    i += 1
    while (i < source.length && source[i] !== quote) i += source[i] === "\\" ? 2 : 1
    i += 1
    out += source.slice(from, i)
  }
  const template = (): void => {
    out += "`"
    i += 1
    while (i < source.length) {
      const c = source[i]!
      if (c === "\\") { out += source.slice(i, i + 2); i += 2 }
      else if (c === "`") { out += c; i += 1; return }
      else if (c === "$" && source[i + 1] === "{") { out += "${"; i += 2; code(true) }
      else { out += c; i += 1 }
    }
  }
  const code = (inSubstitution: boolean): void => {
    let depth = 0
    while (i < source.length) {
      const c = source[i]!
      const regex = regexEnd(source, i)
      if (regex !== undefined) { out += source.slice(i, regex); i = regex }
      else if (c === '"' || c === "'") quoted()
      else if (c === "`") template()
      else if (c === "/" && source[i + 1] === "/") { const from = i; while (i < source.length && source[i] !== "\n") i += 1; blank(from, i) }
      else if (c === "/" && source[i + 1] === "*") {
        const from = i
        i += 2
        while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) i += 1
        i += 2
        blank(from, i)
      } else if (c === "{") { depth += 1; out += c; i += 1 }
      else if (c === "}") {
        if (inSubstitution && depth === 0) { out += c; i += 1; return }
        depth -= 1
        out += c
        i += 1
      } else { out += c; i += 1 }
    }
  }
  code(false)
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

/** The expected callers of each conversion API name outside `convert.ts`: `path#function` entries, one per call.
 * `effect.ts#parameterOf` (T-P6-258): the value a row of `Effect` hands to its callback is no expression of the TSIR, so it is at
 * no flow site and `emitExpr` never meets it; the one catalogue still says how it converts. `external-operands.ts#checkedOperands`
 * (T-P6-293): an element of a tuple, or a value at an index, that a library member hands to its callback is none either. */
const R2_EXTERNAL: Readonly<Record<string, readonly string[]>> = {
  "conversion(": ["effect.ts#parameterOf", "expr/claims.ts#widening", "expr/landing.ts#landingClaims", "external-operands.ts#checkedOperands", "model-run.ts#converts"],
  "applyConversion(": ["expr/claims.ts#widening", "expr/emit.ts#emitExpr"],
}
const R2_BANNED_OUTSIDE = ["coerceValue", "coerceTo", "rebuildRecord"] as const
const R3_EXTERNAL: readonly string[] = ["expr/emit.ts#emitExpr", "expr/landing.ts#checkedClaims", "expr/landing.ts#landsUnchanged", "stmt.ts#emitKeptIndex", "model-run.ts#landingOf"]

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
      const regex = regexEnd(stripped, k)
      if (regex !== undefined) k = regex
      else if (c === '"' || c === "'") k = skipString(k)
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
  const found: string[] = []

  if (!R1_ALLOWED.includes(file)) {
    for (const template of templateLiterals(stripped)) {
      if (/\blet [A-Za-z_]\w* := /.test(template.text) && /\s\}\s*:\s/.test(template.text)) {
        found.push(`${file}:${lineOf(stripped, template.at)}: R1 record-rebuild form outside convert.ts`)
      }
    }
  }

  if (file !== CONVERT) {
    for (const name of R2_BANNED_OUTSIDE) {
      for (const at of occurrences(stripped, name)) found.push(`${file}:${lineOf(stripped, at)}: R2 \`${name}\` outside convert.ts`)
    }
    for (const [name, allowed] of Object.entries(R2_EXTERNAL)) {
      const seen: string[] = []
      for (const at of occurrences(stripped, name)) {
        const where = `${file}#${enclosingFunction(stripped, at)}`
        seen.push(where)
        if (!allowed.includes(where)) found.push(`${file}:${lineOf(stripped, at)}: R2 \`${name}\` called from ${where}`)
      }
      for (const where of allowed.filter((w) => w.startsWith(`${file}#`))) {
        const count = seen.filter((s) => s === where).length
        if (count !== 1) found.push(`${file}: R2 expected exactly one \`${name}\` in ${where}, found ${count}`)
      }
      if (seen.length > 0 && !allowed.some((w) => w.startsWith(`${file}#`))) {
        found.push(`${file}: R2 \`${name}\` appears in a file that may not call it`)
      }
    }
  }

  if (file !== CONVERT) {
    const seen: string[] = []
    for (const at of occurrences(stripped, "siteOf(")) {
      const where = `${file}#${enclosingFunction(stripped, at)}`
      seen.push(where)
      if (!R3_EXTERNAL.includes(where)) found.push(`${file}:${lineOf(stripped, at)}: R3 \`siteOf(\` called from ${where}`)
    }
    for (const where of R3_EXTERNAL.filter((w) => w.startsWith(`${file}#`))) {
      const count = seen.filter((s) => s === where).length
      if (count !== 1) found.push(`${file}: R3 expected exactly one \`siteOf(\` in ${where}, found ${count}`)
    }
  }
  return found
}

/** The names each translator file may import from `convert.ts` (reviewer addition, T-FLOW-07). `occurrences` skips a
 * member call (`cv.conversion(`) and cannot see an aliased import (`import { conversion as c }`), so R2 and R3 are
 * closed under imports: a namespace import, a re-export, a dynamic import or an `as` alias of `convert.ts` is a
 * violation, and a named import outside this list is too. */
const CONVERT_IMPORTS: Readonly<Record<string, readonly string[]>> = {
  // T-P6-134: `leanKey` tells whether a type predicate narrows the elements of a `filter` to another Lean type (a
  // type-identity query, as in `effect.ts`: the narrowing converts nothing). T-P6-255: `restMarks` is the other half of that query: whether
  // two functions of one Lean type take their arguments in the same way.
  "expr/type-relations.ts": ["restMarks"],
  "expr/absentable.ts": ["NARROW_FAIL"],
  // T-P6-308: a `!` inside an optional chain fails where the value is absent.
  "expr/assume-cast.ts": ["NARROW_FAIL"],
  "expr/call.ts": ["NARROW_FAIL"],
  // T-P6-262: a function of the module, from the type it declares to the one it is read at (`widening`).
  "expr/claims.ts": ["applyConversion", "conversion"],
  "expr/element-narrowing.ts": ["NARROW_FAIL"],
  "expr/emit.ts": ["applyConversion", "siteOf"],
  "expr/field.ts": ["NARROW_FAIL"],
  "expr/landing.ts": ["conversion", "siteOf", "ConversionSite"],
  "expr/logic.ts": ["NARROW_FAIL"],
  "expr/narrowing.ts": ["NARROW_FAIL"],
  "expr/plain-object.ts": ["NARROW_FAIL"],
  "expr/spread-merge.ts": ["spreadPresentAt", "spreadReadAt"],
  // T-P6-341: a constant of the base that the new record holds as a field.
  "expr/spread-update.ts": ["spreadReadAt"],
  "expr/tags.ts": ["NARROW_FAIL"],
  "expr/tuple.ts": ["NARROW_FAIL"],
  "stmt.ts": ["declaredIndexKeepsOption", "keptIndexConversion", "siteOf"],
  // T-P6-258: the Effect adapter converts the value a row hands to its callback (R2).
  "effect.ts": ["conversion"],
  // T-P6-293: and so is an element of a tuple that a library member hands to its callback (R2).
  "external-operands.ts": ["conversion"],
  // T-P6-111: the reference run asks whether the emitted `let` keeps the option of an index read (a type query on the
  // initialiser, not the conversion API: the run converts nothing), so that the rule has one home. T-P6-180: and where a
  // read narrowed to a nil lands (R3). T-P6-203: and whether an operand has a conversion at all (R2), of which it makes nothing.
  "model-run.ts": ["conversion", "declaredIndexKeepsOption", "siteOf"],
}

/** The files that may ask whether two types are one Lean type (`lean-key.ts`, a type-identity query, not the conversion API: it moved
 * out of `convert.ts` with T-P6-372). T-P5-03b: the Effect adapter embeds a channel only when it is the same type or `never`, and the
 * success value converts at its flow site. */
const LEAN_KEY_IMPORTS: readonly string[] = ["convert.ts", "effect-types.ts", "expr/type-relations.ts"]

/** Violations of the import closure in one translator source file. */
export function importViolationsIn(file: string, source: string): string[] {
  if (file === CONVERT) return []
  const stripped = withoutComments(source)
  const found: string[] = []
  const allowed = CONVERT_IMPORTS[file] ?? []
  const fromConvert = /\b(import|export)\s+(type\s+)?(\*(?:\s+as\s+\w+)?|\{[^}]*\}|\w+)\s+from\s+["'][^"']*\/convert(?:\.[cm]?[jt]s)?["']/g
  for (const match of stripped.matchAll(fromConvert)) {
    const where = `${file}:${lineOf(stripped, match.index ?? 0)}`
    if (match[1] === "export") found.push(`${where}: import closure: re-export of convert.ts`)
    else if (match[3]!.startsWith("*")) found.push(`${where}: import closure: namespace import of convert.ts`)
    else if (!match[3]!.startsWith("{")) found.push(`${where}: import closure: default import of convert.ts`)
    else {
      for (const part of match[3]!.slice(1, -1).split(",").map((x) => x.trim()).filter((x) => x !== "")) {
        const name = part.replace(/^type\s+/, "")
        if (/\sas\s/.test(name)) found.push(`${where}: import closure: alias \`${name}\` of a convert.ts export`)
        else if (!allowed.includes(name)) found.push(`${where}: import closure: ${file} may not import \`${name}\` from convert.ts`)
      }
    }
  }
  if (/\bimport\s*\(\s*["'][^"']*\/convert(?:\.[cm]?[jt]s)?["']/.test(stripped)) found.push(`${file}: import closure: dynamic import of convert.ts`)
  return found
}

describe("one conversion point (T-FLOW-07, D-02 Decision 8c)", () => {
  const files = sourceFiles(srcRoot)
  const relative = (file: string): string => file.slice(srcRoot.length + 1)

  it("scans the translator sources", () => {
    expect(files.length).toBeGreaterThan(10)
    for (const name of [CONVERT, "expr.ts", "expr/emit.ts", "expr/landing.ts", "stmt.ts"]) expect(files.map(relative), name).toContain(name)
  })

  it("`packages/translate/src` has one record rebuild, one conversion call and one site read (R1, R2, R3)", () => {
    const violations = files.flatMap((file) => violationsIn(relative(file), readFileSync(file, "utf8")))
    expect(violations).toEqual([])
  })

  it("the comment stripper and the template scanner stay in step with every source file (no whole-line comment survives)", () => {
    for (const file of files) {
      const stripped = withoutComments(readFileSync(file, "utf8"))
      const surviving = stripped.split("\n").filter((line) => /^\s*\/\/|^\s*\/\*/.test(line))
      expect(surviving, relative(file)).toEqual([])
    }
  })

  it("convert.ts really contains the rebuild form and the definitions the guard protects (the allow-list is not vacuous)", () => {
    const stripped = withoutComments(readFileSync(path.join(srcRoot, CONVERT), "utf8"))
    expect(templateLiterals(stripped).some((t) => /\blet [A-Za-z_]\w* := /.test(t.text) && /\s\}\s*:\s/.test(t.text))).toBe(true)
    expect(occurrences(stripped, "function conversion(").length + occurrences(stripped, "conversion(").length).toBeGreaterThan(0)
    expect(/export function conversion\(/.test(stripped) && /export function applyConversion\(/.test(stripped)).toBe(true)
    // landingClaims is where the conversion is asked for, and emitExpr where it is applied: the enclosing-function parser finds it.
    const [landing, emit, claims] = ["expr/landing.ts", "expr/emit.ts", "expr/claims.ts"].map((file) => withoutComments(readFileSync(path.join(srcRoot, file), "utf8"))) as [string, string, string]
    expect(occurrences(landing, "conversion(").map((at) => enclosingFunction(landing, at))).toEqual(["landingClaims"])
    expect(occurrences(emit, "applyConversion(").map((at) => enclosingFunction(emit, at))).toEqual(["emitExpr"])
    for (const call of ["conversion(", "applyConversion("]) expect(occurrences(claims, call).map((at) => enclosingFunction(claims, at))).toEqual(["widening"])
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
    // a second `conversion(` inside expr/landing.ts itself (right function name, wrong count; or another function) is flagged
    const inLanding = "function landingClaims() { conversion(a); conversion(b); siteOf(c) }\nfunction other() { conversion(c) }"
    expect(violationsIn("expr/landing.ts", inLanding).filter((f) => f.includes("R2")).length).toBeGreaterThanOrEqual(2)
    // the right function in another module of the directory, or in a file of the same name elsewhere, is flagged
    expect(violationsIn("expr/field.ts", "export function emitExpr() { return applyConversion(a, b, c) }").length).toBeGreaterThanOrEqual(1)
    expect(violationsIn("adapters/emit.ts", "export function emitExpr() { return applyConversion(a, b, c) }").length).toBeGreaterThanOrEqual(1)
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

  it("only the listed files import from lean-key.ts", () => {
    const importers = files.map(relative).filter((file) => /\bfrom\s*["'][^"']*\/lean-key\.ts["']/.test(withoutComments(readFileSync(path.join(srcRoot, file), "utf8"))))
    expect(importers.sort()).toEqual(LEAN_KEY_IMPORTS)
  })

  it("only the listed files import from convert.ts, by plain named import, none of the conversion API under an alias (import closure)", () => {
    expect(files.flatMap((file) => importViolationsIn(relative(file), readFileSync(file, "utf8")))).toEqual([])
    for (const [name, names] of Object.entries(CONVERT_IMPORTS)) {
      const text = withoutComments(readFileSync(path.join(srcRoot, name), "utf8"))
      for (const imported of names) expect(new RegExp(`\\b${imported}\\b`).test(text), `${name} imports ${imported}`).toBe(true)
    }
  })

  it("the import closure flags a namespace import, an alias, a re-export, a dynamic import and an unlisted name", () => {
    expect(importViolationsIn("other.ts", "import * as cv from './convert.ts'")).toHaveLength(1)
    expect(importViolationsIn("other.ts", "import { conversion as c } from './convert.ts'").length).toBeGreaterThanOrEqual(1)
    expect(importViolationsIn("expr/landing.ts", "import { conversion as c } from '../convert.ts'")).toHaveLength(1)
    expect(importViolationsIn("expr/field.ts", "import { conversion } from '../convert.ts'")).toHaveLength(1)
    expect(importViolationsIn("other.ts", "export { conversion } from './convert.ts'")).toHaveLength(1)
    expect(importViolationsIn("other.ts", "const m = await import('./convert.ts')")).toHaveLength(1)
    expect(importViolationsIn("stmt.ts", "import { applyConversion } from './convert.ts'")).toHaveLength(1)
    expect(importViolationsIn("stmt.ts", "import { siteOf } from './convert.ts'")).toEqual([])
    expect(importViolationsIn("stmt.ts", "// import * as cv from './convert.ts'")).toEqual([])
  })
})
