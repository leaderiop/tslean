#!/usr/bin/env node
// The committed equivalence register (T-P2-109, D-15 decision 10): `.plan/mutation-equivalents.json` holds the only
// equivalent mutants any mutation score may honour.
//
//   node scripts/mutation-equivalents.mjs --check [--root <dir>]
//   node scripts/mutation-equivalents.mjs --pin '<key json>' [--commit <sha>] [--root <dir>]
//
// An entry is `{ key: { file, mutator, location, replacement }, commit, enclosingSourceSha256, reason, reviewedBy }`:
// the mutant key (the fields of mutantKey, scripts/mutation-enumerate.mjs; `location` is the 1-based, end-exclusive
// location of the mutation-testing report schema, as Stryker reports it at the scored commit), the commit the entry was
// reviewed at, the sha256 of the exact source text of the mutant's enclosing function at that commit, why the mutant
// is equivalent, and who reviewed it under PROTOCOL §9. Entries are added only through §9 review: the reviewer checks
// the reason against the source. A handoff-only equivalent never adjusts a score.
//
// An entry applies at a commit C only while the enclosing function's source at C hashes to the pinned value
// (`applicable`); otherwise it is void, and the mutant counts as undetected again. The enclosing function is found by
// a TypeScript-AST parse at C: the innermost function-like node (function, arrow, method, constructor, accessor, class
// static block) that strictly contains the mutant's range. A mutant with no enclosing function (module-level code, or
// a mutant that is a whole top-level function) takes the whole file as its unit, so any edit to the file voids it.
//
// More than 2 % registered equivalents in a package is an error that stops the work for an owner decision
// (PROTOCOL §10; `shareFailure`). `// Stryker disable` comments stay forbidden without an owner decision.
//
// Consumers: step 65 (scripts/check-steps/65-mutation.mjs) validates the register in every mode and passes only the
// entries applicable at HEAD to fullDenominatorScore (stryker.config.gate.mjs); the T-P2-96 ledger verifier reads it the
// same way when it lands.
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { API } from "typescript/unstable/sync"
import { createVirtualFileSystem } from "typescript/unstable/fs"
import { SyntaxKind } from "typescript/unstable/ast"
import { canonicalJson, mutantKey } from "./mutation-enumerate.mjs"

/** The register's path from the repository root. */
export const REGISTER_PATH = ".plan/mutation-equivalents.json"

/** The largest share of a package's mutants the register may declare equivalent (D-15 decision 10). */
export const MAX_EQUIVALENT_SHARE = 0.02

const ENTRY_FIELDS = ["commit", "enclosingSourceSha256", "key", "reason", "reviewedBy"]
const KEY_FIELDS = ["file", "location", "mutator", "replacement"]
const SOURCE_FILE = /^packages\/[a-z][a-z0-9-]*\/src\/.+\.tsx?$/

/** The mutant key of a register entry, spelled as mutantKey spells a report's mutant. */
export function entryKey(entry) {
  const { file, mutator, location, replacement } = entry.key
  return mutantKey(file, { location, mutatorName: mutator, replacement })
}

/** The measured package an entry's file belongs to (`packages/<pkg>/src/…`). */
export const packageOf = (file) => file.split("/")[1]

const sameFields = (value, fields) =>
  value !== null && typeof value === "object" && !Array.isArray(value) && JSON.stringify(Object.keys(value).sort()) === JSON.stringify(fields)
const nonEmpty = (value) => typeof value === "string" && value.trim() !== ""
const position = (pos) => sameFields(pos, ["column", "line"]) && Number.isInteger(pos.line) && Number.isInteger(pos.column) && pos.line >= 1 && pos.column >= 1
const validLocation = (loc) =>
  sameFields(loc, ["end", "start"]) &&
  position(loc.start) &&
  position(loc.end) &&
  (loc.start.line < loc.end.line || (loc.start.line === loc.end.line && loc.start.column < loc.end.column))

/** Every schema reason one entry is invalid (empty when valid). */
function entryFailures(entry, index) {
  if (!sameFields(entry, ENTRY_FIELDS)) return [`entry ${index} must have exactly the fields ${ENTRY_FIELDS.join(", ")}`]
  const failures = []
  const { key } = entry
  if (!sameFields(key, KEY_FIELDS)) failures.push(`entry ${index}: key must have exactly the fields ${KEY_FIELDS.join(", ")}`)
  else {
    if (typeof key.file !== "string" || !SOURCE_FILE.test(key.file) || key.file.endsWith(".d.ts")) {
      failures.push(`entry ${index}: key.file must be a TypeScript source of a package (packages/<pkg>/src/….ts)`)
    }
    if (!nonEmpty(key.mutator)) failures.push(`entry ${index}: key.mutator must be a non-empty string`)
    if (typeof key.replacement !== "string") failures.push(`entry ${index}: key.replacement must be a string`)
    if (!validLocation(key.location)) failures.push(`entry ${index}: key.location must be { start, end } with 1-based integer line and column, start before end`)
  }
  if (typeof entry.commit !== "string" || !/^[0-9a-f]{40}$/.test(entry.commit)) failures.push(`entry ${index}: commit must be a full 40-hex commit sha`)
  if (typeof entry.enclosingSourceSha256 !== "string" || !/^[0-9a-f]{64}$/.test(entry.enclosingSourceSha256)) {
    failures.push(`entry ${index}: enclosingSourceSha256 must be 64 lowercase hex digits`)
  }
  if (!nonEmpty(entry.reason)) failures.push(`entry ${index}: reason must be a non-empty string`)
  if (!nonEmpty(entry.reviewedBy)) failures.push(`entry ${index}: reviewedBy must be a non-empty string`)
  return failures
}

