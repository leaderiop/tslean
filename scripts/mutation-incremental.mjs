// The incremental exactness wrapper (T-P2-97, D-15 decision 7): Stryker's incremental mode reuses a result only when
// the reuse is provably exact, by one mechanical rule that code enforces and agent judgement never does.
//
// Stryker 10.1.1 locates a test only by its start position and closes its range at the next test's start
// (incremental-differ.js `closeLocations`), so an edit to a test file's prelude, a shared helper, an import, a
// `vi.mock` call, a fixture or a describe-level hook is attributed to no test, and `mutantCanBeReused` keeps the stale
// kill. The rule, from baseline B (the seed's commit) to head T:
//
//   keep        every hashed input (T-P2-96 inputHash: every tracked input path, the Node and Stryker versions) is
//               identical (a resume at an identical hash), or B..T changes only the package's `*.test.ts` files and
//               every change of each lies strictly inside the body of a single test()/it() call, found by a
//               TypeScript-AST parse of both sides (no test added, removed or renamed);
//   prune(F)    as keep, except that the test files F have a change outside a test body (prelude, helpers, imports,
//               vi.mock, fixtures, describe-level hooks, a title, an added or removed test): each loses its
//               `testFiles` entry from the seed, and every mutant one of its tests killed leaves the seed, so it re-runs;
//   cold        anything else: the seed is deleted (package or workspace `src`, test support, fixtures, vitest setup or
//               config, Stryker configs, the skip list, the register, the lockfile, a version, an added, deleted or
//               renamed test file, another package's test, an unreadable or foreign sidecar, a different mutate scope).
//
// The sidecar `.reports/tmp/stryker/<pkg>/incremental.sidecar.json` (gitignored, beside Stryker's incremental.json)
// records what the seed is valid for: { format, package, commit, inputHash, scope, versions }. prepareIncremental
// decides, applies the decision to the seed, and records head T in the sidecar BEFORE Stryker runs: from then on the
// seed file is either the decided seed or a (partial or full) report Stryker wrote at T, both valid seeds for T, so a
// run interrupted at T resumes at an identical hash. A working tree with uncommitted input changes runs cold and leaves
// no sidecar (Stryker would mutate content that no commit names). stryker.config.mjs calls it whenever
// TSL_STRYKER_INCREMENTAL=1 (so every incremental run, step 65's included, goes through it); without a valid decision
// the run is cold.
import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { API } from "typescript/unstable/sync"
import { createVirtualFileSystem } from "typescript/unstable/fs"
import { SyntaxKind } from "typescript/unstable/ast"
import { canonicalJson } from "./mutation-enumerate.mjs"
import { inputHash, isInputPath } from "./mutation-ledger.mjs"

/** The format tag of a sidecar. */
export const SIDECAR_FORMAT = "tsl-mutation-incremental/1"

/** Stryker's incremental file of a package (stryker.config.mjs `incrementalFile`) and the sidecar beside it. */
export const incrementalPath = (pkg) => `.reports/tmp/stryker/${pkg}/incremental.json`
export const sidecarPath = (pkg) => `.reports/tmp/stryker/${pkg}/incremental.sidecar.json`

/** The decisions. `testFiles` of prune are repository-relative paths, sorted. */
export const keep = (reason) => ({ kind: "keep", reason })
export const prune = (testFiles, reason) => ({ kind: "prune", testFiles: [...testFiles].sort(), reason })
export const cold = (reason) => ({ kind: "cold", reason })

/** Whether `file` is one of the package's own test files (`packages/<pkg>/**\/*.test.ts`, fixtures excluded). */
export const isPackageTest = (pkg, file) => file.startsWith(`packages/${pkg}/`) && file.endsWith(".test.ts") && !file.split("/").includes("fixtures")

/** The mutate scope as the sidecar records it: "full", or the TSL_STRYKER_MUTATE entries. */
export const scopeOf = (narrowed) => (narrowed === undefined || narrowed.length === 0 ? "full" : [...narrowed])

/** The Node and Stryker versions of a run in `root` (part of the input hash, D-15 decision 2). */
export function currentVersions(root) {
  let stryker = null
  try {
    stryker = JSON.parse(readFileSync(path.join(root, "node_modules/@stryker-mutator/core/package.json"), "utf8")).version ?? null
  } catch {
    stryker = null
  }
  return { node: process.version, stryker }
}

// ---------------------------------------------------------------------------------------------------------------
// The AST rule: where the test bodies are.

const TEST_CALLEES = new Set(["test", "it"])
const FUNCTION_KINDS = new Set([SyntaxKind.ArrowFunction, SyntaxKind.FunctionExpression])

