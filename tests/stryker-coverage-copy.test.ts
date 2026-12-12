import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"

/**
 * T-P2-103 (D-15 clause 13): @stryker-mutator/vitest-runner 10.1.1's setup file stored the worker's whole, cumulative
 * coverage map in every test file's meta. In one shared worker (`isolate: false`) the run then held a copy per file of a
 * map that grows with every file (front's dry run passed 14 GB, T-P2-102 Finding 1), and the runner's merge summed each
 * earlier file's hit counts once more per later file. The pnpm patch stores only the hits since the previous file and
 * empties the map in place. This file evaluates the installed setup file with stand-in vitest hooks: no process starts.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const manifest = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8")) as {
  devDependencies: Record<string, string>
  pnpm?: { patchedDependencies?: Record<string, string> }
}
const RUNNER = "@stryker-mutator/vitest-runner"
const runnerDir = path.dirname(createRequire(path.join(ROOT, "package.json")).resolve(`${RUNNER}/package.json`))
const SETUP = path.join(runnerDir, "dist/src/stryker-setup.js")

type Hook = (context: unknown, suite: { meta: Record<string, unknown> }) => void
type Coverage = { static: Record<string, number>; perTest: Record<string, Record<string, number>> }

/** One worker that runs `files` in turn without isolation: one global namespace, the setup file evaluated once per file
 * (vitest re-runs setup files per test file), and the instrumenter's cover helper, which captures the coverage object
 * once per module, so an in-place reset is the only one a cached module sees. */
function sharedWorker(
  files: ReadonlyArray<{ readonly name: string; readonly load: string[]; readonly tests: Record<string, string[]> }>,
  run: { readonly mode: "dry-run" | "mutant"; readonly mutantActivation: "runtime" | "static" } = { mode: "dry-run", mutantActivation: "runtime" },
) {
  const source = readFileSync(SETUP, "utf8")
  const importLine = /^import\s*\{[^}]*\}\s*from\s*'vitest';$/m
  expect(source, "the setup file imports its hooks from vitest in one statement").toMatch(importLine)
  const body = source.replace(importLine, "const { beforeEach, afterAll, beforeAll, afterEach, inject } = hooks;")
  const namespace = "__stryker_test__"
  const g = globalThis as Record<string, unknown>
  delete g[namespace]
  const provided: Record<string, unknown> = { globalNamespace: namespace, ...run, activeMutant: "7", hitLimit: undefined, isGreaterThanVitest4Point1: true, testNameSeparator: " " }
  let cover: ((...ids: string[]) => void) | undefined
  const metas: Array<Record<string, unknown>> = []
  /** The active mutant at each file's load (its collection) and in each of its tests. */
  const active: Array<[string, unknown]> = []
  /** Whether the namespace holds a coverage object after each file. */
  const coverageExists: boolean[] = []
  try {
    for (const file of files) {
      const each: Array<(context: { task: unknown }) => void> = []
      const afterEach: Array<() => void> = []
      const afterAll: Hook[] = []
      const beforeAll: Array<() => void> = []
      const hooks = {
        inject: (key: string) => provided[key],
        beforeAll: (fn: () => void) => beforeAll.push(fn),
        beforeEach: (fn: (context: { task: unknown }) => void) => each.push(fn),
        afterEach: (fn: () => void) => afterEach.push(fn),
        afterAll: (fn: Hook) => afterAll.push(fn),
      }
      new Function("hooks", body)(hooks)
      const ns = g[namespace] as { mutantCoverage?: Coverage; currentTestId?: string; activeMutant?: string }
      // stryCov_9fa48 of @stryker-mutator/instrumenter 10.1.1: the coverage object is created when the first
      // instrumented module runs (never before), then captured and cached with its module. A file that loads no
      // instrumented module and whose tests hit nothing leaves the namespace without coverage.
      const hit = (...ids: string[]) => {
        if (ids.length === 0) return
        cover ??= (() => {
          const cov = ns.mutantCoverage ?? (ns.mutantCoverage = { static: {}, perTest: {} })
          return (...hits: string[]) => {
            let c = cov.static
            if (ns.currentTestId) c = cov.perTest[ns.currentTestId] = cov.perTest[ns.currentTestId] ?? {}
            for (const id of hits) c[id] = (c[id] ?? 0) + 1
          }
        })()
        cover(...ids)
      }
      hit(...file.load)
      active.push([`${file.name} load`, ns.activeMutant])
      for (const fn of beforeAll) fn()
      for (const [test, ids] of Object.entries(file.tests)) {
        const task = { name: test, file: { filepath: file.name }, suite: undefined }
        for (const fn of each) fn({ task })
        hit(...ids)
        active.push([`${file.name}#${test}`, ns.activeMutant])
        for (const fn of afterEach) fn()
      }
      const meta: Record<string, unknown> = {}
      for (const fn of afterAll) fn({}, { meta })
      metas.push(structuredClone(meta))
      coverageExists.push(ns.mutantCoverage !== undefined)
    }
  } finally {
    delete g[namespace]
  }
  return { coverage: metas.map((meta) => meta.mutantCoverage as Coverage | undefined), metas, active, coverageExists }
}

