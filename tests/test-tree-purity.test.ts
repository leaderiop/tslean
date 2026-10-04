import { createHash } from "node:crypto"
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { withMutatedFixture } from "../features/step-definitions/PaymentFixture.ts"
import { specsFixture } from "../packages/front/test/support/specs-fixture.ts"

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
const REPO_PREFIXES = [...WALKED, ...BDD_TREES].map((dir) => `${dir}/`)
/** Identifiers that hold the repository root: a scratch dir made under one of them is inside the worktree. */
const REPO_ROOT_NAMES = ["REPO_ROOT", "REPO"]
const WRITE_CALLS = ["writeFileSync", "writeFile", "mkdirSync", "mkdir", "mkdtempSync", "mkdtemp", "rmSync", "rm", "unlinkSync", "renameSync", "copyFileSync", "cpSync", "symlinkSync", "appendFileSync", "createWriteStream"]
const WRITE_CALL = new RegExp(`\\b(?:${WRITE_CALLS.join("|")})\\(\\s*(?:(?:\\w+\\.)?(?:join|resolve)\\()?\\s*([^,)\\n]*)`, "g")

/** Allow-list of `<file>:<line>` for a write the tripwire flags but that is safe. Empty on purpose. */
const ALLOWED: readonly string[] = []

/** Names of constants declared in `source` as a repository-relative string literal. */
function repositoryRelativeConstants(source: string): readonly string[] {
  const names: string[] = []
  for (const match of source.matchAll(/\b(?:const|let|var)\s+(\w+)\s*(?::\s*[\w<>[\]| ]+)?=\s*(["'`])([^"'`]*)\2/g)) {
    if (REPO_PREFIXES.some((prefix) => match[3]!.startsWith(prefix))) names.push(match[1]!)
  }
  return names
}

/**
 * Write-class calls whose first argument is repository-relative (literal, or a constant holding one). A constant
 * counts when declared in `source` or passed in `importedConstants` (the same constants collected across the
 * `features/` files: PAYMENT_FIXTURE lives in PaymentFixture.ts and is imported by PaymentSteps.ts, which is
 * exactly where the pre-fix in-place write was).
 *
 * Known gaps (accepted; the dynamic half covers the S04/S05 seam): aliased imports (`writeFileSync as w`),
 * writeSync/openSync/truncateSync, a child process running `cp` or `sed -i`, paths built from non-literal parts. The
 * `node_modules` symlink in withMutatedFixture is only load-bearing when TMPDIR is outside the worktree: with
 * TMPDIR=<worktree>/.tmp node resolves `effect` by walking up, so dropping the symlink survives there (and is
 * killed by `env -u TMPDIR vitest run features/idempotent_payment.steps.test.ts`).
 */
function repositoryRelativeWrites(source: string, importedConstants: readonly string[] = []): readonly { line: number; text: string }[] {
  const constants = new Set<string>([...repositoryRelativeConstants(source), ...importedConstants])
  const hits: { line: number; text: string }[] = []
  for (const match of source.matchAll(WRITE_CALL)) {
    const first = match[1]!.trim()
    const literal = /^[\"'`]/.test(first) && REPO_PREFIXES.some((prefix) => first.slice(1).startsWith(prefix))
    const viaConstant = [...constants].some((name) => first === name || first.startsWith(`\`\${${name}}`) || first.startsWith(`${name} +`))
    const viaRoot = REPO_ROOT_NAMES.some((name) => first === name || first.startsWith(`\`\${${name}}`) || first.startsWith(`${name} +`))
    if (literal || viaConstant || viaRoot) hits.push({ line: source.slice(0, match.index).split("\n").length, text: match[0] })
  }
  return hits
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
    if (file.endsWith(".ts")) for (const name of repositoryRelativeConstants(readFileSync(file, "utf8"))) names.add(name)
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
      for (const hit of repositoryRelativeWrites(readFileSync(file, "utf8"), shared)) {
        const key = `${path.relative(REPO, file)}:${hit.line}`
        if (!ALLOWED.includes(key)) offenders.push(`${key}  ${hit.text.trim()}`)
      }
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