/**
 * Whether a call's callee is a vitest test: `test`/`it`, a modifier chain on them (`it.skip`, `test.concurrent.only`)
 * or a table call (`test.each(rows)`). A test made by `test.extend(...)` under another name is not recognised, so an
 * edit to its body counts as outside every test body (conservative).
 */
function isTestCallee(node) {
  if (node.kind === SyntaxKind.Identifier) return TEST_CALLEES.has(node.text)
  if (node.kind === SyntaxKind.PropertyAccessExpression) return isTestCallee(node.expression)
  if (node.kind === SyntaxKind.CallExpression) return isTestCallee(node.expression)
  return false
}

/**
 * The test-body layout of a parsed file: the interiors (between the braces) of the block bodies of the outermost
 * test()/it() calls, in source order, and the text outside them. A call counts only with exactly one function argument
 * whose body is a block; nothing inside a test body is searched further.
 */
function layoutOf(sourceFile, text) {
  const interiors = []
  const visit = (node) => {
    if (node.kind === SyntaxKind.CallExpression && isTestCallee(node.expression)) {
      const functions = node.arguments.filter((argument) => FUNCTION_KINDS.has(argument.kind))
      if (functions.length === 1 && functions[0].body?.kind === SyntaxKind.Block) {
        const body = functions[0].body
        // The callee and the other arguments (a table, a title) stay outside text, searched no further.
        interiors.push([body.getStart(sourceFile) + 1, body.end - 1])
        return
      }
    }
    node.forEachChild(visit)
  }
  // forEachChild visits in source order, so the interiors come sorted and never overlap.
  sourceFile.forEachChild(visit)
  const outside = []
  const bodies = []
  let at = 0
  for (const [start, end] of interiors) {
    outside.push(text.slice(at, start))
    bodies.push(text.slice(start, end))
    at = end
  }
  outside.push(text.slice(at))
  return { outside, bodies }
}

/**
 * The test-body layouts of TypeScript texts, parsed together with the TypeScript 7 API over a virtual file system:
 * `{ outside, bodies, errors }` per text, `errors` the number of syntax diagnostics.
 */
export function testLayouts(texts) {
  if (texts.length === 0) return []
  const dir = "/tsl-incremental"
  const names = texts.map((_, index) => `f${index}.ts`)
  const files = { [`${dir}/tsconfig.json`]: JSON.stringify({ files: names, compilerOptions: { noLib: true, types: [] } }) }
  names.forEach((name, index) => (files[`${dir}/${name}`] = texts[index]))
  const api = new API({ cwd: dir, fs: createVirtualFileSystem(files) })
  try {
    const program = api.updateSnapshot({ openProjects: [`${dir}/tsconfig.json`] }).getProject(`${dir}/tsconfig.json`).program
    return names.map((name, index) => ({
      ...layoutOf(program.getSourceFile(`${dir}/${name}`), texts[index]),
      errors: program.getSyntacticDiagnostics(`${dir}/${name}`).length,
    }))
  } finally {
    api.close()
  }
}

/** A module-level mock call (`vi.mock(`, `vi.doMock(`, `vi.hoisted(` …): vitest may hoist it out of a test body. */
const MOCK_CALL = /\.\s*(?:mock|doMock|unmock|doUnmock|hoisted)\s*\(/

/**
 * How a test file changed between two layouts (testLayouts):
 * - "same": the texts are equal;
 * - "body": every change lies strictly inside the body of one test()/it() call: the text outside the bodies is equal
 *   on both sides, with the same number of bodies, both sides parse, and no changed body holds a mock call;
 * - "outside": anything else.
 */
export function classifyChange(before, after, layouts) {
  if (before === after) return "same"
  const [old, now] = layouts ?? testLayouts([before, after])
  if (old.errors > 0 || now.errors > 0) return "outside"
  // Equal outside pieces (one more than the bodies) mean the same tests, with only their bodies' interiors changed.
  if (JSON.stringify(old.outside) !== JSON.stringify(now.outside)) return "outside"
  for (const [index, body] of old.bodies.entries()) {
    if (body !== now.bodies[index] && (MOCK_CALL.test(body) || MOCK_CALL.test(now.bodies[index]))) return "outside"
  }
  return "body"
}

// ---------------------------------------------------------------------------------------------------------------
// The decision.

const git = (root, args) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 256 * 1024 * 1024 })

/** The input paths that differ between two commits: `{ status, file }`, renames split into a deletion and an addition. */
function changedInputs(root, base, head) {
  const fields = git(root, ["diff", "--name-status", "-z", "--no-renames", base, head, "--"]).split("\0")
  const changes = []
  for (let i = 0; i + 1 < fields.length; i += 2) changes.push({ status: fields[i], file: fields[i + 1] })
  return changes.filter(({ file }) => isInputPath(file))
}

