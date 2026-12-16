#!/usr/bin/env node
// The front refusal-guard census (T-P2-155, D-16 decision 2b, KPI-GATES P2 row 11): which mutants of `@ts-lean/front`
// remove, invert or empty a condition or block controlling a TSL-E diagnostic emission, and whether a runner census
// record detects every one of them (or the equivalence register lists it).
//
//   node scripts/mutation-guard-census.mjs --plan <enumeration.json> [--commit <sha>] [--json]
//       the selection over a saved T-P2-94 enumeration (tsl-mutation-plan/1) and the front sources at <commit>
//       (default HEAD): the per-site table, the set R and the sites with no selected mutant.
//   node scripts/mutation-guard-census.mjs --sites [--commit <sha>] [--json]
//       the TSL-E emission sites and their guard regions only (no enumeration).
//
// The selector (selectGuardMutants) reads the TypeScript AST of every front source at the enumerated commit:
//
//   - An EMISSION SITE is a string literal (or a no-substitution template) whose whole text is a TSL-E code
//     (`TSL-E` and three digits) in a value position inside a function: the argument of a refusal helper, the `code`
//     of a diagnostic record, a returned code. A literal in a type, a property name (the CODES table of
//     diagnostics.ts) or a module-level constant is not a site; a module-level `const NAME = "TSL-E…"` makes every
//     reference to NAME inside a function a site instead, in its own file and in every front file that imports NAME
//     from it by a relative import.
//   - Its GUARDS are the conditions and blocks that control reaching it, walking from the site to its innermost
//     enclosing function: the condition of every enclosing `if` (from either branch), `?:` (from either arm), `while`,
//     `do` and `for`, and the left operand of every enclosing `&&`, `||` and `??` whose right operand holds the site;
//     the branch block of each such statement, the block of every enclosing `for…of`, `for…in`, `try`, `catch` and
//     `finally`, and the enclosing function's body (for a site in the body, not in a parameter default); the enclosing
//     `case` or `default` clause (for a site in its statements, not in its label); a `for` statement's condition guards
//     its incrementor too (it runs only after the condition held), never its initializer or itself; the enclosing arrow
//     function itself; and every EARLY EXIT before it: an `if` statement in a statement S preceding the site's
//     statement (any statements may lie between) in an enclosing block or `case`/`default` clause, S itself or nested
//     in S at any depth (a loop, block, `try`, `switch`, labelled statement or `if` body; outside nested functions),
//     whose branch holds an exit, outside nested functions, that leaves S past its end: its condition and its exiting
//     branch block. A `return` always leaves S; a `throw` unless a `try` block with a `catch` inside S holds it (a
//     rethrow from that `catch` is not followed); a `break` or `continue` when its target (its label, or the innermost
//     loop or `switch`) is outside S, so the target encloses the site and the exit skips it. A `break` that leaves only
//     a loop or `switch` nested in S is no early exit: control resumes after S and reaches the site.
//   - PREDICATES one level deep: a call in a guard condition whose callee is an identifier naming a function of the
//     same file (a function declaration, or a `const` bound to an arrow or function expression) or a function a front
//     file imports by name from another front file adds the return expressions of that function (the expression body
//     of an arrow) as conditions. Their own calls are not followed, and neither is a call inside a function nested in
//     the condition (a callback: `xs.some((x) => p(x))` is two levels deep; the callback's own text is in the condition).
//
// A mutant is SELECTED for a site when it removes, inverts or empties one of its guards: a CONDITION_MUTATORS mutant
// (ConditionalExpression, EqualityOperator, LogicalOperator, BooleanLiteral) whose location lies inside a guard
// condition; a BlockStatement mutant whose location is exactly a guard block; a ConditionalExpression mutant whose
// location is exactly the enclosing `case` clause (Stryker empties a case that way); a LogicalOperator or
// ConditionalExpression mutant whose location is exactly an enclosing `&&`/`||`/`??` expression; an ArrowFunction
// mutant whose location is exactly the enclosing arrow function. Locations are the 1-based report positions of the
// enumeration (mutantKey). R is the union over all sites. A site with no selected mutant is a census failure: its
// guard is unmeasured. Mutants of other kinds (a string literal emptied, a method swapped) are not guard mutants.
//
// The verdict (censusVerdict) of a census run's outcomes: every mutant of R detected (Killed, not by known-flaky tests
// only, or a Hit-limit Timeout, the runner's rule) or listed in `.plan/mutation-equivalents.json` and applicable at the
// commit; and no site without a selected mutant. 100 % or fail: R is never sampled and `ignoreStatic` never scores it.
//
// The record step 67 reads (censusProblem): the newest published `guard-census` job record of `front` on
// `mutation-ledger` (jobs/<id>/, written by scripts/mutation-runner.mjs) whose input hash equals HEAD's (the frozen-input
// procedure: an exit commit is valid when it equals the census commit plus plan-only commits), whose report and
// evidence blobs hash to the record's sha256, whose census set equals the selection recomputed here at HEAD over the
// evidence's enumeration, and whose outcomes, re-derived from its report, are complete by censusVerdict.
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { gunzipSync } from "node:zlib"
import { createVirtualFileSystem } from "typescript/unstable/fs"
import { SyntaxKind } from "typescript/unstable/ast"
import { API } from "typescript/unstable/sync"
import { canonicalJson, FORMAT as PLAN_FORMAT } from "./mutation-enumerate.mjs"
import { applicableEntries, entryKey, REGISTER_PATH, validateRegister } from "./mutation-equivalents.mjs"
import { HIT_LIMIT_REASON } from "../stryker.config.gate.mjs"
import { LEDGER_REF, inputHash, isFlakyOnlyKill, ledgerHead, normalizeReport, parseJson } from "./mutation-ledger.mjs"
import { currentVersions } from "./mutation-incremental.mjs"

