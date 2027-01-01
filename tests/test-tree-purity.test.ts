import { createHash } from "node:crypto"
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { withMutatedFixture } from "../features/step-definitions/PaymentFixture.ts"
import { specsFixture } from "../packages/front/test/support/specs-fixture.ts"
import { PERMISSION_KEY_DIFF_TEST, PERMISSION_KEY_FIXTURE, withMutatedPermissionKey } from "../scripts/lib/permission-key-copy.mjs"

/**
 * T-TRK-04 / T-TRK-07. No test writes, even transiently, inside the trees that other tests or whole-tree
 * walkers read (packages/**, scripts/**, tests/**, and the BDD trees fixtures/** and features/**): a walker such
 * as front-hygiene's "the committed tree passes" would otherwise list a scratch file and find it gone (ENOENT),
 * and `sourcemap.test.ts` reads fixtures/apps/payment-service.ts as its TypeScript source, so a step that
 * rewrote that file in place (S04/S05 did) made it see mutated text (`span says 76:34 but offset 2596 is 76:13`).
 *
 *  1. Dynamic (load-bearing): the walked trees are byte-identical before, inside and after `specsFixture`
 *     (the helper that used to write `__specs_<fn>.ts` and rewrite the fixture tsconfig in place), and
 *     fixtures/** and features/** are byte-identical before, inside and after `withMutatedFixture` (S04/S05's
 *     mutate -> check path), including when the callback throws.
 *  2. Static tripwire (over-approximation): no write-class call in a test-side file (tests/, packages/<pkg>/test,
 *     features/) names a repository-relative path. The allow-list below is empty and stays empty.
 *
 * T-TRK-08 extends the class to the scripts: scripts/mutation-demo.mjs used to rewrite
 * fixtures/apps/permission-key.ts in place (restored in `finally`), a race with the differential test,
 * check-source-maps and run-check, and a corrupted tree after a crash. Now (a) the dynamic half covers
 * scripts/lib/permission-key-copy.mjs (the demo's mutate seam; scripts/check-mutation-demo-copy.mjs, run
 * by check-step 87, polls the repository fixture while the whole demo runs), and (b) the static tripwire also walks
 * scripts/**\/*.mjs and spec/scripts/** with an explicit ALLOWED list of generators (path + reason + the `--check`
 * mode that keeps them honest).
 */

const REPO = decodeURIComponent(new URL("..", import.meta.url).pathname.replace(/\/$/, ""))
const WALKED = ["packages", "scripts", "tests"] as const
/** The BDD trees: scenario step definitions (features/) and the fixtures they and unit tests read (fixtures/). */
const BDD_TREES = ["fixtures", "features"] as const
const SKIPPED_DIRS = new Set(["node_modules", ".lake", "dist", ".git"])

function* filesBelow(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIPPED_DIRS.has(entry.name)) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) yield* filesBelow(full)
    else if (entry.isFile()) yield full
  }
}

/** Sorted `path size sha256` lines for every file under the given top-level trees. */
function snapshot(tops: readonly string[] = WALKED): readonly string[] {
  const lines: string[] = []
  for (const top of tops) {
    for (const file of filesBelow(path.join(REPO, top))) {
      const bytes = readFileSync(file)
      const digest = createHash("sha256").update(bytes).digest("hex")
      lines.push(`${path.relative(REPO, file)} ${statSync(file).size} ${digest}`)
    }
  }
  return lines.sort()
}

describe("the walked trees are never written by specsFixture (dynamic)", () => {
  it("identical before, inside and after a call", async () => {
    const before = snapshot()
    let inside: readonly string[] = []
    await specsFixture("specWithCall", () => {
      inside = snapshot()
    })
    expect(inside).toEqual(before)
    expect(snapshot()).toEqual(before)
  })

  it("identical inside and after a call whose callback throws", async () => {
    const before = snapshot()
    let inside: readonly string[] = []
    await expect(
      specsFixture("specWithCall", () => {
        inside = snapshot()
        throw new Error("boom")
      }),
    ).rejects.toThrow("boom")
    expect(inside).toEqual(before)
    expect(snapshot()).toEqual(before)
  })
})

describe("fixtures/** and features/** are never written by the S04/S05 mutate -> check path (dynamic)", () => {
  const PAYMENT_FIXTURE = "fixtures/apps/payment-service.ts"
  const probe = (original: string): string => `${original}\n// T-TRK-07 purity probe\n`

  it("the snapshot is not vacuous: it lists the payment fixture and a step definition", () => {
    const listed = snapshot(BDD_TREES).map((line) => line.split(" ")[0])
    expect(listed).toContain(PAYMENT_FIXTURE)
    expect(listed).toContain("features/step-definitions/PaymentSteps.ts")
    expect(listed.some((file) => file!.startsWith("fixtures/golden/"))).toBe(true)
  })

  it("identical before, inside and after a call; the mutated file lives outside the repository", () => {
    const before = snapshot(BDD_TREES)
    let inside: readonly string[] = []
    let mutatedPath = ""
    let mutatedText = ""
    let mutatedReal = ""
    const result = withMutatedFixture(probe, (p) => {
      inside = snapshot(BDD_TREES)
      mutatedPath = p
      mutatedReal = realpathSync(p)
      mutatedText = readFileSync(p, "utf8")
      return "ran"
    })
    expect(result).toBe("ran")
    expect(mutatedText).toBe(probe(readFileSync(path.join(REPO, PAYMENT_FIXTURE), "utf8")))
    expect(path.isAbsolute(mutatedPath)).toBe(true)
    // Outside every tracked tree: under the OS temp root (agents point TMPDIR at <worktree>/.tmp, which is untracked and unwalked).
    expect(mutatedReal.startsWith(realpathSync(tmpdir()) + path.sep)).toBe(true)
    for (const tree of [...WALKED, ...BDD_TREES]) expect(path.relative(path.join(REPO, tree), mutatedPath).startsWith("..")).toBe(true)
    expect(inside).toEqual(before)
    expect(snapshot(BDD_TREES)).toEqual(before)
    expect(existsSync(path.dirname(mutatedPath))).toBe(false)
  })

  it("identical inside and after a call whose callback throws, and the scratch copy is removed", () => {
    const before = snapshot(BDD_TREES)
    let inside: readonly string[] = []
    let mutatedPath = ""
    expect(() =>
      withMutatedFixture(probe, (p) => {
        inside = snapshot(BDD_TREES)
        mutatedPath = p
        throw new Error("boom")
      }),
    ).toThrow("boom")
    expect(inside).toEqual(before)
    expect(snapshot(BDD_TREES)).toEqual(before)
    expect(mutatedPath).not.toBe("")
    expect(existsSync(path.dirname(mutatedPath))).toBe(false)
  })

  it("each call gets a fresh scratch directory", () => {
    const seen = new Set<string>()
    for (let i = 0; i < 3; i++) withMutatedFixture(probe, (p) => void seen.add(path.dirname(p)))
    expect(seen.size).toBe(3)
  })
})