const showAt = (root, commit, file) => git(root, ["show", `${commit}:${file}`])

/** Whether a sidecar is well-formed: the format tag, a package, a commit, an input hash, a scope. */
function sidecarProblem(sidecar, pkg) {
  if (sidecar === null || typeof sidecar !== "object") return "no sidecar records the seed's commit"
  if (sidecar.format !== SIDECAR_FORMAT) return `the sidecar is not a ${SIDECAR_FORMAT} record`
  if (sidecar.package !== pkg) return `the sidecar is of package "${sidecar.package}", not "${pkg}"`
  if (typeof sidecar.commit !== "string" || !/^[0-9a-f]{40}$/.test(sidecar.commit)) return "the sidecar names no commit"
  if (typeof sidecar.inputHash !== "string" || sidecar.inputHash === "") return "the sidecar records no input hash"
  if (sidecar.scope !== "full" && !(Array.isArray(sidecar.scope) && sidecar.scope.every((entry) => typeof entry === "string"))) return "the sidecar records no mutate scope"
  return null
}

/**
 * The reuse decision from baseline `base` (the sidecar: { format, package, commit, inputHash, scope }) to head `head`
 * ({ commit, scope }), for package `pkg` in the git repository `root`, at the Node and Stryker `versions` of the run:
 * keep, prune(testFiles) or cold (see the header). Throws only on a failure to read `head`; the caller runs cold.
 */
export function decideReuse(base, head, { root, pkg, versions }) {
  const problem = sidecarProblem(base, pkg)
  if (problem !== null) return cold(problem)
  if (canonicalJson(base.scope) !== canonicalJson(head.scope)) {
    return cold(`the seed's mutate scope ${JSON.stringify(base.scope)} is not this run's ${JSON.stringify(head.scope)}`)
  }
  if (inputHash(root, head.commit, pkg, versions) === base.inputHash) return keep(`the input hash at ${head.commit} equals the seed's (${base.commit})`)
  let recorded
  try {
    recorded = inputHash(root, base.commit, pkg, versions)
  } catch {
    return cold(`the seed's commit ${base.commit} is not in this repository`)
  }
  if (recorded !== base.inputHash) return cold(`the seed's input hash is not ${base.commit}'s at Node ${versions?.node} and Stryker ${versions?.stryker} (a version changed)`)
  const pruned = []
  const modified = []
  for (const { status, file } of changedInputs(root, base.commit, head.commit)) {
    if (!isPackageTest(pkg, file)) return cold(`${file} changed (${status}); only the package's *.test.ts files may change`)
    if (status !== "M") return cold(`test file ${file} was ${status === "A" ? "added" : status === "D" ? "deleted" : `changed (${status})`}`)
    modified.push(file)
  }
  // An equal text is a mode-only change ("same"); the others are parsed together, in one TypeScript API session.
  const edited = modified
    .map((file) => ({ file, before: showAt(root, base.commit, file), after: showAt(root, head.commit, file) }))
    .filter(({ before, after }) => before !== after)
  const layouts = testLayouts(edited.flatMap(({ before, after }) => [before, after]))
  for (const [index, { file, before, after }] of edited.entries()) {
    if (classifyChange(before, after, [layouts[2 * index], layouts[2 * index + 1]]) === "outside") pruned.push(file)
  }
  if (pruned.length === 0) return keep(`${base.commit}..${head.commit} changes only test bodies (${modified.length} test file(s))`)
  return prune(pruned, `${pruned.length} test file(s) changed outside a test body`)
}

// ---------------------------------------------------------------------------------------------------------------
// Applying a decision.

/**
 * The seed (a mutation-testing-report-schema report, Stryker's incremental file) without the test files `testFiles`:
 * their `testFiles` entries leave, and so does every mutant whose `killedBy` names one of their tests, so Stryker
 * re-runs it. Returns `{ seed, tests, mutants }` (the counts removed). Paths are matched repository-relative.
 */