/** The format tag of a selection. */
export const FORMAT = "tsl-guard-census/1"

/** The package the census selects in (D-16 decision 2b: every front source file). */
export const CENSUS_PACKAGE = "front"

/** The source root of the census package. */
export const SOURCE_ROOT = `packages/${CENSUS_PACKAGE}/src/`

/** A TSL-E code, the whole text of an emission literal. */
export const SITE_CODE = /^TSL-E\d{3}$/

/** The mutators that remove or invert a condition when they mutate inside one. */
export const CONDITION_MUTATORS = Object.freeze(["BooleanLiteral", "ConditionalExpression", "EqualityOperator", "LogicalOperator"])

/** The job record format and kind the census reader accepts (scripts/mutation-runner.mjs, T-P2-156). */
export const JOB_RECORD_FORMAT = "tsl-mutation-job/1"
export const CENSUS_KIND = "guard-census"

const FUNCTION_KINDS = new Set(
  ["FunctionDeclaration", "FunctionExpression", "ArrowFunction", "MethodDeclaration", "Constructor", "GetAccessor", "SetAccessor", "ClassStaticBlockDeclaration"].map((kind) => SyntaxKind[kind]),
)
const EXIT_KINDS = new Set(["ReturnStatement", "ThrowStatement", "BreakStatement", "ContinueStatement"].map((kind) => SyntaxKind[kind]))
const ITERATION_KINDS = new Set(["ForStatement", "ForOfStatement", "ForInStatement", "WhileStatement", "DoStatement"].map((kind) => SyntaxKind[kind]))
const SHORT_CIRCUIT = new Set(["AmpersandAmpersandToken", "BarBarToken", "QuestionQuestionToken"].map((kind) => SyntaxKind[kind]))
const K = SyntaxKind

// ---------------------------------------------------------------------------------------------------------------
// Positions.

/** The 0-based offsets of the line starts of `text`, with the line terminators of Babel and TypeScript. */
export function lineStarts(text) {
  const starts = [0]
  for (const match of text.matchAll(/\r\n?|\n|\u2028|\u2029/g)) starts.push(match.index + match[0].length)
  return starts
}

/** A 0-based UTF-16 offset as the 1-based `{ line, column }` of the mutation-testing report schema. */
export function positionOf(starts, offset) {
  let low = 0
  let high = starts.length - 1
  while (low < high) {
    const mid = (low + high + 1) >> 1
    if (starts[mid] <= offset) low = mid
    else high = mid - 1
  }
  return { line: low + 1, column: offset - starts[low] + 1 }
}

const before = (a, b) => a.line < b.line || (a.line === b.line && a.column <= b.column)
const samePosition = (a, b) => a.line === b.line && a.column === b.column

/** Whether location `inner` lies inside location `outer` (both `{ start, end }`, 1-based, end-exclusive). */
export const within = (inner, outer) => before(outer.start, inner.start) && before(inner.end, outer.end)

/** Whether two locations are the same. */
export const sameLocation = (a, b) => samePosition(a.start, b.start) && samePosition(a.end, b.end)

// ---------------------------------------------------------------------------------------------------------------
// Parsing (TypeScript 7 API over a virtual file system: one program over every source, no checker use).

const VIRTUAL_ROOT = "/tsl-guard-census"

