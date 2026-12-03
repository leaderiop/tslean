import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import { fileURLToPath } from "node:url"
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
function sharedWorker(files: ReadonlyArray<{ readonly name: string; readonly load: string[]; readonly tests: Record<string, string[]> }>) {
  const source = readFileSync(SETUP, "utf8")
  const importLine = /^import\s*\{[^}]*\}\s*from\s*'vitest';$/m
  expect(source, "the setup file imports its hooks from vitest in one statement").toMatch(importLine)
  const body = source.replace(importLine, "const { beforeEach, afterAll, beforeAll, afterEach, inject } = hooks;")
  const namespace = "__stryker_test__"
  const g = globalThis as Record<string, unknown>
  delete g[namespace]
  const provided: Record<string, unknown> = { globalNamespace: namespace, mode: "dry-run", hitLimit: undefined, mutantActivation: "runtime", isGreaterThanVitest4Point1: true, testNameSeparator: " " }
  let cover: ((...ids: string[]) => void) | undefined
  const metas: Array<Record<string, unknown>> = []
  try {
    for (const file of files) {
      const each: Array<(context: { task: unknown }) => void> = []
      const afterEach: Array<() => void> = []
      const afterAll: Hook[] = []
      const hooks = {
        inject: (key: string) => provided[key],
        beforeAll: () => {},
        beforeEach: (fn: (context: { task: unknown }) => void) => each.push(fn),
        afterEach: (fn: () => void) => afterEach.push(fn),
        afterAll: (fn: Hook) => afterAll.push(fn),
      }
      new Function("hooks", body)(hooks)
      const ns = g[namespace] as { mutantCoverage?: Coverage; currentTestId?: string }
      // stryCov_9fa48 of @stryker-mutator/instrumenter 10.1.1, created on first use and then cached with its module.
      cover ??= (() => {
        const cov = ns.mutantCoverage ?? (ns.mutantCoverage = { static: {}, perTest: {} })
        return (...ids: string[]) => {
          let c = cov.static
          if (ns.currentTestId) c = cov.perTest[ns.currentTestId] = cov.perTest[ns.currentTestId] ?? {}
          for (const id of ids) c[id] = (c[id] ?? 0) + 1
        }
      })()
      if (file.load.length > 0) cover(...file.load)
      for (const [test, ids] of Object.entries(file.tests)) {
        const task = { name: test, file: { filepath: file.name }, suite: undefined }
        for (const fn of each) fn({ task })
        if (ids.length > 0) cover(...ids)
        for (const fn of afterEach) fn()
      }
      const meta: Record<string, unknown> = {}
      for (const fn of afterAll) fn({}, { meta })
      metas.push(structuredClone(meta))
    }
  } finally {
    delete g[namespace]
  }
  return metas.map((meta) => meta.mutantCoverage as Coverage | undefined)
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
    const metas = sharedWorker([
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
    const metas = sharedWorker([
      { name: "/a.test.ts", load: ["s1", "s1"], tests: { one: ["1"] } },
      { name: "/b.test.ts", load: ["s3"], tests: { quiet: [] } },
    ])
    expect(metas[1]).toEqual({ static: { s3: 1 }, perTest: {} })
    expect(metas[0]?.static).toEqual({ s1: 2 })
  })
})