describe("the vitest runner's per-file coverage copy (T-P2-103)", () => {
  it("is patched by a pnpm patch pinned to the installed runner version (a Stryker bump re-runs the equivalence comparison)", () => {
    const version = manifest.devDependencies[RUNNER]
    expect(version, "the runner is pinned exactly").toMatch(/^\d+\.\d+\.\d+$/)
    const patches = manifest.pnpm?.patchedDependencies ?? {}
    const key = `${RUNNER}@${version}`
    expect(
      Object.keys(patches).filter((name) => name.startsWith(`${RUNNER}@`)),
      "the patch is registered for the installed version; after a bump, re-run .reports/tsl/mutation-cost/coverage-copy-fix.md's comparison before moving the patch",
    ).toEqual([key])
    const patch = readFileSync(path.join(ROOT, patches[key]!), "utf8")
    expect(patch).toContain("dist/src/stryker-setup.js")
    expect(JSON.parse(readFileSync(path.join(runnerDir, "package.json"), "utf8")).version).toBe(version)
  })

  it("in one shared worker each file's meta holds only its own hits (so the runner's per-test merge counts each hit once)", () => {
    const { coverage: metas } = sharedWorker([
      { name: "/a.test.ts", load: ["s1"], tests: { one: ["1", "2"], two: ["2"] } },
      { name: "/b.test.ts", load: ["s2"], tests: { three: ["1"] } },
      { name: "/c.test.ts", load: [], tests: { four: ["3", "3"] } },
    ])
    expect(metas).toEqual([
      { static: { s1: 1 }, perTest: { "/a.test.ts#one": { 1: 1, 2: 1 }, "/a.test.ts#two": { 2: 1 } } },
      { static: { s2: 1 }, perTest: { "/b.test.ts#three": { 1: 1 } } },
      { static: {}, perTest: { "/c.test.ts#four": { 3: 2 } } },
    ])
  })

  it("a file whose tests hit nothing still reports its load-time hits, and none of an earlier file's", () => {
    const { coverage: metas } = sharedWorker([
      { name: "/a.test.ts", load: ["s1", "s1"], tests: { one: ["1"] } },
      { name: "/b.test.ts", load: ["s3"], tests: { quiet: [] } },
    ])
    expect(metas[1]).toEqual({ static: { s3: 1 }, perTest: {} })
    expect(metas[0]?.static).toEqual({ s1: 2 })
  })

  it("a file that loads no instrumented module and hits nothing, run before any coverage exists, stores no coverage and does not fail", () => {
    // A worker's first test file may read sources as text only: the namespace then has no coverage object when its
    // afterAll runs, and taking the coverage must not throw (the file would fail the dry run).
    const { metas, coverage, coverageExists } = sharedWorker([
      { name: "/text.test.ts", load: [], tests: { reads: [], parses: [] } },
      { name: "/a.test.ts", load: ["s1"], tests: { one: ["1"] } },
      { name: "/b.test.ts", load: ["s2"], tests: { two: ["2"] } },
    ])
    expect(coverageExists, "no coverage object exists until the second file loads an instrumented module").toEqual([false, true, true])
    expect(metas[0]).toHaveProperty("mutantCoverage", undefined)
    expect(coverage.slice(1)).toEqual([
      { static: { s1: 1 }, perTest: { "/a.test.ts#one": { 1: 1 } } },
      { static: { s2: 1 }, perTest: { "/b.test.ts#two": { 2: 1 } } },
    ])
  })

  it("a runtime-activated mutant is active in every test of each file: the next file loads without it, as with isolation", () => {
    const files = [
      { name: "/a.test.ts", load: [], tests: { one: [], two: [], three: [] } },
      { name: "/b.test.ts", load: [], tests: { four: [], five: [] } },
    ]
    expect(sharedWorker(files, { mode: "mutant", mutantActivation: "runtime" }).active).toEqual([
      ["/a.test.ts load", undefined],
      ["/a.test.ts#one", "7"],
      ["/a.test.ts#two", "7"],
      ["/a.test.ts#three", "7"],
      ["/b.test.ts load", undefined],
      ["/b.test.ts#four", "7"],
      ["/b.test.ts#five", "7"],
    ])
  })

  it("a statically activated mutant stays active from every file's load on (unchanged by the patch)", () => {
    const files = [
      { name: "/a.test.ts", load: [], tests: { one: [] } },
      { name: "/b.test.ts", load: [], tests: { two: [] } },
    ]
    expect(sharedWorker(files, { mode: "mutant", mutantActivation: "static" }).active.map(([, mutant]) => mutant)).toEqual(["7", "7", "7", "7"])
  })
})