/** Parses every source of `sources` (a Map or object file => text) in one program and calls `use(get)`, get(file) => SourceFile. */
export function withSourceFiles(sources, use) {
  const entries = sources instanceof Map ? [...sources] : Object.entries(sources)
  const files = Object.fromEntries(entries.map(([file, text]) => [`${VIRTUAL_ROOT}/${file}`, text]))
  files[`${VIRTUAL_ROOT}/tsconfig.json`] = JSON.stringify({ files: entries.map(([file]) => file), compilerOptions: { noLib: true, types: [], noResolve: true } })
  const api = new API({ cwd: VIRTUAL_ROOT, fs: createVirtualFileSystem(files) })
  try {
    const project = api.updateSnapshot({ openProjects: [`${VIRTUAL_ROOT}/tsconfig.json`] }).getProject(`${VIRTUAL_ROOT}/tsconfig.json`)
    return use((file) => project.program.getSourceFile(`${VIRTUAL_ROOT}/${file}`))
  } finally {
    api.close()
  }
}

const children = (node) => {
  const list = []
  node.forEachChild((child) => {
    list.push(child)
  })
  return list
}

const isStringish = (node) => node.kind === K.StringLiteral || node.kind === K.NoSubstitutionTemplateLiteral

/** Resolves a relative module specifier of `from` to a file of `known`, or null. */
export function resolveImport(from, specifier, known) {
  if (!specifier.startsWith("./") && !specifier.startsWith("../")) return null
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(from), specifier))
  const stem = base.replace(/\.(?:[cm]?js|[cm]?ts)$/, "")
  for (const candidate of [base, `${stem}.ts`, `${stem}/index.ts`]) if (known.has(candidate)) return candidate
  return null
}

// ---------------------------------------------------------------------------------------------------------------
// Sites and guards (pure over the sources).

/**
 * The analysis of one parsed file: its top-level functions by name (`functions`, name => node), its module-level
 * TSL-E constants (`constants`, name => code), its named relative imports (`imports`, local name => { file, name }).
 */
function indexFile(file, sourceFile, known) {
  const functions = new Map()
  const constants = new Map()
  const imports = new Map()
  for (const statement of sourceFile.statements) {
    if (statement.kind === K.FunctionDeclaration && statement.name !== undefined && statement.body !== undefined) functions.set(statement.name.text, statement)
    else if (statement.kind === K.VariableStatement) {
      for (const declaration of statement.declarationList.declarations) {
        if (declaration.name?.kind !== K.Identifier || declaration.initializer === undefined) continue
        const init = declaration.initializer
        if (init.kind === K.ArrowFunction || init.kind === K.FunctionExpression) functions.set(declaration.name.text, init)
        else if (isStringish(init) && SITE_CODE.test(init.text)) constants.set(declaration.name.text, init.text)
      }
    } else if (statement.kind === K.ImportDeclaration && statement.moduleSpecifier !== undefined && isStringish(statement.moduleSpecifier)) {
      const target = resolveImport(file, statement.moduleSpecifier.text, known)
      const bindings = statement.importClause?.namedBindings
      if (target === null || bindings === undefined || bindings.kind !== K.NamedImports) continue
      for (const element of bindings.elements) imports.set(element.name.text, { file: target, name: (element.propertyName ?? element.name).text })
    }
  }
  return { functions, constants, imports }
}

/** Whether `node` is in a type position (an ancestor is a type node), so it is no value. */
function inType(node) {
  for (let at = node.parent; at !== undefined && at !== null; at = at.parent) {
    if (at.kind >= K.FirstTypeNode && at.kind <= K.LastTypeNode) return true
    if (at.kind === K.TypeAliasDeclaration || at.kind === K.InterfaceDeclaration) return true
    if (FUNCTION_KINDS.has(at.kind) || at.kind === K.Block || at.kind === K.SourceFile) return false
  }
  return false
}

/** The innermost function-like node strictly enclosing `node`, or null. */
function enclosingFunction(node) {
  for (let at = node.parent; at !== undefined && at !== null; at = at.parent) if (FUNCTION_KINDS.has(at.kind)) return at
  return null
}

/** Whether `node` is the target of the `break` or `continue` statement `exit` (its label, or the innermost loop or `switch`). */
function targets(exit, node) {
  if (exit.label !== undefined) return node.kind === K.LabeledStatement && node.label.text === exit.label.text
  return ITERATION_KINDS.has(node.kind) || (exit.kind === K.BreakStatement && node.kind === K.SwitchStatement)
}

/**
 * Whether the exit statement `exit`, inside `scope` and outside nested functions, leaves `scope` past its end: a
 * `return`; a `throw` that no `try` block with a `catch` inside `scope` (or `scope` itself) holds; a `break` or
 * `continue` whose target is outside `scope` (so it encloses whatever follows `scope` in its statement list).
 */
function leaves(exit, scope) {
  if (exit.kind === K.ReturnStatement) return true
  for (let child = exit, at = exit.parent; at !== undefined && at !== null; child = at, at = at.parent) {
    if (exit.kind === K.ThrowStatement) {
      if (at.kind === K.TryStatement && child === at.tryBlock && at.catchClause !== undefined) return false
    } else if (targets(exit, at)) return false
    if (at === scope) return true
  }
  return true
}

