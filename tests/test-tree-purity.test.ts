import { createHash } from "node:crypto"
import { readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { specsFixture } from "../packages/front/test/support/specs-fixture.ts"

/**
 * T-TRK-04. No test writes, even transiently, inside the trees that whole-tree walkers read
 * (packages/**, scripts/**, tests/**): a walker such as front-hygiene's "the committed tree passes"
 * would otherwise list a scratch file and find it gone (ENOENT) or read a half-written one.
 *
 *  1. Dynamic (load-bearing): the walked trees are byte-identical before, inside and after
 *     `specsFixture` (the helper that used to write `__specs_<fn>.ts` and rewrite the fixture
 *     tsconfig in place), including when its callback throws.
 *  2. Static tripwire (over-approximation): no write-class call in a test-side file names a
 *     repository-relative path. The allow-list below is empty and stays empty.
 */

const REPO = decodeURIComponent(new URL("..", import.meta.url).pathname.replace(/\/$/, ""))
const WALKED = ["packages", "scripts", "tests"] as const
const SKIPPED_DIRS = new Set(["node_modules", ".lake", "dist", ".git"])

function* filesBelow(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIPPED_DIRS.has(entry.name)) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) yield* filesBelow(full)
    else if (entry.isFile()) yield full
  }
}

/** Sorted `path size sha256` lines for every file under the walked trees. */
function snapshot(): readonly string[] {
  const lines: string[] = []
  for (const top of WALKED) {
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

// Built from pieces so that this file does not match its own rule.
const REPO_PREFIXES = WALKED.map((dir) => `${dir}/`)
const WRITE_CALLS = ["writeFileSync", "writeFile", "mkdirSync", "mkdir", "rmSync", "rm", "unlinkSync", "renameSync", "copyFileSync", "cpSync", "appendFileSync", "createWriteStream"]
const WRITE_CALL = new RegExp(`\\b(?:${WRITE_CALLS.join("|")})\\(\\s*(?:(?:join|resolve)\\()?\\s*([^,)\\n]*)`, "g")

/** Allow-list of `<file>:<line>` for a write the tripwire flags but that is safe. Empty on purpose. */
const ALLOWED: readonly string[] = []

/** Write-class calls whose first argument is repository-relative (literal, or a constant holding one). */
function repositoryRelativeWrites(source: string): readonly { line: number; text: string }[] {
  const constants = new Set<string>()
  for (const match of source.matchAll(/\b(?:const|let|var)\s+(\w+)\s*(?::\s*[\w<>[\]| ]+)?=\s*(["'`])([^"'`]*)\2/g)) {
    if (REPO_PREFIXES.some((prefix) => match[3]!.startsWith(prefix))) constants.add(match[1]!)
  }
  const hits: { line: number; text: string }[] = []
  for (const match of source.matchAll(WRITE_CALL)) {
    const first = match[1]!.trim()
    const literal = /^[\"'`]/.test(first) && REPO_PREFIXES.some((prefix) => first.slice(1).startsWith(prefix))
    const viaConstant = [...constants].some((name) => first === name || first.startsWith(`\`\${${name}}`) || first.startsWith(`${name} +`))
    if (literal || viaConstant) hits.push({ line: source.slice(0, match.index).split("\n").length, text: match[0] })
  }
  return hits
}

function* testSideFiles(): Generator<string> {
  const roots = [path.join(REPO, "tests")]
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

describe("no test-side file writes a repository-relative path (static tripwire)", () => {
  it("the detector flags the pre-fix specsFixture shape and ignores temp-rooted writes", () => {
    const old = `const FIXTURE_DIR = "${REPO_PREFIXES[0]}front/fixtures"\nwriteFileSync(\`\${FIXTURE_DIR}/x.ts\`, text)`
    expect(repositoryRelativeWrites(old)).toHaveLength(1)
    expect(repositoryRelativeWrites(`writeFileSync("${REPO_PREFIXES[1]}x.mjs", "")`)).toHaveLength(1)
    expect(repositoryRelativeWrites(`rmSync(join("${REPO_PREFIXES[2]}a", "b"))`)).toHaveLength(1)
    expect(repositoryRelativeWrites(`const d = mkdtempSync(join(tmpdir(), "x-"))\nwriteFileSync(join(d, "a.ts"), "")`)).toHaveLength(0)
  })

  it("holds for every test-side .ts file", () => {
    const offenders: string[] = []
    for (const file of testSideFiles()) {
      for (const hit of repositoryRelativeWrites(readFileSync(file, "utf8"))) {
        const key = `${path.relative(REPO, file)}:${hit.line}`
        if (!ALLOWED.includes(key)) offenders.push(`${key}  ${hit.text.trim()}`)
      }
    }
    expect(offenders).toEqual([])
  })
})