/**
 * T-P2-141 (D-15 Decision 13): @stryker-mutator/core 10.1.1 returned the dry run's result from the test-runner child as
 * one IPC message, `JSON.stringify`ed whole (`child-process-proxy-worker.js` `serialize`). Front's per-test coverage grew
 * past what V8 can stringify into one string, and the child aborted ("Zone Allocation failed") after a complete dry run.
 * The pnpm patch on core writes the coverage to a temp file, one line per test, and the parent rebuilds it. These tests
 * load the installed worker and proxy classes with stand-ins for the test runner and the child process: no process starts.
 */
const CORE = "@stryker-mutator/core"
const coreDir = path.dirname(createRequire(path.join(ROOT, "package.json")).resolve(`${CORE}/package.json`))
const coreModule = async (file: string) => import(pathToFileURL(path.join(coreDir, "dist/src/test-runner", file)).href)

type DryRunResult = { status: string; tests?: unknown[]; mutantCoverage?: unknown; errorMessage?: string }

/** The worker in the child, with a test runner that returns `result`; then the IPC hop (serialize/deserialize as
 * child-process-proxy-worker.js does); then the proxy in the parent. Returns the message and the parent's result. */
async function overIpc(result: DryRunResult) {
  const { ChildProcessTestRunnerWorker } = await coreModule("child-process-test-runner-worker.js")
  const { ChildProcessTestRunnerProxy } = await coreModule("child-process-test-runner-proxy.js")
  const runner = { dryRun: async () => structuredClone(result), mutantRun: async () => ({}), capabilities: () => ({}) }
  const worker = new ChildProcessTestRunnerWorker({ testRunner: "stand-in" }, { create: () => runner })
  const message = JSON.stringify(await worker.dryRun({ coverageAnalysis: "perTest" }))
  const proxy = Object.create(ChildProcessTestRunnerProxy.prototype) as { worker: unknown; dryRun: (options: unknown) => Promise<DryRunResult> }
  proxy.worker = { proxy: { dryRun: async () => JSON.parse(message) } }
  return { message, parsed: JSON.parse(message) as DryRunResult, received: await proxy.dryRun({ coverageAnalysis: "perTest" }) }
}

const TESTS = [{ id: "a.test.ts#one", name: "one", status: "success", timeSpentMs: 1 }]

/** `tests` tests covering `mutants` mutants each (ids offset per test), test names with characters JSON must escape. */
function coverage(tests: number, mutants: number) {
  const perTest: Record<string, Record<string, number>> = {}
  for (let t = 0; t < tests; t++) {
    const hits: Record<string, number> = {}
    for (let m = 0; m < mutants; m++) hits[String(t + m)] = 1 + ((t * 31 + m) % 7)
    perTest[`packages/front/test/x${t}.test.ts#λ case ${t} "quoted"\n\u2028 ${"é".repeat(t % 3)}`] = hits
  }
  perTest["packages/front/test/empty.test.ts#reaches nothing"] = {}
  return { static: { "0": 3, "17": 1 }, perTest }
}