/** Whether `node` holds an exit statement, outside nested functions, that leaves `scope` past its end. */
function exitsPast(node, scope) {
  if (EXIT_KINDS.has(node.kind) && leaves(node, scope)) return true
  if (FUNCTION_KINDS.has(node.kind)) return false
  let found = false
  node.forEachChild((child) => {
    if (!found && exitsPast(child, scope)) found = true
  })
  return found
}

/** The `if` statements of `node` (itself included), outside nested functions, in source order. */
function ifStatements(node) {
  const found = []
  const visit = (at) => {
    if (FUNCTION_KINDS.has(at.kind)) return
    if (at.kind === K.IfStatement) found.push(at)
    at.forEachChild(visit)
  }
  visit(node)
  return found
}

/** The name of a function-like node for the site table. */
function functionName(fn) {
  if (fn === null) return "<module>"
  if (fn.name?.text !== undefined) return fn.name.text
  const parent = fn.parent
  if (parent?.kind === K.VariableDeclaration && parent.name?.kind === K.Identifier) return parent.name.text
  if (parent?.kind === K.PropertyAssignment && parent.name?.text !== undefined) return parent.name.text
  if (fn.kind === K.Constructor) return "constructor"
  return "<anonymous>"
}

/**
 * The emission sites and guard regions of the census package's sources (`sources`: Map or object, repository path
 * => text; only paths under SOURCE_ROOT ending in `.ts`, not `.d.ts`, are read). Returns `{ sites }`, each site
 * `{ id, file, line, column, code, function, regions }`, a region `{ file, kind, location }` with kind `condition`
 * (mutants inside), `block`, `case`, `logical` or `arrow` (mutants exactly at it). Sites are in file and position order.
 */
