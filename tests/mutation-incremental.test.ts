/**
 * T-P2-97 (D-15 decision 7): the incremental exactness wrapper, scripts/mutation-incremental.mjs.
 *
 * Two layers. The rule: decideReuse on a throwaway git copy of tests/fixtures/mutation-incremental/repo, one commit per
 * change class (made with plumbing, so the working tree stays at the fixture), and the AST classification of test-file
 * edits. The evidence: real Stryker runs on that copy (about 3 s each), showing that Stryker's own incremental mode
 * keeps a stale kill after a weakened shared helper or an edited describe-level beforeEach, and that the wrapper
 * (through the fixture's stryker.config.mjs, wired like the repository's) makes those mutants re-run and survive.
 * In SPAWNING_TESTS: it starts git, the TypeScript API and Stryker.
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import {
  SIDECAR_FORMAT,
  classifyChange,
  currentVersions,
  decideReuse,
  dirtyInputs,
  incrementalOption,
  incrementalPath,
  isPackageTest,
  prepareIncremental,
  pruneSeed,
  scopeOf,
  sidecarPath,
  testLayouts,
} from "../scripts/mutation-incremental.mjs"
import { inputHash } from "../scripts/mutation-ledger.mjs"
import { outputOf, runCommand } from "./support/run-command.mjs"
import { present } from "./support/present.ts"

type Json = any
const REPO = path.resolve(import.meta.dirname, "..")
const FIXTURE = path.join(REPO, "tests/fixtures/mutation-incremental/repo")
const MODULE = pathToFileURL(path.join(REPO, "scripts/mutation-incremental.mjs")).href
const STRYKER = path.join(REPO, "node_modules/@stryker-mutator/core/bin/stryker.js")
const PKG = "demo"
const SRC = "packages/demo/src/calc.ts"
const TEST = "packages/demo/test/calc.test.ts"
const OTHER = "packages/demo/test/other.test.ts"
const GIT_ENV = { ...process.env, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "advice.detachedHead", GIT_CONFIG_VALUE_0: "false" }
const git = (root: string, ...args: string[]): string => outputOf("git", args, { cwd: root, env: GIT_ENV }).trim()

/** The fixture's test files are committed as *.test.ts.fixture (so this repository's vitest does not collect them). */
function renameFixtures(dir: string): void {
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith(".test.ts.fixture")) {
      const file = path.join(entry.parentPath, entry.name)
      renameSync(file, file.slice(0, -".fixture".length))
    }
  }
}

/** A throwaway git repository holding the fixture, with node_modules linked in (Stryker and vitest resolve from it). */
function fixtureRepo(): string {
  const root = mkdtempSync(path.join(tmpdir(), "tsl-incremental-test-"))
  cpSync(FIXTURE, root, { recursive: true })
  renameFixtures(root)
  symlinkSync(path.join(REPO, "node_modules"), path.join(root, "node_modules"))
  writeFileSync(path.join(root, ".gitignore"), "node_modules\n.reports/\n")
  git(root, "init", "-q", "-b", "main")
  git(root, "config", "user.name", "t")
  git(root, "config", "user.email", "t@t")
  git(root, "add", "-A")
  git(root, "commit", "-q", "-m", "fixture")
  return root
}