/**
 * Every reason a parsed register is invalid (empty when valid): its shape (`{ entries: [...] }` and nothing else),
 * each entry's schema, duplicate mutant keys, and canonical order (entries sorted by mutant key).
 */
export function validateRegister(register) {
  if (!sameFields(register, ["entries"]) || !Array.isArray(register.entries)) return ["the register is not an object with exactly one field, entries (an array)"]
  const failures = register.entries.flatMap(entryFailures)
  if (failures.length > 0) return failures
  const keys = register.entries.map(entryKey)
  const first = new Map()
  for (const [index, key] of keys.entries()) {
    if (first.has(key)) failures.push(`entry ${index} repeats the key of entry ${first.get(key)} (${key})`)
    else first.set(key, index)
  }
  if (failures.length === 0 && keys.some((key, index) => index > 0 && keys[index - 1] > key)) failures.push("the entries are not in canonical order (sorted by mutant key)")
  return failures
}

/** Reads `<root>/.plan/mutation-equivalents.json`: `{ register }`, or `{ failures }` when it is missing or invalid. */
export function readRegister(root) {
  const file = path.join(root, REGISTER_PATH)
  if (!existsSync(file)) return { failures: [`${REGISTER_PATH} is missing`] }
  const text = readFileSync(file, "utf8")
  let register
  try {
    register = JSON.parse(text)
  } catch (error) {
    return { failures: [`${REGISTER_PATH} does not parse: ${error.message}`] }
  }
  const failures = validateRegister(register)
  if (failures.length > 0) return { failures }
  if (text !== canonicalJson(register)) return { failures: [`${REGISTER_PATH} is not canonical JSON (sorted keys, two-space indent, trailing newline)`] }
  return { register }
}

/** `git show <commit>:<file>` in `root`, or null when the commit or the file does not exist. */
export const gitSource = (root) => (commit, file) => {
  try {
    return execFileSync("git", ["show", `${commit}:${file}`], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024 })
  } catch {
    return null
  }
}

/** The 0-based offsets of the line starts of `text`, with the line terminators of Babel and TypeScript. */
function lineStarts(text) {
  const starts = [0]
  for (const match of text.matchAll(/\r\n?|\n|\u2028|\u2029/g)) starts.push(match.index + match[0].length)
  return starts
}

/** A 1-based report position as a 0-based offset into `text`, or null when it is outside its line. */
function offsetOf(text, starts, pos) {
  const start = starts[pos.line - 1]
  if (start === undefined) return null
  const lineEnd = pos.line < starts.length ? starts[pos.line] : text.length
  const offset = start + pos.column - 1
  return offset <= lineEnd ? offset : null
}

/** Parses one TypeScript file with the TypeScript 7 API over a virtual file system; `use(sourceFile)`. */
function withSourceFile(text, file, use) {
  const name = `/tsl-equivalents/${path.posix.basename(file)}`
  const fs = createVirtualFileSystem({ "/tsl-equivalents/tsconfig.json": JSON.stringify({ files: [path.posix.basename(file)], compilerOptions: { noLib: true, types: [] } }), [name]: text })
  const api = new API({ cwd: "/tsl-equivalents", fs })
  try {
    const project = api.updateSnapshot({ openProjects: ["/tsl-equivalents/tsconfig.json"] }).getProject("/tsl-equivalents/tsconfig.json")
    return use(project.program.getSourceFile(name))
  } finally {
    api.close()
  }
}

const FUNCTION_KINDS = new Set(["FunctionDeclaration", "FunctionExpression", "ArrowFunction", "MethodDeclaration", "Constructor", "GetAccessor", "SetAccessor", "ClassStaticBlockDeclaration"].map((kind) => SyntaxKind[kind]))

/**
 * The exact source text of the mutant's enclosing unit in `text` (the content of `file`): the innermost function-like
 * node strictly containing the location (from its first token to its end, leading comments excluded), or the whole
 * text when none does. Null when the location is not inside the text.
 */