export function guardSites(sources) {
  const all = sources instanceof Map ? [...sources] : Object.entries(sources)
  const selected = all.filter(([file]) => file.startsWith(SOURCE_ROOT) && file.endsWith(".ts") && !file.endsWith(".d.ts")).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  const known = new Set(selected.map(([file]) => file))
  return withSourceFiles(new Map(selected), (get) => {
    const parsed = new Map()
    for (const [file, text] of selected) {
      const sourceFile = get(file)
      parsed.set(file, { sourceFile, text, starts: lineStarts(text), index: indexFile(file, sourceFile, known) })
    }
    const locate = (file, node) => {
      const { sourceFile, starts } = parsed.get(file)
      return { start: positionOf(starts, node.getStart(sourceFile)), end: positionOf(starts, node.end) }
    }
    /** The function a callee identifier names, one level: `{ file, node }` or null. */
    const resolveCallee = (file, name) => {
      const { index } = parsed.get(file)
      if (index.functions.has(name)) return { file, node: index.functions.get(name) }
      const imported = index.imports.get(name)
      if (imported === undefined) return null
      const target = parsed.get(imported.file)?.index.functions.get(imported.name)
      return target === undefined ? null : { file: imported.file, node: target }
    }
    /** The return expressions of a function node (the expression body of an arrow), outside nested functions. */
    const returnsOf = (fn) => {
      if (fn.body === undefined) return []
      if (fn.body.kind !== K.Block) return [fn.body]
      const found = []
      const visit = (node) => {
        if (FUNCTION_KINDS.has(node.kind)) return
        if (node.kind === K.ReturnStatement && node.expression !== undefined) found.push(node.expression)
        node.forEachChild(visit)
      }
      fn.body.forEachChild(visit)
      return found
    }
    /** The predicate regions of the calls in a condition node (one level deep). */
    const predicateRegions = (file, condition) => {
      const regions = []
      const visit = (node) => {
        if (FUNCTION_KINDS.has(node.kind)) return
        if (node.kind === K.CallExpression && node.expression.kind === K.Identifier) {
          const callee = resolveCallee(file, node.expression.text)
          if (callee !== null) for (const expression of returnsOf(callee.node)) regions.push({ file: callee.file, kind: "condition", location: locate(callee.file, expression) })
        }
        node.forEachChild(visit)
      }
      visit(condition)
      return regions
    }
    const guardsOf = (file, site) => {
      const regions = []
      const condition = (node) => {
        regions.push({ file, kind: "condition", location: locate(file, node) })
        regions.push(...predicateRegions(file, node))
      }
      const exact = (kind, node) => regions.push({ file, kind, location: locate(file, node) })
      const block = (node) => {
        if (node !== undefined && node.kind === K.Block) exact("block", node)
      }
      let child = site
      for (let parent = site.parent; parent !== undefined && parent !== null; child = parent, parent = parent.parent) {
        if (FUNCTION_KINDS.has(parent.kind)) {
          if (parent.body !== undefined && parent.body.kind === K.Block && child === parent.body) exact("block", parent.body)
          if (parent.kind === K.ArrowFunction) exact("arrow", parent)
          break
        }
        switch (parent.kind) {
          case K.IfStatement:
            if (child !== parent.expression) {
              condition(parent.expression)
              block(child)
            }
            break
          case K.ConditionalExpression:
            if (child !== parent.condition) condition(parent.condition)
            break
          case K.BinaryExpression:
            if (SHORT_CIRCUIT.has(parent.operatorToken.kind) && child === parent.right) {
              condition(parent.left)
              exact("logical", parent)
            }
            break
          case K.WhileStatement:
          case K.DoStatement:
            if (child !== parent.expression) {
              condition(parent.expression)
              block(child)
            }
            break
          case K.ForStatement:
            // The body and the incrementor run only after the condition held; the initializer and the condition itself do not.
            if (child === parent.statement || child === parent.incrementor) {
              if (parent.condition !== undefined) condition(parent.condition)
              block(child)
            }
            break
          case K.ForOfStatement:
          case K.ForInStatement:
            if (child === parent.statement) block(child)
            break
          case K.TryStatement:
            block(child)
            break
          case K.CatchClause:
            if (child === parent.block) block(child)
            break
          case K.CaseClause:
          case K.DefaultClause:
            if (child !== parent.expression) exact("case", parent)
            break
          default:
            break
        }
        // Early exits: every `if` in a statement before the site's statement in an enclosing statement list (the
        // statement itself, or nested in it outside nested functions) whose branch holds an exit that leaves that
        // preceding statement past its end. Only when the site's statement is in that list: a site in a `case` label
        // precedes every statement of its clause.
        const statements = parent.kind === K.Block || parent.kind === K.SourceFile || parent.kind === K.CaseClause || parent.kind === K.DefaultClause ? parent.statements : null
        if (statements !== null && statements.includes(child)) {
          for (const statement of statements) {
            if (statement === child) break
            for (const early of ifStatements(statement)) {
              const branches = [early.thenStatement, early.elseStatement].filter((branch) => branch !== undefined && exitsPast(branch, statement))
              if (branches.length === 0) continue
              condition(early.expression)
              for (const branch of branches) block(branch)
            }
          }
        }
      }
      return dedupeRegions(regions)
    }

    const sites = []
    for (const [file, { sourceFile, index }] of parsed) {
      const importedConstants = new Map()
      for (const [local, { file: from, name }] of index.imports) {
        const code = parsed.get(from)?.index.constants.get(name)
        if (code !== undefined) importedConstants.set(local, code)
      }
      const visit = (node) => {
        let code = null
        if (isStringish(node) && SITE_CODE.test(node.text)) code = node.text
        else if (node.kind === K.Identifier && (index.constants.has(node.text) || importedConstants.has(node.text))) {
          const parent = node.parent
          const declaring = (parent?.kind === K.VariableDeclaration || parent?.kind === K.ImportSpecifier || parent?.kind === K.PropertyAssignment || parent?.kind === K.PropertyAccessExpression) && parent.name === node
          if (!declaring && parent?.kind !== K.ExportSpecifier) code = index.constants.get(node.text) ?? importedConstants.get(node.text)
        }
        if (code !== null) {
          const parent = node.parent
          const isName = (parent?.kind === K.PropertyAssignment || parent?.kind === K.PropertyDeclaration || parent?.kind === K.PropertySignature) && parent.name === node
          const fn = enclosingFunction(node)
          if (!isName && fn !== null && !inType(node)) {
            const at = locate(file, node)
            sites.push({ id: `${file}:${at.start.line}:${at.start.column} ${code}`, file, line: at.start.line, column: at.start.column, code, function: functionName(fn), regions: guardsOf(file, node) })
          }
        }
        node.forEachChild(visit)
      }
      sourceFile.forEachChild(visit)
    }
    return { sites }
  })
}