/** A commit on top of `base` writing `files` (content, or null to delete), made with plumbing and a private index. */
function commitOnto(root: string, base: string, files: Record<string, string | null | { content: string; mode: string }>): string {
  const dir = mkdtempSync(path.join(tmpdir(), "tsl-incremental-index-"))
  const env = { ...GIT_ENV, GIT_INDEX_FILE: path.join(dir, "index") }
  const run = (args: string[], input?: string) => outputOf("git", args, { cwd: root, env, input }).trim()
  try {
    run(["read-tree", base])
    for (const [file, spec] of Object.entries(files)) {
      if (spec === null) {
        run(["update-index", "--force-remove", file])
        continue
      }
      const { content, mode } = typeof spec === "string" ? { content: spec, mode: "100644" } : spec
      const blob = run(["hash-object", "-w", "--stdin"], content)
      run(["update-index", "--add", "--cacheinfo", `${mode},${blob},${file}`])
    }
    return run(["commit-tree", run(["write-tree"]), "-p", base, "-m", "probe"])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** `file` at `commit`, byte-exact (git() trims, which would drop the final newline: an edit outside every test body). */
const show = (root: string, commit: string, file: string): string => outputOf("git", ["show", `${commit}:${file}`], { cwd: root, env: GIT_ENV })
/** `file` at `commit` with `from` replaced by `to` (the replacement must apply). */
function edited(root: string, commit: string, file: string, from: string, to: string): string {
  const text = show(root, commit, file)
  if (!text.includes(from)) throw new Error(`${file} does not contain ${JSON.stringify(from)}`)
  return text.replace(from, to)
}

let root: string
let C1: string
let versions: { node: string; stryker: string | null }
/** The sidecar a run at C1 records. */
let sidecar: Json
const decide = (head: string, base: Json = sidecar, scope: Json = "full") => decideReuse(base, { commit: head, scope }, { root, pkg: PKG, versions })
const editTest = (from: string, to: string, file = TEST) => commitOnto(root, C1, { [file]: edited(root, C1, file, from, to) })

// The edits the acceptance names.
const WEAKEN_HELPER: [string, string] = ["expect(sign(value)).toBe(name)", 'expect(typeof sign(value)).toBe("string")']
const EDIT_BEFORE_EACH: [string, string] = ["below = -5", "below = 0"]
const IN_BODY: [string, string] = ['expectSign(-1, "negative")', 'expectSign(-2, "negative")']

beforeAll(() => {
  root = fixtureRepo()
  C1 = git(root, "rev-parse", "HEAD")
  versions = currentVersions(root)
  sidecar = { format: SIDECAR_FORMAT, package: PKG, commit: C1, inputHash: inputHash(root, C1, PKG, versions), scope: "full", versions }
})

afterAll(() => {
  if (root !== undefined) rmSync(root, { recursive: true, force: true })
})

describe("the AST rule: an edit is reusable only strictly inside one test body", () => {
  const BASE = [
    'import { beforeEach, describe, expect, it, test, vi } from "vitest"',
    "const check = (v: number) => expect(v).toBe(2)",
    'describe("d", () => {',
    "  beforeEach(() => { state = 1 })",
    '  it("a", () => { check(1 + 1) })',
    '  it.skip("b", () => {',
    "    check(2)",
    "  })",
    '  test.each([[1], [2]])("c %s", (n) => { check(n * 2 / n) })',
    '  it("e", () => check(2))',
    '  it("f", () => { check(2) }, () => { check(2) })',
    "})",
    "",
  ].join("\n")
  const classify = (from: string, to: string) => {
    if (!BASE.includes(from)) throw new Error(`BASE does not contain ${from}`)
    return classifyChange(BASE, BASE.replace(from, to))
  }

  it("an equal text is same; an edit inside a block body of it/it.skip/test.each is body", () => {
    expect(classifyChange(BASE, BASE)).toBe("same")
    expect(classify("check(1 + 1)", "check(2)")).toBe("body")
    expect(classify("    check(2)\n", "    check(2)\n    check(1 + 1)\n")).toBe("body")
    expect(classify("check(n * 2 / n)", "check(2)")).toBe("body")
  })

  it("an edit to a helper, an import, a hook, a title, a table or an expression body is outside", () => {
    expect(classify("toBe(2)", "toBeDefined()")).toBe("outside")
    expect(classify("test, vi }", "test }")).toBe("outside")
    expect(classify("state = 1", "state = 2")).toBe("outside")
    expect(classify('it("a"', 'it("a2"')).toBe("outside")
    expect(classify("[[1], [2]]", "[[1]]")).toBe("outside")
    // An expression-bodied test has no block body: never reusable.
    expect(classify("check(2))", "check(1 + 1))")).toBe("outside")
    // A call with two function arguments is not a recognised test: its bodies are outside text.
    expect(classify('it("f", () => { check(2) }', 'it("f", () => { check(1 + 1) }')).toBe("outside")
  })

  it("an added or removed test, or an edit spanning two bodies, is outside", () => {
    expect(classify('  it("e"', '  it("new", () => { check(2) })\n  it("e"')).toBe("outside")
    expect(classify('  it("a", () => { check(1 + 1) })\n', "")).toBe("outside")
    expect(classify(' check(1 + 1) })\n  it.skip("b", () => {\n    check(2)', " check(2)")).toBe("outside")
  })

  it("a body edit that adds or removes a mock call, or leaves a side unparsable, is outside", () => {
    expect(classify("check(1 + 1)", 'vi.mock("x"); check(2)')).toBe("outside")
    expect(classify("check(1 + 1)", 'vi.doMock("x"); check(2)')).toBe("outside")
    expect(classify("check(1 + 1)", "check(1 + ")).toBe("outside")
  })

  it("the layout splits a file into the text outside the bodies and the bodies, in source order", () => {
    const [layout] = testLayouts(['it("a", () => {x})\ntest("b", function () {y}, 1000)\nbeforeEach(() => {z})\n'])
    expect(layout).toEqual({ outside: ['it("a", () => {', '})\ntest("b", function () {', "}, 1000)\nbeforeEach(() => {z})\n"], bodies: ["x", "y"], errors: 0 })
  })
})

describe("decideReuse: keep, prune(testFiles) or cold", () => {
  it("a resume at an identical input hash keeps the seed", () => {
    expect(decide(C1)).toMatchObject({ kind: "keep" })
    // A plan-only commit changes no input: the hash is identical.
    expect(decide(commitOnto(root, C1, { ".plan/notes.md": "# changed\n" }))).toMatchObject({ kind: "keep" })
    // The hash decides a resume, not the commit: a seed whose commit is gone (a rebase) still resumes at equal inputs.
    expect(decide(C1, { ...sidecar, commit: "1".repeat(40) })).toMatchObject({ kind: "keep" })
  })

  it("an in-body-only edit keeps the seed", () => {
    expect(decide(editTest(...IN_BODY))).toMatchObject({ kind: "keep" })
    // Several in-body edits in two test files, and a mode-only change, still keep it.
    const head = commitOnto(root, C1, {
      [TEST]: edited(root, C1, TEST, ...IN_BODY),
      [OTHER]: { content: edited(root, C1, OTHER, "sign(1000)", "sign(999)"), mode: "100755" },
    })
    expect(decide(head)).toMatchObject({ kind: "keep" })
  })

  it("a weakened shared assertion helper prunes that test file only", () => {
    expect(decide(editTest(...WEAKEN_HELPER))).toEqual({ kind: "prune", testFiles: [TEST], reason: "1 test file(s) changed outside a test body" })
  })

  it("an edited describe-level beforeEach prunes that test file", () => {
    expect(decide(editTest(...EDIT_BEFORE_EACH))).toMatchObject({ kind: "prune", testFiles: [TEST] })
  })

  it("an import, a top-level vi.mock, a renamed, added or removed test prunes the file; in-body edits elsewhere do not", () => {
    for (const [from, to] of [
      ['import { clamp, sign } from "../src/calc.ts"', 'import { clamp, sign } from "../src/calc.ts"\nimport { twice } from "./support/helpers.ts"'],
      ["let below = 0", 'vi.mock("../src/calc.ts")\nlet below = 0'],
      ['it("names zero non-negative"', 'it("names zero as non-negative"'],
      ['  it("keeps a value inside the range"', '  it("keeps zero", () => {\n    expect(clamp(0, 0, 10)).toBe(0)\n  })\n\n  it("keeps a value inside the range"'],
      ['  it("names zero non-negative", () => {\n    expectSign(0, "non-negative")\n  })\n', ""],
    ] as const) {
      expect([from, decide(editTest(from, to))]).toMatchObject([from, { kind: "prune", testFiles: [TEST] }])
    }
    const head = commitOnto(root, C1, { [TEST]: edited(root, C1, TEST, ...WEAKEN_HELPER), [OTHER]: edited(root, C1, OTHER, "sign(1000)", "sign(999)") })
    expect(decide(head)).toMatchObject({ kind: "prune", testFiles: [TEST] })
  })

  it("each invalidating path class forces a cold run", () => {
    const classes: Record<string, Record<string, string | null>> = {
      "package src": { [SRC]: edited(root, C1, SRC, "value >= 0", "value > -1") },
      "workspace-dependency src": { "packages/dep/src/dep.ts": "export const one = (): number => 1 + 0\n" },
      "test support": { "packages/demo/test/support/helpers.ts": "export const twice = (value: number): number => value + value\n" },
      fixtures: { "packages/demo/test/fixtures/input.json": '{ "value": 2 }\n' },
      "vitest setup": { "vitest.setup.mjs": "export const setUp = true\n" },
      "vitest config": { "vitest.config.mjs": `${show(root, C1, "vitest.config.mjs")}// edited\n` },
      "stryker config": { "stryker.config.mjs": `${show(root, C1, "stryker.config.mjs")}// edited\n` },
      "stryker gate data": { "stryker.config.gate.mjs": 'export const PACKAGES = ["demo", "dep"]\n' },
      "skip list": { "stryker.config.skip.json": '{ "demo": ["calc > names zero non-negative"] }\n' },
      register: { ".plan/mutation-equivalents.json": '{ "format": "tsl-mutation-equivalents/1", "entries": [ ] }\n' },
      lockfile: { "pnpm-lock.yaml": "lockfileVersion: '9.1'\n" },
      "another package's test": { "packages/dep/test/dep.test.ts": edited(root, C1, "packages/dep/test/dep.test.ts", "toBe(1)", "toBe(1 + 0)") },
      "an added test file": { "packages/demo/test/new.test.ts": 'import { it } from "vitest"\nit("x", () => {})\n' },
      "a deleted test file": { [OTHER]: null },
    }
    for (const [name, files] of Object.entries(classes)) {
      // Each class with an in-body-only test edit beside it: the test edit alone would keep the seed.
      const head = commitOnto(root, C1, { [TEST]: edited(root, C1, TEST, ...IN_BODY), ...files })
      expect([name, decide(head).kind]).toEqual([name, "cold"])
    }
  })

  it("a version change forces a cold run", () => {
    const head = editTest(...IN_BODY)
    expect(decideReuse(sidecar, { commit: head, scope: "full" }, { root, pkg: PKG, versions: { ...versions, stryker: "10.1.2" } })).toMatchObject({ kind: "cold" })
    expect(decideReuse(sidecar, { commit: C1, scope: "full" }, { root, pkg: PKG, versions: { ...versions, node: "v0.0.0" } })).toMatchObject({ kind: "cold" })
  })

  it("a missing, malformed or foreign sidecar, an unknown commit or another mutate scope forces a cold run", () => {
    const head = editTest(...IN_BODY)
    for (const [base, reason] of [
      [null, "no sidecar records the seed's commit"],
      ["not a record", "no sidecar records the seed's commit"],
      [{ ...sidecar, format: "other/1" }, `the sidecar is not a ${SIDECAR_FORMAT} record`],
      [{ ...sidecar, package: "dep" }, 'the sidecar is of package "dep", not "demo"'],
      [{ ...sidecar, commit: "HEAD" }, "the sidecar names no commit"],
      [{ ...sidecar, inputHash: "" }, "the sidecar records no input hash"],
      [{ ...sidecar, scope: 3 }, "the sidecar records no mutate scope"],
      [{ ...sidecar, scope: ["a", 3] }, "the sidecar records no mutate scope"],
      [{ ...sidecar, commit: "0".repeat(40) }, `the seed's commit ${"0".repeat(40)} is not in this repository`],
      [{ ...sidecar, inputHash: "f".repeat(64) }, expect.stringMatching(/^the seed's input hash is not /)],
      [{ ...sidecar, scope: [SRC] }, `the seed's mutate scope ["${SRC}"] is not this run's "full"`],
    ] as const) {
      expect([base, decide(head, base)]).toEqual([base, { kind: "cold", reason }])
    }
    expect(decide(head, { ...sidecar, scope: [SRC] }, [SRC])).toMatchObject({ kind: "keep" })
  })

  it("only the package's own *.test.ts files outside fixtures are test files of the rule", () => {
    expect(isPackageTest("demo", TEST)).toBe(true)
    expect(isPackageTest("demo", "packages/demo/test/deep/x.test.ts")).toBe(true)
    expect(isPackageTest("demo", "packages/dep/test/dep.test.ts")).toBe(false)
    expect(isPackageTest("demo", "packages/demo/test/support/helpers.ts")).toBe(false)
    expect(isPackageTest("demo", "packages/demo/test/fixtures/x.test.ts")).toBe(false)
    expect(isPackageTest("demo", "tests/demo.test.ts")).toBe(false)
    expect(scopeOf(undefined)).toBe("full")
    expect(scopeOf([])).toBe("full")
    expect(scopeOf([SRC])).toEqual([SRC])
  })
})

describe("pruneSeed", () => {
  const seed = {
    files: {
      [SRC]: {
        source: "s",
        mutants: [
          { id: "1", status: "Killed", killedBy: ["t1"], coveredBy: ["t1", "t3"] },
          { id: "2", status: "Killed", killedBy: ["t3"], coveredBy: ["t1", "t3"] },
          { id: "3", status: "Survived", coveredBy: ["t1"] },
          { id: "4", status: "Killed", killedBy: ["t2", "t3"] },
        ],
      },
    },
    testFiles: {
      [TEST]: { source: "a", tests: [{ id: "t1", name: "a" }, { id: "t2", name: "b" }] },
      [OTHER]: { source: "b", tests: [{ id: "t3", name: "c" }] },
    },
  }

  it("drops the file's testFiles entry and every mutant one of its tests killed", () => {
    const { seed: pruned, tests, mutants } = pruneSeed(seed, [TEST])
    expect(Object.keys(pruned.testFiles)).toEqual([OTHER])
    expect(pruned.files[SRC].mutants.map((mutant: Json) => mutant.id)).toEqual(["2", "3"])
    expect([tests, mutants]).toEqual([2, 2])
    // The input is not modified.
    expect(seed.files[SRC].mutants).toHaveLength(4)
  })

  it("matches an absolute testFiles key against the repository-relative path", () => {
    const absolute = { ...seed, testFiles: { [path.join("/r", TEST)]: seed.testFiles[TEST], [OTHER]: seed.testFiles[OTHER] } }
    expect(Object.keys(pruneSeed(absolute, [TEST], "/r").seed.testFiles)).toEqual([OTHER])
  })
})

describe("prepareIncremental and the stryker.config option", () => {
  const seedFile = () => path.join(root, incrementalPath(PKG))
  const sidecarFile = () => path.join(root, sidecarPath(PKG))
  const writeSeed = () => writeFileSync(seedFile(), JSON.stringify({ files: {}, testFiles: {} }))
  const lines: string[] = []
  const prepare = () => prepareIncremental({ root, pkg: PKG, versions, log: (line: string) => lines.push(line) })

  it("with no seed runs cold and records HEAD in the sidecar", () => {
    rmSync(path.join(root, ".reports"), { recursive: true, force: true })
    expect(prepare()).toMatchObject({ kind: "cold", reason: "no seed (incremental.json) exists" })
    expect(JSON.parse(readFileSync(sidecarFile(), "utf8"))).toEqual(sidecar)
    expect(lines.at(-1)).toBe("mutation-incremental: demo: cold: no seed (incremental.json) exists")
  })

  it("with a seed and the sidecar at HEAD keeps the seed (resume)", () => {
    writeSeed()
    expect(prepare()).toMatchObject({ kind: "keep" })
    expect(existsSync(seedFile())).toBe(true)
  })

  it("with uncommitted input changes runs cold, deletes the seed and leaves no sidecar", () => {
    writeSeed()
    writeFileSync(path.join(root, "packages/demo/test/support/scratch.ts"), "export {}\n")
    // An untracked planning file is not an input: it alone would not make the tree dirty.
    writeFileSync(path.join(root, ".plan/scratch.md"), "notes\n")
    try {
      expect(dirtyInputs(root)).toEqual(["packages/demo/test/support/scratch.ts"])
      expect(prepare()).toMatchObject({ kind: "cold" })
      expect([existsSync(seedFile()), existsSync(sidecarFile())]).toEqual([false, false])
    } finally {
      rmSync(path.join(root, "packages/demo/test/support/scratch.ts"))
      rmSync(path.join(root, ".plan/scratch.md"))
    }
    expect(dirtyInputs(root)).toEqual([])
  })

  it("without a sidecar deletes the seed (cold)", () => {
    writeSeed()
    rmSync(sidecarFile(), { force: true })
    expect(prepare()).toMatchObject({ kind: "cold", reason: "no sidecar records the seed's commit" })
    expect(existsSync(seedFile())).toBe(false)
  })

  it("outside a git repository runs cold without a valid decision", () => {
    const bare = mkdtempSync(path.join(tmpdir(), "tsl-incremental-nogit-"))
    // TMPDIR may lie inside a git worktree: stop git's search for a repository at the directory above.
    const ceiling = process.env.GIT_CEILING_DIRECTORIES
    process.env.GIT_CEILING_DIRECTORIES = path.dirname(bare)
    try {
      const decision = prepareIncremental({ root: bare, pkg: PKG, versions, log: () => undefined })
      expect(decision.kind).toBe("cold")
      expect(decision.reason).toMatch(/^no valid decision/)
      expect(existsSync(path.join(bare, sidecarPath(PKG)))).toBe(false)
    } finally {
      if (ceiling === undefined) delete process.env.GIT_CEILING_DIRECTORIES
      else process.env.GIT_CEILING_DIRECTORIES = ceiling
      rmSync(bare, { recursive: true, force: true })
    }
  })

  it("an error after HEAD is read runs cold, deletes the seed and leaves no sidecar", () => {
    writeSeed()
    writeFileSync(sidecarFile(), JSON.stringify(sidecar))
    const decision = prepareIncremental({ root, pkg: PKG, versions, log: () => undefined, decide: () => {
      throw new Error("git show failed\nmore")
    } })
    expect(decision).toEqual({ kind: "cold", reason: "no valid decision (git show failed)" })
    expect([existsSync(seedFile()), existsSync(sidecarFile())]).toEqual([false, false])
  })

  it("an unparsable seed that must be pruned is deleted instead (cold)", () => {
    const head = editTest(...WEAKEN_HELPER)
    git(root, "checkout", "-q", head)
    try {
      mkdirSync(path.dirname(seedFile()), { recursive: true })
      writeFileSync(seedFile(), "{ not json")
      writeFileSync(sidecarFile(), JSON.stringify(sidecar))
      const decision = prepare()
      expect(decision.kind).toBe("cold")
      expect(decision.reason).toMatch(/^the seed could not be pruned/)
      expect(existsSync(seedFile())).toBe(false)
      expect(JSON.parse(readFileSync(sidecarFile(), "utf8")).commit).toBe(head)
    } finally {
      git(root, "checkout", "-q", "main")
    }
  })

  it("a seed to prune loses the file's tests and kills; the sidecar moves to HEAD", () => {
    const head = editTest(...WEAKEN_HELPER)
    git(root, "checkout", "-q", head)
    try {
      const seed = {
        files: { [SRC]: { source: "s", mutants: [{ id: "1", status: "Killed", killedBy: ["t1"] }, { id: "2", status: "Killed", killedBy: ["t2"] }] } },
        testFiles: { [TEST]: { source: "a", tests: [{ id: "t1", name: "a" }] }, [OTHER]: { source: "b", tests: [{ id: "t2", name: "b" }] } },
      }
      writeFileSync(seedFile(), JSON.stringify(seed))
      writeFileSync(sidecarFile(), JSON.stringify(sidecar))
      expect(prepare()).toMatchObject({ kind: "prune", testFiles: [TEST] })
      const pruned = JSON.parse(readFileSync(seedFile(), "utf8"))
      expect([Object.keys(pruned.testFiles), pruned.files[SRC].mutants.map((mutant: Json) => mutant.id)]).toEqual([[OTHER], ["2"]])
      expect(JSON.parse(readFileSync(sidecarFile(), "utf8"))).toMatchObject({ commit: head, inputHash: inputHash(root, head, PKG, versions) })
      expect(lines.at(-1)).toBe(`mutation-incremental: demo: prune ${TEST}: 1 test file(s) changed outside a test body; removed 1 test(s) and 1 mutant(s) they killed from the seed`)
    } finally {
      git(root, "checkout", "-q", "main")
    }
  })

  it("the option is false and touches nothing unless TSL_STRYKER_INCREMENTAL is 1", () => {
    const calls: Json[] = []
    const fake = (options: Json) => {
      calls.push(options)
      return { kind: "keep", reason: "" }
    }
    expect(incrementalOption({ env: {}, root, pkg: PKG, narrowed: [], prepare: fake })).toBe(false)
    expect(incrementalOption({ env: { TSL_STRYKER_INCREMENTAL: "true" }, root, pkg: PKG, narrowed: [], prepare: fake })).toBe(false)
    expect(calls).toEqual([])
    expect(incrementalOption({ env: { TSL_STRYKER_INCREMENTAL: "1" }, root, pkg: PKG, narrowed: [SRC], prepare: fake })).toBe(true)
    expect(calls).toEqual([{ root, pkg: PKG, scope: [SRC] }])
  })
})

describe("real Stryker runs: the stale kill Stryker keeps, and the re-run the wrapper forces", () => {
  type Run = { report: Json; log: string }
  let e2e: string
  let cold: Run
  const outcomes: Record<string, Run> = {}

  /** One Stryker run in the e2e repository at its checked-out commit; `raw` bypasses the wrapper. */
  function stryker(raw: boolean): Run {
    const { code, stdout, stderr } = runCommand(process.execPath, [STRYKER, "run", "stryker.config.mjs"], {
      cwd: e2e,
      limitMs: 300_000,
      env: { ...process.env, TSL_STRYKER_INCREMENTAL: "1", TSL_INCREMENTAL_MODULE: MODULE, DEMO_RAW: raw ? "1" : "0" },
    })
    if (code !== 0) throw new Error(`stryker exited ${code}:\n${stdout}\n${stderr}`)
    return { report: JSON.parse(readFileSync(path.join(e2e, ".reports/tmp/stryker/demo/mutation.json"), "utf8")), log: `${stdout}\n${stderr}` }
  }

  const statusOf = (report: Json, line: number, replacement?: string): string[] =>
    report.files[SRC].mutants.filter((mutant: Json) => mutant.location.start.line === line && (replacement === undefined || mutant.replacement === replacement)).map((mutant: Json) => mutant.status)

  beforeAll(() => {
    e2e = fixtureRepo()
    const c1 = git(e2e, "rev-parse", "HEAD")
    cold = stryker(false)
    const seed = readFileSync(path.join(e2e, incrementalPath(PKG)), "utf8")
    const side = readFileSync(path.join(e2e, sidecarPath(PKG)), "utf8")
    const commits: Record<string, string> = {
      helper: commitOnto(e2e, c1, { [TEST]: edited(e2e, c1, TEST, ...WEAKEN_HELPER) }),
      beforeEach: commitOnto(e2e, c1, { [TEST]: edited(e2e, c1, TEST, ...EDIT_BEFORE_EACH) }),
      inBody: commitOnto(e2e, c1, { [TEST]: edited(e2e, c1, TEST, ...IN_BODY) }),
    }
    for (const [name, commit] of Object.entries(commits)) {
      git(e2e, "checkout", "-q", commit)
      for (const raw of name === "inBody" ? [false] : [true, false]) {
        writeFileSync(path.join(e2e, incrementalPath(PKG)), seed)
        writeFileSync(path.join(e2e, sidecarPath(PKG)), side)
        outcomes[`${name}:${raw ? "raw" : "wrapped"}`] = stryker(raw)
      }
    }
  }, 900_000)

  afterAll(() => {
    if (e2e !== undefined) rmSync(e2e, { recursive: true, force: true })
  })

  it("the cold run at the fixture kills the mutants the edits weaken and records the sidecar", () => {
    expect(statusOf(cold.report, 4).length).toBeGreaterThan(2)
    expect(new Set(statusOf(cold.report, 4))).toEqual(new Set(["Killed"]))
    expect(statusOf(cold.report, 8, "false")).toEqual(["Killed"])
    expect(cold.log).toMatch(/mutation-incremental: demo: cold: no seed/)
  })

  it("a weakened shared assertion helper: Stryker alone keeps sign's kills; the wrapper re-runs them and they survive", () => {
    // sign is on line 4 of calc.ts: its mutants are killed only through the helper the edit weakens.
    expect(statusOf(present(outcomes["helper:raw"]).report, 4).length).toBeGreaterThan(0)
    expect(new Set(statusOf(present(outcomes["helper:raw"]).report, 4))).toEqual(new Set(["Killed"]))
    expect(present(outcomes["helper:wrapped"]).log).toContain(`mutation-incremental: demo: prune ${TEST}`)
    expect(statusOf(present(outcomes["helper:wrapped"]).report, 4)).toContain("Survived")
  })

  it("an edited describe-level beforeEach: Stryker alone keeps the lower-bound kill; the wrapper re-runs it and it survives", () => {
    // `if (value < low)` on line 8 mutated to `if (false)` is killed only by the value the beforeEach set (-5, now 0).
    expect(statusOf(present(outcomes["beforeEach:raw"]).report, 8, "false")).toEqual(["Killed"])
    expect(present(outcomes["beforeEach:wrapped"]).log).toContain(`mutation-incremental: demo: prune ${TEST}`)
    expect(statusOf(present(outcomes["beforeEach:wrapped"]).report, 8, "false")).toEqual(["Survived"])
  })

  it("an in-body-only edit keeps the seed: results are reused and the statuses stay exact", () => {
    const run = present(outcomes["inBody:wrapped"])
    expect(run.log).toMatch(/mutation-incremental: demo: keep: /)
    const reused = /(\d+) of (\d+) mutant result\(s\) are reused/.exec(run.log)
    expect(reused).not.toBeNull()
    expect(Number(reused?.[1])).toBeGreaterThan(0)
    // Exact: every status equals the cold run's (the edited test still kills what it killed).
    const statuses = (report: Json) => report.files[SRC].mutants.map((mutant: Json) => `${mutant.location.start.line}:${mutant.location.start.column} ${mutant.replacement} ${mutant.status}`).sort()
    expect(statuses(run.report)).toEqual(statuses(cold.report))
  })
})