export function enclosingSource(text, location, file) {
  const starts = lineStarts(text)
  const start = offsetOf(text, starts, location.start)
  const end = offsetOf(text, starts, location.end)
  if (start === null || end === null || end < start) return null
  return withSourceFile(text, file, (sourceFile) => {
    let unit = null
    const visit = (node) => {
      const nodeStart = node.getStart(sourceFile)
      if (nodeStart > start || node.end < end) return
      if (FUNCTION_KINDS.has(node.kind) && !(nodeStart === start && node.end === end)) unit = [nodeStart, node.end]
      node.forEachChild(visit)
    }
    sourceFile.forEachChild(visit)
    return unit === null ? text : text.slice(unit[0], unit[1])
  })
}

const sha256 = (text) => createHash("sha256").update(text, "utf8").digest("hex")

/**
 * The value an entry with this key pins at `commit`: the sha256 of the enclosing source (enclosingSource) of the file
 * as `readSource(commit, file)` returns it, or null when the file or the location does not exist there.
 */
export function pin(readSource, commit, key) {
  const text = readSource(commit, key.file)
  if (text === null) return null
  const unit = enclosingSource(text, key.location, key.file)
  return unit === null ? null : sha256(unit)
}

/** Why an entry is void at C, or null when it applies (the enclosing source at C hashes to its pinned value). */
function voidReason(entry, commit, readSource) {
  const value = pin(readSource, commit, entry.key)
  if (value === null) return `${entry.key.file} or the mutant's location does not exist at ${commit}`
  if (value !== entry.enclosingSourceSha256) return `the enclosing source of ${entry.key.file} at ${commit} no longer hashes to the pinned value`
  return null
}

/** Whether a register entry applies at commit C: the enclosing function's source at C hashes to the pinned value. */
export function applicable(entry, commit, readSource) {
  return (voidReason(entry, commit, readSource)) === null
}

/** The entries of a register that apply at C, and the void ones with the reason (`{ key, reason }`). */
export function applicableEntries(register, commit, readSource) {
  const result = { applicable: [], void: [] }
  for (const entry of register.entries) {
    const reason = voidReason(entry, commit, readSource)
    if (reason === null) result.applicable.push(entry)
    else result.void.push({ key: entryKey(entry), reason })
  }
  return result
}

/**
 * Every reason the committed register in `root` is unusable: readRegister's failures, then every entry that does not
 * hash to its pinned value at its own commit (a wrong pin, or a commit that does not exist).
 */
export function registerFailures(root, readSource = gitSource(root)) {
  const { register, failures } = readRegister(root)
  if (failures !== undefined) return failures
  const pinned = []
  for (const [index, entry] of register.entries.entries()) {
    if (!(applicable(entry, entry.commit, readSource))) pinned.push(`entry ${index} (${entryKey(entry)}) does not hash to its pinned value at its own commit ${entry.commit}`)
  }
  return pinned
}

/**
 * The §10 stop for a package whose registered equivalents exceed MAX_EQUIVALENT_SHARE of its `population` (every
 * mutant of the package's scored run, equivalents included), or null within the limit.
 */
export function shareFailure(pkg, equivalents, population) {
  if (population === 0 || equivalents / population <= MAX_EQUIVALENT_SHARE) return null
  return `${pkg} has ${equivalents} registered equivalent mutant(s) of ${population} (${((equivalents / population) * 100).toFixed(2)} %), above the ${MAX_EQUIVALENT_SHARE * 100} % limit (D-15 decision 10): STOP and escalate for an owner decision (PROTOCOL §10); do not add entries, and do not cite this score`
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

/** The CLI: `--check` validates the committed register; `--pin <key json> [--commit <sha>]` prints the value to pin.
 * @param {readonly string[]} argv @param {import("./mutation-enumerate.mjs").Io} [io] */
export function main(argv, io = { stdout: process.stdout, stderr: process.stderr }) {
  let root = ROOT
  let mode
  let key
  let commit = "HEAD"
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === "--check") mode = "check"
    else if (arg === "--pin") (mode = "pin"), (key = argv[++i])
    else if (arg === "--commit") commit = argv[++i]
    else if (arg === "--root") root = argv[++i]
    else mode = "usage"
  }
  if (mode === "check") {
    const failures = registerFailures(root)
    for (const failure of failures) io.stderr.write(`mutation-equivalents: ${failure}\n`)
    if (failures.length > 0) return 1
    io.stdout.write(`${REGISTER_PATH}: ${readRegister(root).register.entries.length} entries, valid\n`)
    return 0
  }
  if (mode === "pin" && key !== undefined && commit !== undefined) {
    let parsed
    try {
      parsed = JSON.parse(key)
    } catch (error) {
      io.stderr.write(`mutation-equivalents: --pin needs a key as JSON (${error.message})\n`)
      return 2
    }
    const value = pin(gitSource(root), commit, parsed)
    if (value === null) {
      io.stderr.write(`mutation-equivalents: ${parsed.file} or the mutant's location does not exist at ${commit}\n`)
      return 1
    }
    io.stdout.write(`${value}\n`)
    return 0
  }
  io.stderr.write("usage: node scripts/mutation-equivalents.mjs --check | --pin '<key json>' [--commit <sha>] [--root <dir>]\n")
  return 2
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2))
}