function dedupeRegions(regions) {
  const seen = new Set()
  const out = []
  for (const region of regions) {
    const key = `${region.file} ${region.kind} ${region.location.start.line}:${region.location.start.column}-${region.location.end.line}:${region.location.end.column}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(region)
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------------
// Selection over an enumeration.

/** Whether `mutant` (an enumeration or report mutant: `mutator`/`mutatorName`, `location`) removes, inverts or empties `region`. */
export function selects(region, mutant) {
  const mutator = mutant.mutator ?? mutant.mutatorName
  switch (region.kind) {
    case "condition":
      return CONDITION_MUTATORS.includes(mutator) && within(mutant.location, region.location)
    case "block":
      return mutator === "BlockStatement" && sameLocation(mutant.location, region.location)
    case "case":
      return mutator === "ConditionalExpression" && sameLocation(mutant.location, region.location)
    case "logical":
      return (mutator === "LogicalOperator" || mutator === "ConditionalExpression") && sameLocation(mutant.location, region.location)
    case "arrow":
      return mutator === "ArrowFunction" && sameLocation(mutant.location, region.location)
    default:
      return false
  }
}

/**
 * The census selection: over `enumeration` (a tsl-mutation-plan/1 enumeration of the census package) and `sources`
 * (repository path => text, every census-package source at the enumerated commit), per site its selected mutant keys.
 * Returns `{ format, package, sites, mutants, failures }`: `sites` (`{ id, file, line, column, code, function, mutants }`,
 * in site order), `mutants` (R, sorted, each once), `failures` (one line per site with no selected mutant).
 */
export function selectGuardMutants({ enumeration, sources, sites = guardSites(sources).sites }) {
  if (enumeration?.format !== PLAN_FORMAT) throw new Error(`the census needs a ${PLAN_FORMAT} enumeration`)
  if (enumeration.package !== CENSUS_PACKAGE) throw new Error(`the census selects in ${CENSUS_PACKAGE}, not ${enumeration.package}`)
  const byFile = new Map(Object.entries(enumeration.files ?? {}).map(([file, slot]) => [file, slot?.mutants ?? []]))
  const union = new Set()
  const table = []
  const failures = []
  for (const site of sites) {
    const keys = new Set()
    for (const region of site.regions) for (const mutant of byFile.get(region.file) ?? []) if (selects(region, mutant)) keys.add(mutant.key)
    const mutants = [...keys].sort()
    for (const key of mutants) union.add(key)
    table.push({ id: site.id, file: site.file, line: site.line, column: site.column, code: site.code, function: site.function, mutants })
    if (mutants.length === 0) failures.push(`site ${site.id} (in ${site.function}) has no selected guard mutant: its guard is unmeasured`)
  }
  return { format: FORMAT, package: CENSUS_PACKAGE, sites: table, mutants: [...union].sort(), failures }
}

/** The census package's source paths at `commit` of `root` (git ls-tree). */
export function sourceFilesAt(root, commit) {
  return execFileSync("git", ["ls-tree", "-r", "--name-only", commit, "--", SOURCE_ROOT], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
    .split("\n")
    .filter((file) => file.endsWith(".ts") && !file.endsWith(".d.ts"))
}

/** The census package's sources at `commit`: a Map file => text, read with `readSource(commit, file)`. */
export function sourcesAt(root, commit, readSource) {
  const sources = new Map()
  for (const file of sourceFilesAt(root, commit)) {
    const text = readSource(commit, file)
    if (text !== null) sources.set(file, text)
  }
  return sources
}

// ---------------------------------------------------------------------------------------------------------------
// The verdict.

/** Whether a census outcome's mutant result is detected (the runner's rule: Killed not by flaky tests only, or a Hit-limit Timeout). */
export const isDetected = (mutant) =>
  mutant !== undefined && ((mutant.status === "Killed" && !isFlakyOnlyKill(mutant)) || (mutant.status === "Timeout" && typeof mutant.statusReason === "string" && mutant.statusReason.startsWith(HIT_LIMIT_REASON)))

/**
 * The verdict of a census: `selection` (selectGuardMutants), `results` (Map key => report mutant, killedBy as test
 * keys: normalizeReport's `mutants` values' `mutant`), `equivalents` (the keys registered equivalent and applicable at
 * the commit). Returns `{ complete, targets, detected, equivalent, survivors, sites, failures }`: complete when every
 * site has a selected mutant and every mutant of R is detected or equivalent; `sites` the per-site table with its
 * detected, equivalent and surviving keys.
 */
export function censusVerdict({ selection, results, equivalents = new Set() }) {
  const status = new Map()
  for (const key of selection.mutants) status.set(key, isDetected(results.get(key)) ? "detected" : equivalents.has(key) ? "equivalent" : "survived")
  const survivors = selection.mutants.filter((key) => status.get(key) === "survived")
  const sites = selection.sites.map((site) => ({
    id: site.id,
    code: site.code,
    function: site.function,
    mutants: site.mutants.length,
    detected: site.mutants.filter((key) => status.get(key) === "detected").length,
    equivalent: site.mutants.filter((key) => status.get(key) === "equivalent").length,
    survivors: site.mutants.filter((key) => status.get(key) === "survived"),
  }))
  const failures = [...selection.failures, ...survivors.map((key) => `guard mutant ${key} is neither detected nor a registered equivalent`)]
  return {
    complete: failures.length === 0,
    targets: selection.mutants.length,
    detected: selection.mutants.filter((key) => status.get(key) === "detected").length,
    equivalent: selection.mutants.filter((key) => status.get(key) === "equivalent").length,
    survivors,
    sites,
    failures,
  }
}

/** The keys of the register entries of `register` applicable at `commit` (an invalid register applies nothing). */
export function equivalentKeys(register, commit, readSource) {
  if (register === null || validateRegister(register).length > 0) return new Set()
  return new Set(applicableEntries(register, commit, readSource).applicable.map(entryKey))
}

/** The register at `commit` of `root`, parsed, or null when it is absent or does not parse. */
export function registerAt(readSource, commit) {
  const text = readSource(commit, REGISTER_PATH)
  if (text === null) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The record step 67 reads.

const git = (root, args, options = {}) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024, ...options }).trim()
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex")

/** The published guard-census records of the census package on the ledger, newest ledger commit first: `[{ dir, manifest }]`. */
export function censusRecords(root) {
  if (ledgerHead(root) === null) return []
  const records = []
  for (const line of git(root, ["ls-tree", "-r", "--name-only", LEDGER_REF, "--", "jobs/"]).split("\n")) {
    const match = /^(jobs\/[^/]+)\/manifest\.json$/.exec(line)
    if (match === null) continue
    let manifest
    try {
      manifest = JSON.parse(git(root, ["show", `${LEDGER_REF}:${line}`]))
    } catch {
      continue
    }
    if (manifest?.format !== JOB_RECORD_FORMAT || manifest.kind !== CENSUS_KIND || manifest.package !== CENSUS_PACKAGE || manifest.outcome !== "published") continue
    const when = Number(git(root, ["log", "-1", "--format=%ct", LEDGER_REF, "--", line]) || 0)
    records.push({ dir: match[1], manifest, when })
  }
  return records.sort((a, b) => b.when - a.when || (a.dir < b.dir ? 1 : -1))
}

/** A ledger blob as bytes. */
const ledgerBlob = (root, file) => execFileSync("git", ["show", `${LEDGER_REF}:${file}`], { cwd: root, maxBuffer: 1024 * 1024 * 1024 })

/**
 * Why the census record `{ dir, manifest }` does not show a complete census at `head`, or null when it does: its
 * blobs hash to the recorded sha256, its evidence names its commit and the census package, its census set equals the
 * selection at `head` over the evidence's enumeration (the sources at `head`), and the verdict over its report's
 * results is complete. `readSource` reads `head`'s sources and register.
 */
export function recordProblem(root, { dir, manifest }, head, readSource) {
  let report
  let evidence
  try {
    const reportBytes = ledgerBlob(root, `${dir}/report.json.gz`)
    const evidenceBytes = ledgerBlob(root, `${dir}/evidence.json.gz`)
    if (sha256(reportBytes) !== manifest.reportSha256) return `${dir}: report.json.gz does not hash to the record's reportSha256`
    if (sha256(evidenceBytes) !== manifest.evidenceSha256) return `${dir}: evidence.json.gz does not hash to the record's evidenceSha256`
    report = parseJson(gunzipSync(reportBytes))
    evidence = parseJson(gunzipSync(evidenceBytes))
  } catch (error) {
    return `${dir}: unreadable ledger blobs (${String(error?.message ?? error).split("\n")[0]})`
  }
  if (evidence?.kind !== CENSUS_KIND || evidence.commit !== manifest.commit || evidence.package !== CENSUS_PACKAGE) return `${dir}: its evidence is not the ${CENSUS_KIND} evidence of ${CENSUS_PACKAGE} at ${manifest.commit}`
  let selection
  try {
    selection = selectGuardMutants({ enumeration: evidence.enumeration, sources: sourcesAt(root, head, readSource) })
  } catch (error) {
    return `${dir}: the selection at ${head.slice(0, 12)} failed (${String(error?.message ?? error).split("\n")[0]})`
  }
  const recorded = [...(manifest.mutants ?? [])].sort()
  if (recorded.length !== selection.mutants.length || recorded.some((key, i) => key !== selection.mutants[i])) {
    const wanted = new Set(recorded)
    const missing = selection.mutants.filter((key) => !wanted.has(key))
    return `${dir}: its census set (${recorded.length} mutant(s)) is not the selection at ${head.slice(0, 12)} (${selection.mutants.length}; ${missing.length} selected mutant(s) not censused${missing.length > 0 ? `, e.g. ${missing[0]}` : ""})`
  }
  const results = new Map([...normalizeReport(report).mutants].map(([key, entry]) => [key, entry.mutant]))
  const verdict = censusVerdict({ selection, results, equivalents: equivalentKeys(registerAt(readSource, head), head, readSource) })
  if (!verdict.complete) return `${dir}: the census at ${manifest.commit.slice(0, 12)} is ${verdict.detected + verdict.equivalent}/${verdict.targets}, not 100 %: ${verdict.failures.slice(0, 3).join("; ")}${verdict.failures.length > 3 ? `; and ${verdict.failures.length - 3} more` : ""}`
  return null
}

