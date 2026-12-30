// Assumption-completeness lint (TSL-S4). Independent SYNTACTIC scan of every
// extracted fixture file (casts, `!`, `any`-typed declarations,
// `@ts-ignore`/`@ts-expect-error`, JSON.parse, external-namespace calls) that
// must find each occurrence as an `Assumption` in the TSIR. Any unmatched
// occurrence fails the gate.
//
// Independence: the scan walks syntax trees only and never touches a
// `Checker` — it shares no code paths with `packages/front/src/trust.ts`
// (which is checker-driven).
//
// Run: node --experimental-strip-types scripts/check-assumptions.mjs

import "./lib/handed-over.mjs"
import { API } from "typescript/unstable/sync"
import { SyntaxKind } from "typescript/unstable/ast"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { ProjectRefused, formatDiagnostic } from "../packages/cli/src/corpus.ts"
import { extractTypeValid } from "../packages/cli/src/pipeline/extract.ts"

// Parser-only detection of external trust points: `JSON.parse` is the one
// external call the syntactic scan can identify without import resolution
// (checker-driven `external` assumptions for unmodelled imports are recorded
// by the library registry on the extraction side). Namespace builtins the v0
// model supports (Array.isArray, Object.entries, Math.floor, ...) are modelled
// operations, not trust points, so they are deliberately not flagged.

/**
 * Parser-only syntactic scan of one TS7 SourceFile handle.
 * @param {{ text: string, forEachChild(cb: (n: any) => void): void, getLineAndCharacterOfPosition(pos: number): { line: number }, getStart(): number }} sf
 * @param {string} fileName display name used in findings
 * @returns {Array<{file: string, line: number, kind: string, detail: string}>}
 */
export function scanSourceFile(sf, fileName) {
  /** @type {Array<{file: string, line: number, kind: string, detail: string}>} */
  const found = []
  const lineOf = (node) => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1
  const posOf = (node) => node.getStart(sf)

  const walk = (node) => {
    switch (node.kind) {
      case SyntaxKind.AsExpression:
        found.push({ file: fileName, line: lineOf(node), kind: "cast", detail: "`as` cast", pos: posOf(node) })
        break
      case SyntaxKind.NonNullExpression:
        found.push({ file: fileName, line: lineOf(node), kind: "nonNull", detail: "`!` non-null assertion", pos: posOf(node) })
        break
      case SyntaxKind.AnyKeyword:
        found.push({ file: fileName, line: lineOf(node), kind: "any", detail: "`any` type", pos: posOf(node) })
        break
      case SyntaxKind.CallExpression: {
        const expr = node.expression
        if (
          expr !== undefined &&
          expr.kind === SyntaxKind.PropertyAccessExpression &&
          expr.expression !== undefined &&
          expr.expression.kind === SyntaxKind.Identifier &&
          expr.expression.text === "JSON" &&
          expr.name !== undefined &&
          expr.name.text === "parse"
        ) {
          found.push({ file: fileName, line: lineOf(node), kind: "external", detail: "JSON.parse call", pos: posOf(node) })
        }
        break
      }
      default:
        break
    }
    node.forEachChild(walk)
  }
  sf.forEachChild(walk)

  const lines = sf.text.split("\n")
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].includes("@ts-ignore") || lines[i].includes("@ts-expect-error")) {
      found.push({ file: fileName, line: i + 1, kind: "tsIgnore", detail: "suppressing comment" })
    }
  }
  return found
}

/**
 * Lint TSIR assumptions against independent syntactic scans. One-directional:
 * every syntactic occurrence INSIDE AN EXTRACTED DECLARATION must be covered
 * by an assumption with the same (file, line, kind). Occurrences inside
 * refused declarations are out of scope — refused code is never verified, so
 * it needs no recorded trust point. Extra TSIR assumptions (policy-derived
 * `numberInput`, `realm`, …) are fine. `scan(modulePath)` returns the
 * occurrences for one module (or [] when the source is unavailable).
 * @param {{ modules: ReadonlyArray<{ path: string, types: ReadonlyArray<{ span?: { start: number, end: number } }>, functions: ReadonlyArray<{ span: { start: number, end: number } }>, constants: ReadonlyArray<{ span: { start: number, end: number } }>, externals: ReadonlyArray<{ span: { start: number, end: number } }>, assumptions: ReadonlyArray<{ k: string, span: { file: string, line: number }}> }}>} program
 * @param {(modulePath: string) => Array<{file: string, line: number, kind: string, detail: string, pos?: number}>} scan
 * @returns {Array<{file: string, line: number, kind: string, detail: string}>} violations
 */