describe("the dry run's coverage hand-over from the test-runner child (T-P2-141)", () => {
  it("is patched by a pnpm patch pinned to the installed core version (a Stryker bump re-checks it)", () => {
    const version = manifest.devDependencies[CORE]
    expect(version, "core is pinned exactly").toMatch(/^\d+\.\d+\.\d+$/)
    const patches = manifest.pnpm?.patchedDependencies ?? {}
    const key = `${CORE}@${version}`
    expect(
      Object.keys(patches).filter((name) => name.startsWith(`${CORE}@`)),
      "the patch is registered for the installed version; after a bump, port it (patches/README.md) or drop it if upstream fixed the hand-over",
    ).toEqual([key])
    const patch = readFileSync(path.join(ROOT, patches[key]!), "utf8")
    for (const file of ["child-process-test-runner-worker.js", "child-process-test-runner-proxy.js", "dry-run-coverage-file.js"]) {
      expect(patch).toContain(`dist/src/test-runner/${file}`)
    }
    expect(JSON.parse(readFileSync(path.join(coreDir, "package.json"), "utf8")).version).toBe(version)
  })

  it("the parent receives the coverage the runner returned, equal and in the same key order, and the file is removed", async () => {
    // 400 tests x 4,000 mutants: about 15 MB of lines, more than one 8 MB write chunk of the spill.
    const mutantCoverage = coverage(400, 4_000)
    const result = { status: "complete", tests: TESTS, mutantCoverage }
    const { parsed, received } = await overIpc(result)
    const marker = parsed.mutantCoverage as { spilledTo: string }
    expect(Object.keys(marker)).toEqual(["spilledTo"])
    expect(JSON.stringify(mutantCoverage).length, "the coverage is larger than one write chunk").toBeGreaterThan(8 * 1024 * 1024)
    expect(existsSync(marker.spilledTo), "the parent deletes the file it read").toBe(false)
    expect(existsSync(path.dirname(marker.spilledTo)), "and its directory").toBe(false)
    expect(received).toEqual(result)
    expect(JSON.stringify(received), "same key order as the runner's object").toBe(JSON.stringify(result))
  })

  it("the IPC message does not grow with the coverage", async () => {
    const small = await overIpc({ status: "complete", tests: TESTS, mutantCoverage: coverage(2, 10) })
    const large = await overIpc({ status: "complete", tests: TESTS, mutantCoverage: coverage(400, 2_000) })
    expect(large.received.mutantCoverage).toEqual(coverage(400, 2_000))
    const spillPath = (m: DryRunResult) => (m.mutantCoverage as { spilledTo: string }).spilledTo
    expect(large.message.length - spillPath(large.parsed).length).toBe(small.message.length - spillPath(small.parsed).length)
    expect(large.message.length).toBeLessThan(1_000)
  })

  it("a dry run without coverage, or one that did not complete, crosses as before", async () => {
    const noCoverage = { status: "complete", tests: TESTS }
    expect((await overIpc(noCoverage)).received).toEqual(noCoverage)
    const errored = { status: "error", errorMessage: "boom" }
    expect((await overIpc(errored)).received).toEqual(errored)
    const timedOut = { status: "timeout", mutantCoverage: coverage(1, 1) }
    const { parsed, received } = await overIpc(timedOut)
    expect(parsed, "only a complete run's coverage is spilled").toEqual(timedOut)
    expect(received).toEqual(timedOut)
  })

  it("the parent passes a coverage object that is not a spill marker through unchanged", async () => {
    const { readSpilledMutantCoverage } = await coreModule("dry-run-coverage-file.js")
    const plain = coverage(1, 3)
    expect(await readSpilledMutantCoverage(plain)).toBe(plain)
  })

  it("a coverage file whose last line lacks its newline still reads completely", async () => {
    const { spillMutantCoverage, readSpilledMutantCoverage } = await coreModule("dry-run-coverage-file.js")
    const written = coverage(3, 4)
    const marker = spillMutantCoverage(written) as { spilledTo: string }
    writeFileSync(marker.spilledTo, readFileSync(marker.spilledTo, "utf8").replace(/\n$/, ""))
    expect(await readSpilledMutantCoverage(marker)).toEqual(written)
  })

  it("a truncated coverage file fails the dry run (never a silently smaller coverage) and is still removed", async () => {
    const { spillMutantCoverage, readSpilledMutantCoverage } = await coreModule("dry-run-coverage-file.js")
    const marker = spillMutantCoverage(coverage(3, 4)) as { spilledTo: string }
    const lines = readFileSync(marker.spilledTo, "utf8").split("\n")
    writeFileSync(marker.spilledTo, `${lines.slice(0, 3).join("\n")}\n`)
    await expect(readSpilledMutantCoverage(marker)).rejects.toThrow(/incomplete: 2 of 4 tests/)
    expect(existsSync(path.dirname(marker.spilledTo))).toBe(false)
    const empty = spillMutantCoverage(coverage(0, 0)) as { spilledTo: string }
    writeFileSync(empty.spilledTo, "")
    await expect(readSpilledMutantCoverage(empty)).rejects.toThrow(/incomplete: 0 of \? tests/)
  })
})