/**
 * The front refusal-guard census at an exit or release (D-16 decision 2b, step 67): null when a published census
 * record on the ledger at HEAD's front input hash is complete (recordProblem), else why not. `options`: `versions`
 * (inputHash's), `readSource` ((commit, file) => text | null), `hash` (HEAD's front input hash, when the caller has it).
 */
export function censusProblem(root, head, options = {}) {
  const readSource = options.readSource ?? ((commit, file) => {
    try {
      return execFileSync("git", ["show", `${commit}:${file}`], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 256 * 1024 * 1024 })
    } catch {
      return null
    }
  })
  const hash = options.hash ?? inputHash(root, head, CENSUS_PACKAGE, options.versions ?? currentVersions(root))
  const records = censusRecords(root).filter(({ manifest }) => manifest.inputHash === hash)
  if (records.length === 0) return `the front refusal-guard census is missing: no published ${CENSUS_KIND} record of ${CENSUS_PACKAGE} on mutation-ledger at the input hash ${hash.slice(0, 12)} (T-P2-155; file a census job at this commit)`
  const problems = []
  for (const record of records) {
    const problem = recordProblem(root, record, head, readSource)
    if (problem === null) return null
    problems.push(problem)
  }
  return `the front refusal-guard census is not complete at the input hash ${hash.slice(0, 12)}: ${problems.join("; ")}`
}