export function lintProgram(program, scan) {
  /** @type {Map<string, Set<string>>} */
  const recorded = new Map()
  /** @type {Map<string, Array<{start: number, end: number}>>} */
  const scopes = new Map()
  for (const mod of program.modules) {
    for (const a of mod.assumptions) {
      if (!recorded.has(a.span.file)) recorded.set(a.span.file, new Set())
      recorded.get(a.span.file).add(`${a.span.line}|${a.k}`)
    }
    const spans = [
      ...mod.types.flatMap((t) => (t.span !== undefined ? [t.span] : [])),
      ...mod.functions.map((f) => f.span),
      ...mod.constants.map((c) => c.span),
      ...mod.externals.map((e) => e.span),
    ]
    scopes.set(mod.path, spans)
  }
  /** @type {Array<{file: string, line: number, kind: string, detail: string}>} */
  const violations = []
  for (const mod of program.modules) {
    const spans = scopes.get(mod.path) ?? []
    const inExtracted = (occ) => {
      if (occ.pos === undefined) return true
      return spans.some((s) => occ.pos >= s.start && occ.pos <= s.end)
    }
    for (const occ of scan(mod.path)) {
      if (!inExtracted(occ)) continue
      const keys = recorded.get(occ.file)
      if (keys === undefined || !coveringKinds(occ).some((k) => keys.has(`${occ.line}|${k}`))) {
        violations.push(occ)
      }
    }
  }
  return violations
}

/** The scan of the module at a path, from the sources of the second reading (absolute name to tree). A module of the TSIR that it cannot find would
 * count as one without a trust point, so it throws (T-P6-557). `seen.occurrences` counts what the scans found. */
export function scanOf(sources, repoRoot, seen = { occurrences: 0 }) {
  return (modulePath) => {
    const source = sources.get(resolve(repoRoot, modulePath))
    if (source === undefined) throw new Error(`check-assumptions: ${modulePath} is in the TSIR and not among the sources that are read again, so nothing looked at it`)
    const found = scanSourceFile(source, modulePath)
    seen.occurrences += found.length
    return found
  }
}

/** The assumption kinds that cover one occurrence at its line: its own kind, and for a `JSON.parse` call also `any`.
 * Since T-P5-09 `JSON.parse` is the catalogue form `JSON.parse` (EL-COMP-011 §12), a modelled parse and no unmodelled
 * external: its trust point is the `any` result the library declares, which the front end records at the call
 * (`k: "any"`, `trust.ts`) whatever the call site makes of it (the inspected `unknown`, or the cast whose own `cast`
 * assumption the scan matches separately). An extracted call with neither an `external` nor an `any` assumption at its
 * line still fails the gate. */
function coveringKinds(occ) {
  return occ.kind === "external" && occ.detail === "JSON.parse call" ? ["external", "any"] : [occ.kind]
}

/** Extract the fixtures corpus, then independently re-parse it and check that
 * every syntactic trust point is declared. Exit 0 clean, 1 on violations. */
export async function main() {
  const repoRoot = resolve("fixtures")
  let program
  try {
    ;({ program } = await extractTypeValid("tsconfig.json", repoRoot))
  } catch (error) {
    // The corpus is extracted type-valid (T-PIPE-07): an ill-typed corpus has no assumptions to compare.
    if (!(error instanceof ProjectRefused)) throw error
    console.error(`check-assumptions: ${error.what}: ${error.diagnostics.length} error diagnostic(s)`)
    for (const d of error.diagnostics) console.error(`  ${formatDiagnostic(d, "fixtures")}`)
    return 1
  }

  const api = new API({ cwd: repoRoot })
  try {
    const snapshot = api.updateSnapshot({ openProjects: [resolve(repoRoot, "tsconfig.json")] })
    const project = snapshot.getProject(resolve(repoRoot, "tsconfig.json")) ?? snapshot.getProjects()[0]
    if (project === undefined) throw new Error("check-assumptions: tsgo did not open the fixtures project")
    const sources = new Map()
    for (const name of project.program.getSourceFileNames()) {
      const sf = project.program.getSourceFile(name)
      if (sf !== undefined) sources.set(name, sf)
    }

    const seen = { occurrences: 0 }
    const violations = lintProgram(program, scanOf(sources, repoRoot, seen))

    if (violations.length > 0) {
      console.error(`check-assumptions: ${violations.length} undeclared assumption(s):`)
      for (const v of violations) {
        console.error(`  ${v.file}:${v.line}: ${v.kind} — ${v.detail} has no matching TSIR assumption`)
      }
      return 1
    }
    // The fixtures hold casts on purpose. A scan that finds none of them does not see what it is there for.
    if (seen.occurrences === 0) {
      console.error(`check-assumptions: the scan of ${program.modules.length} modules found no cast, \`!\`, \`any\` or JSON.parse at all, so nothing was compared`)
      return 1
    }
    const count = program.modules.reduce((n, m) => n + m.assumptions.length, 0)
    console.log(`check-assumptions: ${program.modules.length} modules, ${count} assumptions, ${seen.occurrences} occurrences found by the scan, 0 undeclared`)
    return 0
  } finally {
    api.close()
  }
}

if (process.argv[1] !== undefined && import.meta.url.endsWith(process.argv[1].split("/").pop() ?? "")) {
  process.exit(await main())
}