export function pruneSeed(seed, testFiles, root) {
  const drop = new Set(testFiles)
  const relative = (file) => (path.isAbsolute(file) && root !== undefined ? path.relative(root, file).split(path.sep).join("/") : file)
  const testIds = new Set()
  const keptTestFiles = {}
  for (const [file, entry] of Object.entries(seed.testFiles ?? {})) {
    if (drop.has(relative(file))) for (const test of entry?.tests ?? []) testIds.add(test.id)
    else keptTestFiles[file] = entry
  }
  let mutants = 0
  const files = {}
  for (const [file, entry] of Object.entries(seed.files ?? {})) {
    const kept = (entry?.mutants ?? []).filter((mutant) => !(mutant.killedBy ?? []).some((id) => testIds.has(id)))
    mutants += (entry?.mutants ?? []).length - kept.length
    files[file] = { ...entry, mutants: kept }
  }
  return { seed: { ...seed, files, testFiles: keptTestFiles }, tests: testIds.size, mutants }
}

/** The input paths with uncommitted changes in the working tree of `root` (untracked files included). */
export function dirtyInputs(root) {
  const fields = git(root, ["status", "--porcelain=v1", "-z", "--untracked-files=all", "--no-renames"]).split("\0")
  return fields.filter((field) => field.length > 3).map((field) => field.slice(3)).filter((file) => isInputPath(file))
}

const readJson = (file) => {
  try {
    return JSON.parse(readFileSync(file, "utf8"))
  } catch {
    return null
  }
}

/**
 * The wrapper: before an incremental Stryker run of `pkg` in `root` at mutate scope `scope` (scopeOf), decide reuse
 * from the sidecar's commit to HEAD, apply it to the seed (keep it, prune it, or delete it), and record HEAD in the
 * sidecar. Any failure (no seed, no sidecar, a dirty tree, an error) runs cold, and an error or a dirty tree leaves no
 * sidecar. Returns the decision; `log` gets one line. `decide` is decideReuse (a test may pass another).
 */
export function prepareIncremental({ root, pkg, scope = "full", versions = currentVersions(root), log = (line) => console.error(line), decide = decideReuse }) {
  const seedFile = path.join(root, incrementalPath(pkg))
  const sidecarFile = path.join(root, sidecarPath(pkg))
  let decision
  let head = null
  try {
    head = git(root, ["rev-parse", "HEAD"]).trim()
    const dirty = dirtyInputs(root)
    if (dirty.length > 0) {
      // Stryker would mutate content no commit names: run cold and record no commit for the seed it writes.
      decision = cold(`the working tree has uncommitted input changes (${dirty.slice(0, 3).join(", ")}${dirty.length > 3 ? ", …" : ""})`)
      head = null
    } else if (!existsSync(seedFile)) decision = cold("no seed (incremental.json) exists")
    else decision = decide(readJson(sidecarFile), { commit: head, scope }, { root, pkg, versions })
  } catch (error) {
    decision = cold(`no valid decision (${error.message.split("\n")[0]})`)
    head = null
  }
  if (decision.kind === "prune") {
    try {
      const { seed, tests, mutants } = pruneSeed(JSON.parse(readFileSync(seedFile, "utf8")), decision.testFiles, root)
      writeFileSync(seedFile, JSON.stringify(seed))
      decision = { ...decision, reason: `${decision.reason}; removed ${tests} test(s) and ${mutants} mutant(s) they killed from the seed` }
    } catch (error) {
      decision = cold(`the seed could not be pruned (${error.message.split("\n")[0]})`)
    }
  }
  if (decision.kind === "cold") rmSync(seedFile, { force: true })
  rmSync(sidecarFile, { force: true })
  if (head !== null) {
    try {
      const sidecar = { format: SIDECAR_FORMAT, package: pkg, commit: head, inputHash: inputHash(root, head, pkg, versions), scope, versions }
      mkdirSync(path.dirname(sidecarFile), { recursive: true })
      writeFileSync(sidecarFile, `${JSON.stringify(sidecar, null, 2)}\n`)
    } catch (error) {
      // Without a sidecar the next run is cold; this one must not reuse a seed the sidecar cannot vouch for.
      rmSync(seedFile, { force: true })
      decision = cold(`the sidecar could not be written (${error.message.split("\n")[0]})`)
    }
  }
  log(`mutation-incremental: ${pkg}: ${decision.kind}${decision.kind === "prune" ? ` ${decision.testFiles.join(", ")}` : ""}: ${decision.reason}`)
  return decision
}

/**
 * Stryker's `incremental` option for a run of `pkg` (stryker.config.mjs): false unless `env.TSL_STRYKER_INCREMENTAL`
 * is "1"; then the wrapper prepares the seed (prepareIncremental) and the run is incremental over what it left, which
 * is no seed at all after a cold decision.
 */
export function incrementalOption({ env = process.env, root, pkg, narrowed, prepare = prepareIncremental }) {
  if (env.TSL_STRYKER_INCREMENTAL !== "1") return false
  prepare({ root, pkg, scope: scopeOf(narrowed) })
  return true
}