// ---------------------------------------------------------------------------------------------------------------
// CLI.

const SELF = fileURLToPath(import.meta.url)
const ROOT = path.resolve(path.dirname(SELF), "..")
const USAGE = "usage: node scripts/mutation-guard-census.mjs (--plan <enumeration.json> | --sites) [--commit <sha>] [--root <dir>] [--json]"

/** The CLI's options; throws on an unknown or incomplete flag. */
export function parseArgs(argv) {
  const args = { json: false, sites: false }
  const valued = { "--plan": "plan", "--commit": "commit", "--root": "root" }
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i]
    if (flag === "--json") args.json = true
    else if (flag === "--sites") args.sites = true
    else if (flag in valued) {
      if (i + 1 >= argv.length) throw new Error(`${flag} needs a value`)
      args[valued[flag]] = argv[++i]
    } else throw new Error(`unknown argument "${flag}"`)
  }
  if ((args.plan === undefined) === !args.sites) throw new Error("give exactly one of --plan and --sites")
  return args
}

export function main(argv, io = { stdout: process.stdout, stderr: process.stderr }) {
  let args
  try {
    args = parseArgs(argv)
  } catch (error) {
    io.stderr.write(`mutation-guard-census: ${error.message}\n${USAGE}\n`)
    return 2
  }
  try {
    const root = args.root ?? ROOT
    const commit = git(root, ["rev-parse", "--verify", `${args.commit ?? "HEAD"}^{commit}`])
    const readSource = (at, file) => {
      try {
        return execFileSync("git", ["show", `${at}:${file}`], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 256 * 1024 * 1024 })
      } catch {
        return null
      }
    }
    const sources = sourcesAt(root, commit, readSource)
    if (args.sites) {
      const { sites } = guardSites(sources)
      if (args.json) io.stdout.write(canonicalJson({ format: FORMAT, package: CENSUS_PACKAGE, commit, sites }))
      else io.stdout.write(`${sites.map((site) => `${site.id} (${site.function}): ${site.regions.length} guard region(s)`).join("\n")}\n${sites.length} site(s)\n`)
      return 0
    }
    const enumeration = JSON.parse(readFileSync(args.plan, "utf8"))
    const selection = selectGuardMutants({ enumeration, sources })
    if (args.json) io.stdout.write(canonicalJson({ ...selection, commit }))
    else {
      for (const site of selection.sites) io.stdout.write(`${site.id} (${site.function}): ${site.mutants.length} mutant(s)\n`)
      io.stdout.write(`R: ${selection.mutants.length} mutant(s) over ${selection.sites.length} site(s); ${selection.failures.length} site(s) with no guard mutant\n`)
      for (const failure of selection.failures) io.stderr.write(`mutation-guard-census: ${failure}\n`)
    }
    return selection.failures.length === 0 ? 0 : 1
  } catch (error) {
    io.stderr.write(`mutation-guard-census: ${error.message}\n`)
    return 1
  }
}

const invoked = process.argv[1] !== undefined && path.resolve(process.argv[1]) === SELF
// Set the exit code, never process.exit(): a write to a piped stdout is asynchronous, and exiting would cut it (at
// 64 KiB, the pipe buffer) before it drains.
if (invoked) process.exitCode = main(process.argv.slice(2))