// Built from pieces so that this file does not match its own rule.
const REPO_PREFIXES = [...WALKED, ...BDD_TREES, "spec"].map((dir) => `${dir}/`)
/** A bare directory name (no trailing slash) is a repository-relative path too: `const D = "fixtures"; join(D, "apps")` (T-TRK-08, S3). */
const REPO_DIRS = [...WALKED, ...BDD_TREES, "spec"]
/** Identifiers that hold the repository root by name: a scratch dir made under one of them is inside the worktree. */
const REPO_ROOT_NAMES = ["REPO_ROOT", "REPO"]
const WRITE_CALLS = ["writeFileSync", "writeFile", "mkdirSync", "mkdir", "mkdtempSync", "mkdtemp", "rmSync", "rm", "unlinkSync", "renameSync", "copyFileSync", "cpSync", "symlinkSync", "appendFileSync", "createWriteStream"]
const WRITE_CALL_OPEN = new RegExp(`\\b(${WRITE_CALLS.join("|")})\\(`, "g")

/** Allow-list of `<file>:<line>` for a write the tripwire flags but that is safe. Empty on purpose. */
const ALLOWED: readonly string[] = []

const IDENT = "[\\w$]+"

/** The scanned file's own directory: `import.meta.dirname`, `__dirname`, `[path.]dirname(fileURLToPath(import.meta.url))`. */
const OWN_DIRECTORY = /^(?:import\.meta\.dirname|__dirname|(?:\w+\.)?dirname\(\s*(?:\w+\.)?fileURLToPath\(\s*import\.meta\.url\s*\)\s*\))$/
/** `new URL("<relative>", import.meta.url)`: the file's directory joined with the relative path of its first argument. */
const OWN_URL = /\bnew URL\(\s*(["'`][^"'`]*["'`])\s*,\s*import\.meta\.url\s*\)/

/** The segments of a plain relative string literal (`".."`, `"../../.."`, `"./"`, `"../.tmp"`), else undefined (absolute, interpolated, not a literal). */
function literalSegments(literal: string): readonly string[] | undefined {
  const body = /^(["'`])([^"'`]*)\1$/.exec(literal.trim())?.[2]
  if (body === undefined || body.startsWith("/") || body.includes("${")) return undefined
  return body.split("/").filter((segment) => segment !== "" && segment !== ".")
}

/**
 * The path of `expression` relative to the scanned file's own directory, as segments (`["..", "..", ".."]`), when it is
 * that directory joined with literal relative segments only; else undefined. `known` maps the names already resolved.
 */
function segmentsFromOwnDirectory(expression: string, known: ReadonlyMap<string, readonly string[]>): readonly string[] | undefined {
  const text = expression.trim()
  if (OWN_DIRECTORY.test(text)) return []
  if (known.has(text)) return known.get(text)
  const url = OWN_URL.exec(text)
  // `new URL("..", import.meta.url)`, also wrapped (`fileURLToPath(…)`, `.pathname`, `decodeURIComponent(…)`), but not joined onward.
  if (url !== null) return /\b(?:join|resolve)\(/.test(text.replace(url[0], "")) ? undefined : literalSegments(url[1]!)
  const call = /^(?:\w+\.)?(?:resolve|join)\(/.exec(text)
  if (call === null || !text.endsWith(")")) return undefined
  const args = callArguments(text, call[0].length)
  // the call must span the whole expression (`resolve(a, "..").replace(…)` is not a directory)
  if (args.join(",").length !== text.length - call[0].length - 1) return undefined
  const base = args[0] === undefined ? undefined : segmentsFromOwnDirectory(args[0], known)
  if (base === undefined) return undefined
  const segments = [...base]
  for (const arg of args.slice(1)) {
    const more = literalSegments(arg)
    if (more === undefined) return undefined
    segments.push(...more)
  }
  return segments
}

/**
 * T-P5-20: the repository root is also known by its value, whatever the identifier holding it. A binding whose value is
 * the scanned file's own directory joined with literal relative segments (`path.resolve(path.dirname(fileURLToPath(
 * import.meta.url)), "../../..")`, `resolve(import.meta.dirname, "..", "..")`, `new URL("..", import.meta.url)` with its
 * `fileURLToPath`, `.pathname` and `decodeURIComponent` wrappers, or an alias of one) names a place fixed by the file's
 * location `file` (repository-relative); when the segments lead to the root, the name is a root name like REPO. Without
 * `file` (the detector self-tests) a binding of `..` segments only is taken for the root. A name also bound to a
 * temp-rooted value in the same file is ambiguous and is not tracked, as for the constants. A binding that leads
 * below the root (`resolve(import.meta.dirname, "fixtures")`) is not tracked: the tripwire is not scope-aware, and on
 * the tree of 2026-12-18 the only two hits it would add are a reused name (`root`, rebound to a temp dir in another
 * test of project-outside-root.test.ts) and mutation-catalogue.test.ts's env-gated golden update (accepted gap).
 */
function repositoryRootNames(source: string, file?: string): readonly string[] {
  const resolved = new Map<string, readonly string[]>()
  const bindings = [...source.matchAll(/\b(?:const|let|var)\s+(\w+)\s*(?::\s*[\w<>[\]| ]+)?=\s*([^\n]*?)\s*;?\s*$/gm)].map((match) => ({ name: match[1]!, value: match[2]! }))
  for (let changed = true; changed; ) {
    changed = false
    for (const { name, value } of bindings) {
      if (resolved.has(name)) continue
      const found = segmentsFromOwnDirectory(value, resolved)
      if (found !== undefined) { resolved.set(name, found); changed = true }
    }
  }
  for (const match of source.matchAll(/\b(\w+)\s*=\s*[^\n]*\b(?:tmpdir|mkdtempSync|mkdtemp)\b/g)) resolved.delete(match[1]!)
  const roots = new Set<string>(REPO_ROOT_NAMES)
  for (const [name, segments] of resolved) {
    const atRoot = file === undefined ? segments.every((segment) => segment === "..") : path.posix.normalize(path.posix.join(path.posix.dirname(file.split(path.sep).join("/")), ...segments)) === "."
    if (atRoot) roots.add(name)
  }
  return [...roots]
}

const isRepositoryLiteral = (text: string): boolean => REPO_PREFIXES.some((prefix) => text.startsWith(prefix)) || REPO_DIRS.includes(text)

/**
 * Names of constants that hold a repository-relative path: declared in `source` as a string literal with a
 * repository prefix (or a bare repository directory name: S3), as `path.join/resolve(<a repository path>, ...)`
 * (S2), or as an alias of a known constant or of a repository root name (S1: `const FIX_ALIAS = PAYMENT_FIXTURE`,
 * `import { PAYMENT_FIXTURE as FIX }`). `known` seeds the set (constants imported from other files). The aliases
 * and joins are followed to a fixed point, so a chain of renames is still one constant.
 */
function repositoryRelativeConstants(source: string, known: readonly string[] = [], file?: string): readonly string[] {
  const names = new Set<string>()
  const rootNames = repositoryRootNames(source, file)
  for (const match of source.matchAll(/\b(?:const|let|var)\s+(\w+)\s*(?::\s*[\w<>[\]| ]+)?=\s*(["'`])([^"'`]*)\2/g)) {
    if (isRepositoryLiteral(match[3]!)) names.add(match[1]!)
  }
  const literalNames = new Set(names)
  const seeds = new Set<string>([...known, ...rootNames])
  const aliases: { name: string; of: string }[] = []
  const joins: { name: string; first: string; second: string }[] = []
  for (const match of source.matchAll(new RegExp(`\\b(?:const|let|var)\\s+(\\w+)\\s*(?::\\s*[\\w<>[\\]| ]+)?=\\s*(${IDENT})\\s*(?:;|$)`, "gm"))) aliases.push({ name: match[1]!, of: match[2]! })
  for (const match of source.matchAll(/\b(?:const|let|var)\s+(\w+)\s*(?::\s*[\w<>[\]| ]+)?=\s*(?:\w+\.)?(?:join|resolve)\(\s*([^,)\n]*)(?:,\s*([^,)\n]*))?/g)) joins.push({ name: match[1]!, first: match[2]!.trim(), second: (match[3] ?? "").trim() })
  for (const match of source.matchAll(/\bimport\s*\{([^}]*)\}/g)) {
    for (const part of match[1]!.split(",")) {
      const renamed = /^\s*(\w+)\s+as\s+(\w+)\s*$/.exec(part)
      if (renamed !== null) aliases.push({ name: renamed[2]!, of: renamed[1]! })
    }
  }
  const holds = (expression: string): boolean => {
    if (/^["'`]/.test(expression)) return isRepositoryLiteral(expression.slice(1).replace(/["'`].*$/, "")) || REPO_PREFIXES.some((prefix) => expression.slice(1).startsWith(prefix))
    const name = /^`\$\{(\w+)\}/.exec(expression)?.[1] ?? expression
    return names.has(name) || seeds.has(name)
  }
  for (let changed = true; changed; ) {
    changed = false
    for (const { name, of } of aliases) if (!names.has(name) && (names.has(of) || seeds.has(of))) { names.add(name); changed = true }
    for (const { name, first, second } of joins) {
      // `join(REPO, ".reports", ...)` is not a tracked tree: a root-based join counts only when its next segment names one.
      const underRoot = rootNames.includes(first) ? /^["'`]/.test(second) && isRepositoryLiteral(second.slice(1).replace(/["'`].*$/, "").replace(/\/.*$/, "")) : true
      if (!names.has(name) && underRoot && holds(first)) { names.add(name); changed = true }
    }
  }
  // A name that is also bound to a temp-rooted value in this file is ambiguous (the tripwire is not scope-aware): not tracked (accepted gap).
  for (const match of source.matchAll(/\b(\w+)\s*=\s*[^\n]*\b(?:tmpdir|mkdtempSync|mkdtemp)\b/g)) if (!literalNames.has(match[1]!)) names.delete(match[1]!)
  return [...names]
}

/**
 * Write-class calls whose first argument is repository-relative (literal, or a constant holding one). A constant
 * counts when declared in `source` or passed in `importedConstants` (the same constants collected across the
 * `features/` files: PAYMENT_FIXTURE lives in PaymentFixture.ts and is imported by PaymentSteps.ts, which is
 * exactly where the pre-fix in-place write was; for scripts, the constants collected across scripts/**).
 *
 * T-TRK-08 closes the three survivors of the T-TRK-07 review: S1 (a renamed alias of a known constant), S2
 * (`path.join/resolve(<repository path>, ...)` assigned to a new const) and S3 (a bare directory const used as the
 * first segment of join/resolve). Known gaps (accepted; the dynamic half covers the S04/S05 and mutation-demo
 * seams): aliased imports of the WRITE function itself (`writeFileSync as w`), writeSync/openSync/truncateSync, a
 * child process running `cp` or `sed -i`, paths built from non-literal parts. The
 * `node_modules` symlink in withMutatedFixture is only load-bearing when TMPDIR is outside the worktree: with
 * TMPDIR=<worktree>/.tmp node resolves `effect` by walking up, so dropping the symlink survives there (and is
 * killed by `env -u TMPDIR vitest run features/idempotent_payment.steps.test.ts`).
 */
function repositoryRelativeWrites(source: string, importedConstants: readonly string[] = [], file?: string): readonly { line: number; text: string }[] {
  const constants = new Set<string>(repositoryRelativeConstants(source, importedConstants, file))
  const rootNames = repositoryRootNames(source, file)
  for (const name of importedConstants) constants.add(name)
  const hits: { line: number; text: string }[] = []
  for (const match of source.matchAll(WRITE_CALL_OPEN)) {
    const call = match[1]!
    const args = callArguments(source, match.index! + match[0].length)
    // The destination: the second argument of symlink/copy (the first is only read), both of rename, else the first.
    const targets = call === "symlinkSync" || call === "copyFileSync" || call === "cpSync" ? [args[1]] : call === "renameSync" ? [args[0], args[1]] : [args[0]]
    for (const target of targets) {
      if (target === undefined) continue
      const first = /^(?:(?:\w+\.)?(?:join|resolve)\()?\s*([^,)\n]*)/.exec(target.trim())![1]!.trim()
      const literal = /^[\"'`]/.test(first) && (REPO_PREFIXES.some((prefix) => first.slice(1).startsWith(prefix)) || REPO_DIRS.some((dir) => new RegExp(`^${dir}["'\`]?$`).test(first.slice(1))))
      const viaConstant = [...constants].some((name) => first === name || first.startsWith(`\`\${${name}}`) || first.startsWith(`${name} +`))
      const viaRoot = rootNames.some((name) => first === name || first.startsWith(`\`\${${name}}`) || first.startsWith(`${name} +`))
      if (literal || viaConstant || viaRoot) hits.push({ line: source.slice(0, match.index).split("\n").length, text: `${call}(${target.trim().split("\n")[0]}` })
    }
  }
  return hits
}

/** The walks' verdict on one file: `<file>:<line>  <call>` per flagged write, judged at its repository-relative path `rel` (which fixes where a root value leads, T-P5-20). */
function fileOffenders(rel: string, source: string, importedConstants: readonly string[]): readonly string[] {
  return repositoryRelativeWrites(source, importedConstants, rel).map((hit) => `${rel}:${hit.line}  ${hit.text.trim()}`)
}

/** Top-level arguments of the call whose `(` ends just before `from` (balanced over (), [], {} and quotes; enough for the shapes scanned). */
function callArguments(source: string, from: number): readonly string[] {
  const args: string[] = []
  let depth = 0
  let quote = ""
  let start = from
  for (let i = from; i < source.length; i++) {
    const ch = source[i]!
    if (quote !== "") {
      if (ch === "\\") i++
      else if (ch === quote) quote = ""
      continue
    }
    if (ch === '"' || ch === "'" || ch === "`") quote = ch
    else if (ch === "(" || ch === "[" || ch === "{") depth++
    else if (ch === ")" || ch === "]" || ch === "}") {
      if (depth === 0) {
        args.push(source.slice(start, i))
        return args
      }
      depth--
    } else if (ch === "," && depth === 0) {
      args.push(source.slice(start, i))
      start = i + 1
    }
  }
  return args
}

function* testSideFiles(): Generator<string> {
  const roots = [path.join(REPO, "tests"), path.join(REPO, "features")]
  for (const pkg of readdirSync(path.join(REPO, "packages"), { withFileTypes: true })) if (pkg.isDirectory()) roots.push(path.join(REPO, "packages", pkg.name, "test"))
  for (const root of roots) {
    try {
      for (const file of filesBelow(root)) {
        const rel = path.relative(REPO, file).split(path.sep)
        if (file.endsWith(".ts") && !rel.includes("fixtures") && !rel.includes("golden")) yield file
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error
    }
  }
}

/** Repository-relative constants declared anywhere under features/ (so an imported one is resolved in its importer). */
function featuresConstants(): readonly string[] {
  const names = new Set<string>()
  for (const file of filesBelow(path.join(REPO, "features"))) {
    if (file.endsWith(".ts")) for (const name of repositoryRelativeConstants(readFileSync(file, "utf8"), [], path.relative(REPO, file))) names.add(name)
  }
  return [...names]
}

describe("no test-side file writes a repository-relative path (static tripwire)", () => {
  it("the detector flags the pre-fix specsFixture shape and ignores temp-rooted writes", () => {
    const old = `const FIXTURE_DIR = "${REPO_PREFIXES[0]}front/fixtures"\nwriteFileSync(\`\${FIXTURE_DIR}/x.ts\`, text)`
    expect(repositoryRelativeWrites(old)).toHaveLength(1)
    expect(repositoryRelativeWrites(`writeFileSync("${REPO_PREFIXES[1]}x.mjs", "")`)).toHaveLength(1)
    expect(repositoryRelativeWrites(`rmSync(join("${REPO_PREFIXES[2]}a", "b"))`)).toHaveLength(1)
    expect(repositoryRelativeWrites(`const d = mkdtempSync(join(tmpdir(), "x-"))\nwriteFileSync(join(d, "a.ts"), "")`)).toHaveLength(0)
  })

  it("the detector covers the BDD trees: fixtures/ and features/ literals, constants, and a scratch dir under the repository root", () => {
    expect(REPO_PREFIXES).toContain("fixtures/")
    expect(REPO_PREFIXES).toContain("features/")
    const bddFixture = `${BDD_TREES[0]}/apps/payment-service.ts`
    expect(repositoryRelativeWrites(`writeFileSync("${bddFixture}", text)`)).toHaveLength(1)
    expect(repositoryRelativeWrites(`const PAYMENT_FIXTURE = "${bddFixture}"\nwriteFileSync(PAYMENT_FIXTURE, text)`)).toHaveLength(1)
    expect(repositoryRelativeWrites(`rmSync("${BDD_TREES[1]}/step-definitions/X.ts")`)).toHaveLength(1)
    const root = REPO_ROOT_NAMES.join("").slice(0, "REPO_ROOT".length)
    expect(repositoryRelativeWrites(`const dir = mkdtempSync(path.join(${root}, ".tmp-bdd-extract-"))`)).toHaveLength(1)
    expect(repositoryRelativeWrites(`writeFileSync(path.join(${root}, "x.ts"), "")`)).toHaveLength(1)
  })

  // T-TRK-08 hardening: the three survivors accepted in T-TRK-07's review are closed (S1 to S3), each with a control that stays quiet.
  const FX = BDD_TREES[0]
  const ROOT = REPO_ROOT_NAMES[1]

  it("S1: a renamed alias of a repository constant (const, or import ... as) is followed", () => {
    expect(repositoryRelativeWrites(`const FIX_ALIAS = PAYMENT_FIXTURE\nwriteFileSync(FIX_ALIAS, text)`, ["PAYMENT_FIXTURE"])).toHaveLength(1)
    expect(repositoryRelativeWrites(`const A = "${FX}/apps/x.ts"\nconst B = A\nconst C = B\nwriteFileSync(C, text)`)).toHaveLength(1)
    expect(repositoryRelativeWrites(`import { PAYMENT_FIXTURE as FIX } from "./PaymentFixture.ts"\nwriteFileSync(FIX, text)`, ["PAYMENT_FIXTURE"])).toHaveLength(1)
    expect(repositoryRelativeWrites(`const FIX_ALIAS = somethingElse\nwriteFileSync(FIX_ALIAS, text)`, ["PAYMENT_FIXTURE"])).toHaveLength(0)
  })

  it("S2: path.join/resolve of a repository path assigned to a new const is itself a repository path", () => {
    expect(repositoryRelativeWrites(`const P = path.join(PAYMENT_FIXTURE)\nwriteFileSync(P, text)`, ["PAYMENT_FIXTURE"])).toHaveLength(1)
    expect(repositoryRelativeWrites(`const D = path.join(${ROOT}, "${FX}")\nwriteFileSync(path.join(D, "apps", "x.ts"), text)`)).toHaveLength(1)
    expect(repositoryRelativeWrites(`const D = path.resolve("${FX}/apps")\nrmSync(\`\${D}/x.ts\`)`)).toHaveLength(1)
    // controls: a root-based join outside the tracked trees, and a name that is also bound to a temp dir (the tripwire is not scope-aware), stay quiet
    expect(repositoryRelativeWrites(`const D = path.join(${ROOT}, ".reports", "x")\nmkdirSync(D)`)).toHaveLength(0)
    expect(repositoryRelativeWrites(`const dir = join(${ROOT}, "${FX}/golden")\nfunction f() { const dir = mkdtempSync(join(tmpdir(), "x-"))\nwriteFileSync(join(dir, "a"), "") }`)).toHaveLength(0)
  })

  it("S3: a bare directory const is repository-relative as the first segment of join/resolve", () => {
    expect(repositoryRelativeWrites(`const D = "${FX}"\nwriteFileSync(path.join(D, "apps", "x.ts"), text)`)).toHaveLength(1)
    expect(repositoryRelativeWrites(`mkdirSync("${FX}")`)).toHaveLength(1)
    expect(repositoryRelativeWrites(`const D = "${FX}-other"\nwriteFileSync(path.join(D, "x"), text)`)).toHaveLength(0)
  })

  // T-P5-20: the root by its value. The `..` literals are built from pieces so that this file's own walk sees no anchored binding.
  const up = (levels: number): string => Array.from({ length: levels }, () => "..").join("/")
  const OWN_DIR = "path.dirname(fileURLToPath(import.meta.url))"
  const EFFECT_TEST = "packages/drt/test/effect.test.ts"
  // The pre-fix packages/drt/test/effect.test.ts (T-P5-03c) shape: the root is named `root`, not REPO or REPO_ROOT.
  const preFixEffect = [`const root = path.resolve(${OWN_DIR}, "${up(3)}")`, `mkdirSync(path.join(root, ".tmp"), { recursive: true })`, `const dir = mkdtempSync(path.join(root, ".tmp", "drt-effect-"))`, `writeFileSync(path.join(dir, "edges.ts"), text)`].join("\n")

  it("V1: a binding whose value is the repository root counts as a root name, whatever its identifier (the pre-fix effect.test.ts shape)", () => {
    expect(repositoryRelativeWrites(preFixEffect, [], EFFECT_TEST).map((hit) => hit.line)).toEqual([2, 3])
    expect(repositoryRelativeWrites(preFixEffect.replaceAll("root", "base"), [], EFFECT_TEST)).toHaveLength(2)
    // without the file's path every anchored binding is taken for the root
    expect(repositoryRelativeWrites(preFixEffect)).toHaveLength(2)
    // the fixed shape: the scratch dir under the OS temp dir, the root only read (a symlink source, createRequire)
    const fixed = [`const root = path.resolve(${OWN_DIR}, "${up(3)}")`, `const EFFECT_PACKAGE = path.dirname(createRequire(path.join(root, "package.json")).resolve("effect/package.json"))`, `const dir = mkdtempSync(path.join(os.tmpdir(), "drt-effect-"))`, `mkdirSync(path.join(dir, "node_modules"))`, `symlinkSync(EFFECT_PACKAGE, path.join(dir, "node_modules", "effect"))`].join("\n")
    expect(repositoryRelativeWrites(fixed, [], EFFECT_TEST)).toHaveLength(0)
  })

  it("V2: the other spellings of a root value: resolve/join with several `..` arguments, import.meta.dirname, __dirname, new URL and its wrappers, an alias", () => {
    const write = 'mkdtempSync(path.join(here, ".tmp", "x-"))'
    expect(repositoryRelativeWrites(`const here = resolve(import.meta.dirname, "..", "..", "..")\n${write}`, [], EFFECT_TEST)).toHaveLength(1)
    expect(repositoryRelativeWrites(`const here = join(__dirname, "${up(2)}/", "..")\n${write}`, [], EFFECT_TEST)).toHaveLength(1)
    expect(repositoryRelativeWrites(`const here = fileURLToPath(new URL("${up(1)}", import.meta.url))\n${write}`, [], "tests/a.test.ts")).toHaveLength(1)
    expect(repositoryRelativeWrites(`const here = decodeURIComponent(new URL("${up(1)}/", import.meta.url).pathname.replace(/\\/$/, ""))\n${write}`, [], "tests/a.test.ts")).toHaveLength(1)
    expect(repositoryRelativeWrites(`const dirOf = ${OWN_DIR}\nconst top = path.resolve(dirOf, "${up(3)}")\nconst here = top\n${write}`, [], EFFECT_TEST)).toHaveLength(1)
    // a URL joined onward is not the directory itself
    expect(repositoryRelativeWrites(`const here = join(fileURLToPath(new URL("${up(1)}", import.meta.url)), "fixtures")\n${write}`, [], "tests/a.test.ts")).toHaveLength(0)
    // a root-based const keeps the root's rule: only a tracked tree as its next segment makes it a repository path
    expect(repositoryRelativeWrites(`const top = resolve(import.meta.dirname, "${up(1)}")\nconst D = path.join(top, ".reports", "x")\nmkdirSync(D)`, [], "tests/a.test.ts")).toHaveLength(0)
    expect(repositoryRelativeWrites(`const top = resolve(import.meta.dirname, "${up(1)}")\nconst D = path.join(top, "${FX}")\nmkdirSync(path.join(D, "x"))`, [], "tests/a.test.ts")).toHaveLength(1)
  })

  it("V3: the file's depth decides: the same binding is the root in one file and not in another; controls stay quiet", () => {
    const write = 'mkdtempSync(path.join(top, ".tmp", "x-"))'
    const three = `const top = resolve(import.meta.dirname, "${up(3)}")\n${write}`
    expect(repositoryRelativeWrites(three, [], EFFECT_TEST)).toHaveLength(1)
    expect(repositoryRelativeWrites(three, [], "tests/a.test.ts")).toHaveLength(0)
    expect(repositoryRelativeWrites(three, [], "packages/drt/test/sub/a.test.ts")).toHaveLength(0)
    // segments that climb, descend and climb back to the root still lead there
    expect(repositoryRelativeWrites(`const top = resolve(import.meta.dirname, "${up(2)}", "drt", "${up(2)}")\n${write}`, [], EFFECT_TEST)).toHaveLength(1)
    // controls: a directory below the root (accepted gap, see repositoryRootNames), without the file a binding that is
    // not only `..`, an absolute segment, a call chained onward, a base that is not the file's directory, a name rebound to a temp dir
    expect(repositoryRelativeWrites(`const top = resolve(import.meta.dirname, "${up(1)}")\n${write}`, [], EFFECT_TEST)).toHaveLength(0)
    expect(repositoryRelativeWrites(`const top = resolve(import.meta.dirname, "${up(1)}", "fixtures")\n${write}`)).toHaveLength(0)
    expect(repositoryRelativeWrites(`const top = resolve(import.meta.dirname, "/abs")\n${write}`)).toHaveLength(0)
    expect(repositoryRelativeWrites(`const top = resolve(import.meta.dirname, "/a", "${up(4)}")\n${write}`, [], EFFECT_TEST)).toHaveLength(0)
    expect(repositoryRelativeWrites(`const top = resolve(import.meta.dirname, \`\${sub}\`, "${up(4)}")\n${write}`, [], EFFECT_TEST)).toHaveLength(0)
    expect(repositoryRelativeWrites(`const top = resolve(import.meta.dirname, "${up(3)}").trim()\n${write}`, [], EFFECT_TEST)).toHaveLength(0)
    expect(repositoryRelativeWrites(`const top = resolve(other, "${up(3)}")\n${write}`, [], EFFECT_TEST)).toHaveLength(0)
    expect(repositoryRelativeWrites(`const top = resolve(import.meta.dirname, "${up(3)}")\nfunction f() { const top = mkdtempSync(join(tmpdir(), "x-"))\n${write} }`, [], EFFECT_TEST)).toHaveLength(0)
  })

  it("V4: the walks judge each file at its own path (fileOffenders passes it on)", () => {
    const three = `const top = resolve(import.meta.dirname, "${up(3)}")\nmkdtempSync(path.join(top, ".tmp", "x-"))`
    expect(fileOffenders(EFFECT_TEST, three, [])).toEqual([`${EFFECT_TEST}:2  mkdtempSync(path.join(top, ".tmp", "x-")`])
    expect(fileOffenders("tests/a.test.ts", three, [])).toEqual([])
  })

  it("the destination of symlink/copy/rename is judged, not the source", () => {
    expect(repositoryRelativeWrites(`symlinkSync(${ROOT}_NODE_MODULES, path.join(tmp, "node_modules"), "dir")`)).toHaveLength(0)
    expect(repositoryRelativeWrites(`copyFileSync(path.join(${ROOT}, "a.ts"), path.join(tmp, "a.ts"))`)).toHaveLength(0)
    expect(repositoryRelativeWrites(`copyFileSync(path.join(tmp, "a.ts"), "${FX}/apps/a.ts")`)).toHaveLength(1)
    expect(repositoryRelativeWrites(`renameSync(path.join(tmp, "a"), "${FX}/b")`)).toHaveLength(1)
  })

  it("the tripwire walks features/ (step definitions) as well as tests/ and packages/*/test", () => {
    const walked = [...testSideFiles()].map((file) => path.relative(REPO, file))
    expect(walked).toContain("features/step-definitions/PaymentSteps.ts")
    expect(walked).toContain("features/step-definitions/ExtractSteps.ts")
    expect(walked).toContain("tests/test-tree-purity.test.ts")
    expect(walked.some((file) => /^packages\/[^/]+\/test\//.test(file))).toBe(true)
  })

  it("holds for every test-side .ts file", () => {
    const offenders: string[] = []
    const shared = featuresConstants()
    for (const file of testSideFiles()) {
      for (const offender of fileOffenders(path.relative(REPO, file), readFileSync(file, "utf8"), shared)) if (!ALLOWED.includes(offender.split("  ")[0]!)) offenders.push(offender)
    }
    expect(offenders).toEqual([])
  })

  it("the detector resolves a constant declared in a sibling features/ module (the F1 shape)", () => {
    const shared = featuresConstants()
    expect(shared).toContain("PAYMENT_FIXTURE")
    const importer = `import { PAYMENT_FIXTURE } from "./PaymentFixture.ts"\nwriteFileSync(PAYMENT_FIXTURE, mutate(original))`
    expect(repositoryRelativeWrites(importer)).toHaveLength(0)
    expect(repositoryRelativeWrites(importer, shared)).toHaveLength(1)
    expect(repositoryRelativeWrites(`import { PAYMENT_FIXTURE } from "./PaymentFixture.ts"\nwriteFileSync(\`\${PAYMENT_FIXTURE}\`, "")`, shared)).toHaveLength(1)
  })
})

/** Script roots the tripwire walks (T-TRK-08): every .mjs under scripts/ and every .mjs/.ts under spec/scripts/. */
function* scriptFiles(): Generator<string> {
  for (const top of ["scripts", path.join("spec", "scripts")]) {
    for (const file of filesBelow(path.join(REPO, top))) if (file.endsWith(".mjs") || (top !== "scripts" && file.endsWith(".ts"))) yield file
  }
}

/** Repository-relative constants declared anywhere under scripts/ and spec/scripts/ (an imported one is resolved in its importer). */
function scriptsConstants(): readonly string[] {
  const names = new Set<string>()
  for (const file of scriptFiles()) for (const name of repositoryRelativeConstants(readFileSync(file, "utf8"))) names.add(name)
  return [...names]
}

/** Names an ES module imports (`import { a, b as c } from`): a constant declared in another script only counts in a file that imports it. */
function importedNames(source: string): readonly string[] {
  const names: string[] = []
  for (const match of source.matchAll(/\bimport\s*\{([^}]*)\}/g)) for (const part of match[1]!.split(",")) names.push(part.trim().split(/\s+/)[0]!)
  return names
}

/**
 * Scripts that write a repository file BY DESIGN (a generator: D-11). Each entry names the script, the reason, and
 * the `--check` mode that keeps its output honest; a test pins that the mode exists in the script. Empty for
 * anything that is not a generator.
 */
const SCRIPT_ALLOWED: readonly { file: string; reason: string; checkMode: RegExp }[] = [
  { file: "scripts/gen-judge.mjs", reason: "writes a generated artifact by design, D-11 (lean/TsLeanJudge.lean, and packages/cli/src/lean/judge-built.ts and repository-built.ts, the hashes of what Lean makes of it and of TsLean; --check builds them again and compares)", checkMode: /process\.argv\.includes\("--check"\)/ },
  { file: "scripts/gen-lean-tokens.mjs", reason: "writes a generated artifact by design, D-11 (packages/translate/src/lean-tokens.ts; no flag writes it, --check is the staleness gate)", checkMode: /process\.argv\.includes\("--check"\)/ },
  { file: "scripts/lean-scenarios.mjs", reason: "writes a generated artifact by design, D-11 (--write re-records packages/cli/test/fixtures/lean/*.json; --check replays them)", checkMode: /mode === "--check"/ },
]

/**
 * One write of a script that is no generator as a whole: this call, once. Any other write in the file is refused, the same call a
 * second time too. The `--check` mode is what keeps the output honest, as above.
 */
const CALL_ALLOWED: readonly { file: string; call: string; reason: string; checkMode: RegExp }[] = [
  {
    file: "scripts/tsl-census.mjs", call: ["writeFileSync(path.join(", "REPO_ROOT, name)"].join(""), // in pieces, so this file does not match itself
    reason: "writes a generated artifact by design, D-11: --translate writes the published number of qadi and the documents that print it (scripts/lib/qadi-publish.mjs gives the names), --translate --check compares them",
    checkMode: /check: args\.includes\("--check"\)/,
  },
]
/** `offenders` of `rel` (`file:line  call`) without the first of each call that is allowed there. */
function beyondAllowed(rel: string, offenders: readonly string[]): readonly string[] {
  const left = [...offenders]
  for (const { call } of CALL_ALLOWED.filter(({ file }) => file === rel)) {
    const at = left.findIndex((offender) => offender.slice(offender.indexOf("  ") + 2) === call)
    if (at >= 0) left.splice(at, 1)
  }
  return left
}

describe("no script writes a repository-relative path (static tripwire over scripts/** and spec/scripts/**; T-TRK-08)", () => {
  // The pre-fix scripts/mutation-demo.mjs shape (FIXTURE and its in-place rewrite), built from pieces so this file does not match itself.
  const preFix = [`const FIXTURE = "${REPO_DIRS[3]}/apps/permission-key.ts"`, "const original = fs.readFileSync(FIXTURE, \"utf8\")", "fs.writeFileSync(FIXTURE, mutated)", "fs.writeFileSync(FIXTURE, original)"].join("\n")

  it("the detector flags the pre-fix mutation-demo.mjs shape (control) and ignores a copy under the temp root", () => {
    expect(repositoryRelativeWrites(preFix)).toHaveLength(2)
    const fixed = `const FIXTURE = "${REPO_DIRS[3]}/apps/permission-key.ts"\nawait withMutatedPermissionKey(() => m, ({ fixturePath }) => fs.writeFileSync(fixturePath, text))\nfs.writeFileSync(path.join(OUT, "mutation-demo.json"), json)`
    expect(repositoryRelativeWrites(fixed)).toHaveLength(0)
    expect(repositoryRelativeWrites(`const FIXTURE = PERMISSION_KEY_FIXTURE\nfs.writeFileSync(FIXTURE, mutated)`, ["PERMISSION_KEY_FIXTURE"])).toHaveLength(1)
  })

  it("the detector knows spec/ as a repository prefix and a literal in .mjs shapes", () => {
    expect(REPO_PREFIXES).toContain("spec/")
    expect(repositoryRelativeWrites(`fs.writeFileSync("${REPO_PREFIXES[5]}scripts/x.json", "")`)).toHaveLength(1)
    expect(repositoryRelativeWrites(`fs.rmSync(\`${REPO_PREFIXES[1]}\${name}.mjs\`)`)).toHaveLength(1)
    expect(repositoryRelativeWrites(`const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "x-"))\nfs.writeFileSync(path.join(tmp, "a"), "")`)).toHaveLength(0)
  })

  it("the tripwire walks scripts/mutation-demo.mjs, a scripts/lib module, a check step and spec/scripts", () => {
    const walked = [...scriptFiles()].map((file) => path.relative(REPO, file))
    expect(walked).toContain("scripts/mutation-demo.mjs")
    expect(walked).toContain("scripts/lib/permission-key-copy.mjs")
    expect(walked.some((file) => file.startsWith("scripts/check-steps/"))).toBe(true)
    expect(walked.some((file) => file.startsWith("spec/scripts/"))).toBe(true)
  })

  it("the shared constants include the permission-key fixture constant (so the demo's alias of it is resolved)", () => {
    expect(scriptsConstants()).toContain("PERMISSION_KEY_FIXTURE")
  })

  it("holds for every script (except the named generators)", () => {
    const offenders: string[] = []
    const shared = scriptsConstants()
    const allowedFiles = SCRIPT_ALLOWED.map((entry) => entry.file)
    for (const file of scriptFiles()) {
      const rel = path.relative(REPO, file)
      if (allowedFiles.includes(rel)) continue
      const source = readFileSync(file, "utf8")
      offenders.push(...beyondAllowed(rel, fileOffenders(rel, source, shared.filter((name) => importedNames(source).includes(name)))))
    }
    expect(offenders).toEqual([])
  })

  it("the ALLOWED set is exactly the three named generators, each with a reason and the code of its --check mode", () => {
    expect(SCRIPT_ALLOWED.map((entry) => entry.file).sort()).toEqual(["scripts/gen-judge.mjs", "scripts/gen-lean-tokens.mjs", "scripts/lean-scenarios.mjs"])
    for (const entry of SCRIPT_ALLOWED) {
      expect(entry.reason, entry.file).toMatch(/generated artifact by design, D-11/)
      expect(readFileSync(path.join(REPO, entry.file), "utf8"), `${entry.file} lost the code of its --check mode`).toMatch(entry.checkMode)
    }
  })

  it("a single write is allowed by its call: it is there, and every other write in that file is refused", () => {
    for (const { file, call, reason, checkMode } of CALL_ALLOWED) {
      expect(reason, file).toMatch(/generated artifact by design, D-11/)
      const source = readFileSync(path.join(REPO, file), "utf8")
      expect(source, `${file} lost the code of its --check mode`).toMatch(checkMode)
      const offenders = fileOffenders(file, source, [])
      expect(offenders.map((offender) => offender.slice(offender.indexOf("  ") + 2)), file).toEqual([call])
      expect(beyondAllowed(file, offenders)).toEqual([])
      for (const more of [`fs.${call}, "")`, `fs.${call.replace("name", '"docs", "x.md"')}, "")`, `fs.rmSync("${REPO_PREFIXES[1]}x.mjs")`]) {
        expect(beyondAllowed(file, fileOffenders(file, `${source}\n${more}\n`, [])), more).toHaveLength(1)
      }
      expect(beyondAllowed("scripts/other.mjs", fileOffenders("scripts/other.mjs", source, []))).toHaveLength(1)
    }
  })

  it("mutation-demo.mjs derives `restored` from the two sha256 digests of the repository fixture, nowhere else", () => {
    const demo = readFileSync(path.join(REPO, "scripts/mutation-demo.mjs"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "")
    expect(demo).toMatch(/fixtureSha256\s*=\s*\{\s*before:\s*shaBefore,\s*after:\s*sha256Of\(FIXTURE\)\s*\}/)
    expect(demo).toMatch(/const shaBefore = sha256Of\(FIXTURE\)/)
    expect(demo).toMatch(/result\.restored\s*=\s*result\.fixtureSha256\.before\s*===\s*result\.fixtureSha256\.after/)
    expect([...demo.matchAll(/\.restored\s*=(?!=)/g)]).toHaveLength(1)
  })

  // The el-check-XXXX investigation (T-TRK-08, Deliverable 4): `src/cli.ts check` made its scratch directory in the cwd (the
  // repository root). It now uses the OS temp root. What is made elsewhere is accepted by name.
  const CWD_SCRATCH_ACCEPTED: readonly { file: string; reason: string }[] = [
    { file: "scripts/g2-pack.mjs", reason: "the G2 evidence pack's diagnostics sample: a transient broken-proof directory at the repository root, removed in the same script, read by nothing; moving it would change the committed .reports/g2/pack-summary.json (the sample quotes the proof path), so it stays until the pack is regenerated (legacy evidence lane, not a test or gate input)" },
    { file: "scripts/lib/declared-inputs.mjs", reason: "the view of a declared test file: a folder in the folder of records, never in the worktree (startViews refuses a folder of records that lies there); it stands beside the records because the next run finds and removes there what a killed run left (T-P6-756, T-P6-758)" },
  ]

  it("no script, not src/cli.ts and not the spec pass (T-TRK-15) creates a scratch directory outside the OS temp root, except the named exceptions", () => {
    const offenders: string[] = []
    const files = [...scriptFiles(), path.join(REPO, "src", "cli.ts"), path.join(REPO, "packages", "front", "src", "specs.ts")]
    for (const file of files) {
      const rel = path.relative(REPO, file)
      for (const match of readFileSync(file, "utf8").matchAll(/\bmkdtemp(?:Sync)?\(\s*([^)\n]*)/g)) {
        if (!/\btmpdir\(/.test(match[1]!) && !CWD_SCRATCH_ACCEPTED.some((entry) => entry.file === rel)) offenders.push(`${rel}: ${match[0]}`)
      }
    }
    expect(offenders).toEqual([])
    for (const entry of CWD_SCRATCH_ACCEPTED) {
      expect(entry.reason).not.toBe("")
      expect(readFileSync(path.join(REPO, entry.file), "utf8"), `${entry.file} no longer creates a scratch directory: remove its entry`).toMatch(/mkdtemp(?:Sync)?\(/)
    }
  })

  it("src/cli.ts check creates its el-check scratch directory under os.tmpdir() and runs lean from the repository root", () => {
    const cli = readFileSync(path.join(REPO, "src/cli.ts"), "utf8")
    expect(cli).toMatch(/mkdtempSync\(\s*path\.join\(\s*os\.tmpdir\(\)\s*,\s*"el-check-"\s*\)\s*\)/)
    expect(cli).not.toMatch(/mkdtempSync\(\s*"el-check-"/)
    // lean keeps the repository root as its cwd: the elan proxy in the user's home picks the toolchain from the cwd (review F1).
    expect(cli).toMatch(new RegExp(`${["exec", "FileSync"].join("")}\\(LEAN,\\s*\\[tmp\\]`)) // built from pieces: this file must not look like a spawner (vitest-projects rule (d))
    expect(cli).not.toMatch(/cwd:\s*tmpDir/)
  })

  it("scripts/mutation-demo.mjs mutates only through the copy seam and writes only its report", () => {
    const demo = readFileSync(path.join(REPO, "scripts/mutation-demo.mjs"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "")
    expect(demo).toMatch(/import\s*\{[^}]*\bwithMutatedPermissionKey\b[^}]*\}\s*from\s*["']\.\/lib\/permission-key-copy\.mjs["']/)
    expect(demo).toMatch(/\bawait withMutatedPermissionKey\(/)
    expect(demo).not.toMatch(/(?:function|const|let|var)\s+withMutatedPermissionKey\b/)
    // Every write-class call of the demo targets the report directory OUT; none names the fixture.
    const calls = [...demo.matchAll(new RegExp(`\\b(?:${WRITE_CALLS.join("|")})\\(([^\\n]*)`, "g"))].map((match) => match[1]!)
    expect(calls.length).toBeGreaterThan(0)
    for (const call of calls) expect(call, call).toMatch(/\bOUT\b/)
    expect(demo).not.toMatch(/\bFIXTURE\b[^\n]*\bfinally\b/)
  })
})

describe("the mutation demo's seam never writes a tracked tree (dynamic; T-TRK-08)", () => {
  const probe = (original: string): string => `${original}\n// T-TRK-08 purity probe\n`
  const TREES = [...WALKED, ...BDD_TREES, "spec"]

  it("the snapshot is not vacuous: it lists the permission-key fixture, the demo and its seam", () => {
    const listed = snapshot(TREES).map((line) => line.split(" ")[0])
    expect(listed).toContain(PERMISSION_KEY_FIXTURE)
    expect(listed).toContain("scripts/mutation-demo.mjs")
    expect(listed).toContain("scripts/lib/permission-key-copy.mjs")
    expect(listed).toContain(PERMISSION_KEY_DIFF_TEST)
  })

  it("identical before, inside and after a call; the mutated copy, the test copy and qadi link live outside the repository", async () => {
    const before = snapshot(TREES)
    let inside: readonly string[] = []
    const seen: { fixturePath: string; differentialTestPath: string; text: string; testText: string } = { fixturePath: "", differentialTestPath: "", text: "", testText: "" }
    const result = await withMutatedPermissionKey(probe, ({ fixturePath, differentialTestPath }) => {
      inside = snapshot(TREES)
      Object.assign(seen, { fixturePath, differentialTestPath, text: readFileSync(fixturePath, "utf8"), testText: readFileSync(differentialTestPath, "utf8") })
      expect(realpathSync(fixturePath).startsWith(realpathSync(tmpdir()) + path.sep)).toBe(true)
      return "ran"
    })
    expect(result).toBe("ran")
    expect(seen.text).toBe(probe(readFileSync(path.join(REPO, PERMISSION_KEY_FIXTURE), "utf8")))
    expect(seen.testText).toBe(readFileSync(path.join(REPO, PERMISSION_KEY_DIFF_TEST), "utf8"))
    expect(path.basename(seen.fixturePath)).toBe("permission-key.ts")
    for (const tree of TREES) expect(path.relative(path.join(REPO, tree), seen.fixturePath).startsWith("..")).toBe(true)
    expect(inside).toEqual(before)
    expect(snapshot(TREES)).toEqual(before)
    expect(existsSync(scratchOf(seen.fixturePath))).toBe(false)
  })

  it("identical inside and after a call whose callback throws, and the scratch directory is removed", async () => {
    const before = snapshot(TREES)
    let inside: readonly string[] = []
    let fixturePath = ""
    await expect(
      withMutatedPermissionKey(probe, (copy) => {
        inside = snapshot(TREES)
        fixturePath = copy.fixturePath
        throw new Error("boom")
      }),
    ).rejects.toThrow("boom")
    expect(inside).toEqual(before)
    expect(snapshot(TREES)).toEqual(before)
    expect(fixturePath).not.toBe("")
    expect(existsSync(scratchOf(fixturePath))).toBe(false)
  })

  it("each call gets a fresh scratch directory", async () => {
    const seen = new Set<string>()
    for (let i = 0; i < 3; i++) await withMutatedPermissionKey(probe, ({ fixturePath }) => void seen.add(scratchOf(fixturePath)))
    expect(seen.size).toBe(3)
  })
})

/** <scratch>/repo/fixtures/apps/permission-key.ts -> <scratch> */
const scratchOf = (fixturePath: string): string => path.resolve(path.dirname(fixturePath), "..", "..", "..")

describe("PaymentSteps.ts reaches the payment fixture only through the PaymentFixture seam (static)", () => {
  const steps = readFileSync(path.join(REPO, "features/step-definitions/PaymentSteps.ts"), "utf8")

  it("imports withMutatedFixture from ./PaymentFixture.ts and defines none of its own", () => {
    expect(steps).toMatch(/import\s*\{[^}]*\bwithMutatedFixture\b[^}]*\}\s*from\s*["']\.\/PaymentFixture\.ts["']/)
    expect(steps).not.toMatch(/(?:function|const|let|var)\s+withMutatedFixture\b/)
  })

  it("calls withMutatedFixture in S04 and S05", () => {
    const calls = [...steps.matchAll(/\bwithMutatedFixture\(/g)].length
    expect(calls).toBeGreaterThanOrEqual(2)
    const s04 = steps.indexOf("// S04 —")
    const s05 = steps.indexOf("// S05 —")
    expect(s04).toBeGreaterThanOrEqual(0)
    expect(s05).toBeGreaterThan(s04)
    expect(steps.slice(s04, s05)).toMatch(/\bwithMutatedFixture\(/)
    expect(steps.slice(s05)).toMatch(/\bwithMutatedFixture\(/)
  })

  it("contains no write-class call of its own", () => {
    const writes = WRITE_CALLS.filter((name) => new RegExp(`\\b${name}\\(`).test(steps))
    expect(writes).toEqual([])
  })
})
