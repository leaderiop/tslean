/**
 * T-P2-104 (D-15 decision 13): check-step 68, the per-test time budget of the tsir, front and translate mutation-run
 * suites, judged against fixture duration reports (vitest's JSON reporter shape) through injected suite and re-run
 * functions, plus the committed budget file re-derived from the T-P2-102 figures. This file starts no process; it is
 * in SPAWNING_TESTS only because the step it imports can (rule (d) of tests/vitest-projects.test.ts is static).
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import {
  BUDGETS_FILE,
  MAX_RERUNS,
  allowedMs,
  budgetProblems,
  durationsOf,
  judge,
  namePattern,
  run as runStep,
} from "../scripts/check-steps/68-test-time-budget.mjs"

const ROOT = path.resolve(import.meta.dirname, "..")

type Assertion = { ancestorTitles: string[]; title: string; duration?: number | undefined; status?: string }
type Report = { testResults: { name: string; assertionResults: Assertion[] }[] }

/** A vitest JSON report: one entry per test file (absolute name, as vitest writes it), tests as [describe…, title, ms]. */
const report = (files: Record<string, [string[], string, number | undefined][]>): Report => ({
  testResults: Object.entries(files).map(([file, tests]) => ({
    name: path.join(ROOT, file),
    assertionResults: tests.map(([ancestorTitles, title, duration]) => ({ ancestorTitles, title, duration, status: "passed" })),
  })),
})

const FIGURE = ".reports/tsl/mutation-cost/figures-front.json"
const figureEntry = (name: string) => {
  const figures = JSON.parse(readFileSync(path.join(ROOT, FIGURE), "utf8")) as { heaviestTests: { test: string; ms: number }[] }
  const entry = figures.heaviestTests.find((test) => test.test === name)
  if (entry === undefined) throw new Error(`no ${name} in ${FIGURE}`)
  return entry
}
const HEAVY = "packages/front/test/scale-sweep.test.ts > 20000 functions, each calling the previous one, are all extracted and walked"
const LIGHT = "packages/front/test/lower-panic.test.ts > panic: stryMutAct_9fa48.typeOfSymbol (21 panic positions)"
const derived = (name: string, runPlans: number) => Math.ceil(figureEntry(name).ms / runPlans)

/** A small, valid budget file: one explicit front budget, a default, margin 2, load reference 24. */
const budgets = () => ({
  margin: 2,
  loadReference: 24,
  packages: ["front", "translate"],
  default: { ms: derived(LIGHT, 23107), derivation: { figures: FIGURE, heaviestTest: LIGHT, runPlans: 23107 } },
  tests: [
    {
      id: "packages/front/test/scale-sweep.test.ts > size > 20000 functions",
      ms: derived(HEAVY, 23107),
      derivation: { figures: FIGURE, heaviestTest: HEAVY, runPlans: 23107 },
    },
  ],
})
const HEAVY_MS = derived(HEAVY, 23107) // 55,210
const DEFAULT_MS = derived(LIGHT, 23107) // 10,010

/** The step with fake suites (`reports` per package), a fake re-run (`alone`, by test id) and a fixed load. */
async function runWith(opts: {
  reports: Record<string, Report | null>
  alone?: Record<string, number | undefined>
  load?: number
  file?: unknown
}) {
  const lines: string[] = []
  const reruns: { pkg: string; file: string; pattern: string }[] = []
  const status = await runStep({
    root: ROOT,
    budgets: opts.file ?? budgets(),
    runSuite: async (pkg: string) => opts.reports[pkg] ?? null,
    runAlone: async (pkg: string, file: string, pattern: string) => {
      reruns.push({ pkg, file, pattern })
      const id = Object.keys(opts.alone ?? {}).find((key) => new RegExp(pattern).test(key.split(" > ").slice(1).join(" > ")))
      if (id === undefined) return null
      const [, ...names] = id.split(" > ")
      return report({ [file]: [[names.slice(0, -1), names.at(-1) as string, opts.alone?.[id]]] })
    },
    loadavg: () => opts.load ?? 1,
    log: (line: string) => lines.push(line),
  })
  return { status, lines, reruns, text: lines.join("\n") }
}

const SWEEP = "packages/front/test/scale-sweep.test.ts"
const OTHER = "packages/front/test/other.test.ts"
const fine = report({ [SWEEP]: [[["size"], "20000 functions", 30_000]], [OTHER]: [[[], "quick", 5]] })
const translateFine = report({ "packages/translate/test/a.test.ts": [[[], "t", 12]] })

describe("check-step 68 judges a fixture duration report", () => {
  it("passes when every test is within budget x margin", async () => {
    const result = await runWith({ reports: { front: fine, translate: translateFine } })
    expect(result.status).toBe(0)
    expect(result.reruns).toEqual([])
    expect(result.text).toContain("3 tests judged, 0 over budget: OK")
  })

  it("fails when a test exceeds its explicit budget, and still exceeds it when re-run alone", async () => {
    const id = `${SWEEP} > size > 20000 functions`
    const over = report({ [SWEEP]: [[["size"], "20000 functions", HEAVY_MS * 2 + 1]], [OTHER]: [[[], "quick", 5]] })
    const result = await runWith({ reports: { front: over, translate: translateFine }, alone: { [id]: HEAVY_MS * 2 + 1 } })
    expect(result.status).toBe(1)
    expect(result.reruns).toEqual([{ pkg: "front", file: SWEEP, pattern: "^size > 20000 functions$" }])
    expect(result.text).toContain(`over budget: ${id}: ${HEAVY_MS * 2 + 1} ms > allowed ${HEAVY_MS * 2} ms`)
    expect(result.text).toContain("still over budget when run alone")
    expect(result.text).toContain("1 over budget: FAILED")
  })

  it("fails when a test without an entry exceeds the default budget", async () => {
    const over = report({ [SWEEP]: [[["size"], "20000 functions", 1]], [OTHER]: [[[], "slow", DEFAULT_MS * 2 + 1]] })
    const result = await runWith({ reports: { front: over, translate: translateFine }, alone: { [`${OTHER} > slow`]: DEFAULT_MS * 2 + 1 } })
    expect(result.status).toBe(1)
    expect(result.text).toContain(`over budget: ${OTHER} > slow: ${DEFAULT_MS * 2 + 1} ms > allowed ${DEFAULT_MS * 2} ms (default budget`)
  })

  it("passes an excess that is within budget when the test is re-run alone (PROTOCOL §11.10), with a load note", async () => {
    const over = report({ [SWEEP]: [[["size"], "20000 functions", 1]], [OTHER]: [[[], "slow", DEFAULT_MS * 3]] })
    const result = await runWith({ reports: { front: over, translate: translateFine }, alone: { [`${OTHER} > slow`]: 900 }, load: 20 })
    expect(result.status).toBe(0)
    expect(result.reruns).toHaveLength(1)
    expect(result.text).toContain("load1 20")
    expect(result.text).toContain("within budget when run alone")
  })

  it("fails an excess whose re-run alone finds no such test", async () => {
    const over = report({ [SWEEP]: [[["size"], "20000 functions", 1]], [OTHER]: [[[], "slow", DEFAULT_MS * 3]] })
    const result = await runWith({ reports: { front: over, translate: translateFine }, alone: {} })
    expect(result.status).toBe(1)
    expect(result.text).toContain("the re-run alone did not time it")
  })

  it("grows the allowance with the 1-minute load above the load reference, never below it", async () => {
    const over = report({ [SWEEP]: [[["size"], "20000 functions", 1]], [OTHER]: [[[], "slow", DEFAULT_MS * 3]] })
    const loaded = await runWith({ reports: { front: over, translate: translateFine }, load: 48 })
    expect(loaded.status).toBe(0) // allowed = 10,010 x 2 x 48/24 = 40,040 ms > 30,030 ms
    expect(loaded.reruns).toEqual([])
    const idle = await runWith({ reports: { front: over, translate: translateFine }, load: 2, alone: { [`${OTHER} > slow`]: DEFAULT_MS * 3 } })
    expect(idle.status).toBe(1) // allowed = 20,020 ms: a light load does not shrink the margin
    expect(allowedMs(100, 2, 24, 0)).toBe(200)
    expect(allowedMs(100, 2, 24, 24)).toBe(200)
    expect(allowedMs(100, 2, 24, 36)).toBe(300)
  })

  it("fails on an explicit budget whose test did not run (renamed or deleted: update the budget file)", async () => {
    const renamed = report({ [SWEEP]: [[["size"], "20001 functions", 1]] })
    const result = await runWith({ reports: { front: renamed, translate: translateFine } })
    expect(result.status).toBe(1)
    expect(result.text).toContain(`budget for a test that did not run: ${SWEEP} > size > 20000 functions`)
  })

  it("keeps a budget whose test is in the report without a duration (skipped) and does not judge it", async () => {
    const skipped = report({ [SWEEP]: [[["size"], "20000 functions", undefined]] })
    const result = await runWith({ reports: { front: skipped, translate: translateFine } })
    expect(result.status).toBe(0)
    expect(result.text).toContain("1 tests judged, 0 over budget: OK")
  })

  it("fails when a package's suite gives no readable report", async () => {
    const result = await runWith({ reports: { front: fine, translate: null } })
    expect(result.status).toBe(1)
    expect(result.text).toContain("translate: no readable vitest JSON report")
  })

  it(`re-runs at most ${MAX_RERUNS} excesses alone and counts the rest as over budget`, async () => {
    const many = Array.from({ length: MAX_RERUNS + 2 }, (_, k): [string[], string, number] => [[], `slow ${k}`, DEFAULT_MS * 3])
    const alone = Object.fromEntries(many.map(([, name]) => [`${OTHER} > ${name}`, 1]))
    const result = await runWith({ reports: { front: report({ [SWEEP]: [[["size"], "20000 functions", 1]], [OTHER]: many }), translate: translateFine }, alone })
    expect(result.reruns).toHaveLength(MAX_RERUNS)
    expect(result.status).toBe(1)
    expect(result.text).toContain(`2 over budget: FAILED`)
    expect(result.text).toContain(`not re-run: more than ${MAX_RERUNS} excesses`)
  })

  it("judges saved reports named by TSL_TEST_TIME_REPORTS instead of running the suites", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "tsl-time-budget-test-"))
    try {
      writeFileSync(path.join(dir, "front.json"), JSON.stringify(fine))
      writeFileSync(path.join(dir, "translate.json"), JSON.stringify(translateFine))
      vi.stubEnv("TSL_TEST_TIME_REPORTS", `front=${path.join(dir, "front.json")},translate=${path.join(dir, "translate.json")}`)
      const lines: string[] = []
      const runs: unknown[] = []
      const vitest = (...args: unknown[]) => (runs.push(args), null)
      const status = await runStep({ root: ROOT, budgets: budgets(), vitest, loadavg: () => 1, log: (line: string) => lines.push(line) })
      expect(status).toBe(0)
      expect(runs).toEqual([]) // no suite ran
      expect(lines.join("\n")).toContain("3 tests judged, 0 over budget: OK")
      vi.stubEnv("TSL_TEST_TIME_REPORTS", `front=${path.join(dir, "front.json")},translate=${path.join(dir, "missing.json")}`)
      const missing = await runStep({ root: ROOT, budgets: budgets(), vitest, loadavg: () => 1, log: () => {} })
      expect(missing).toBe(1)
      expect(runs).toEqual([])
    } finally {
      vi.unstubAllEnvs()
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("runs each package's whole mutation-run suite, then the excess alone by file and anchored -t pattern", async () => {
    const runs: [string, string, string[]][] = []
    const over = report({ [SWEEP]: [[["size"], "20000 functions", 1]], [OTHER]: [[["d (x)"], "slow", DEFAULT_MS * 3]] })
    const vitest = (pkg: string, root: string, filters: string[]) => {
      runs.push([pkg, root, filters])
      if (filters.length > 0) return report({ [OTHER]: [[["d (x)"], "slow", 5]] })
      return pkg === "front" ? over : translateFine
    }
    const status = await runStep({ root: ROOT, budgets: budgets(), vitest, loadavg: () => 1, log: () => {} })
    expect(status).toBe(0)
    expect(runs).toEqual([
      ["front", ROOT, []],
      ["translate", ROOT, []],
      ["front", ROOT, [OTHER, "-t", "^d \\(x\\) > slow$"]],
    ])
  })

  it("fails on an invalid budget file before running any suite", async () => {
    const bad = { ...budgets(), margin: 0.5 }
    const result = await runWith({ reports: {}, file: bad })
    expect(result.status).toBe(1)
    expect(result.text).toContain("margin must be a number >= 1")
  })
})

describe("the pure rules", () => {
  it("durationsOf keys tests by repository-relative file > describes > title, as tests/known-failures.json does", () => {
    const timed = durationsOf(report({ [SWEEP]: [[["a", "b"], "c", 7]] }), ROOT)
    expect([...timed.entries()]).toEqual([[`${SWEEP} > a > b > c`, { file: SWEEP, fullTestName: "a > b > c", ms: 7 }]])
  })

  it("durationsOf keeps the slowest of two tests that share an id", () => {
    const timed = durationsOf(report({ [SWEEP]: [[[], "same", 7], [[], "same", 9], [[], "same", 8]] }), ROOT)
    expect(timed.get(`${SWEEP} > same`)?.ms).toBe(9)
  })

  it("namePattern anchors vitest's full test name and escapes every regular-expression character", () => {
    const name = "a (T-1) > b.c * [d] + e? ^f$ {2} | g\\h"
    const pattern = namePattern(name)
    expect(new RegExp(pattern).test(name)).toBe(true)
    expect(new RegExp(pattern).test(`x${name}`)).toBe(false)
    expect(new RegExp(pattern).test(`${name}x`)).toBe(false)
  })

  it("judge names the package of each excess and the explicit budget over the default", () => {
    const timed = new Map([
      ["front", durationsOf(report({ [SWEEP]: [[["size"], "20000 functions", HEAVY_MS * 2 - 1]] }), ROOT)],
      ["translate", durationsOf(translateFine, ROOT)],
    ])
    const verdict = judge(timed, budgets(), 1)
    expect(verdict.excesses).toEqual([]) // under 2 x 55,210, although far over the 10,010 default
    expect(verdict.judged).toBe(2)
  })
})

describe("the committed budget file", () => {
  const committed = JSON.parse(readFileSync(path.join(ROOT, BUDGETS_FILE), "utf8"))

  it("is valid and every budget re-derives from the T-P2-102 figures it cites", () => {
    expect(budgetProblems(committed, ROOT)).toEqual([])
    for (const entry of [committed.default, ...committed.tests]) {
      expect(entry.derivation.figures).toMatch(/^\.reports\/tsl\/mutation-cost\/figures-(front|translate)\.json$/)
    }
    expect(JSON.stringify(committed.$comment)).toContain(".reports/tsl/mutation-cost/README.md")
    expect(JSON.stringify(committed.$comment)).toContain("T-P2-102")
  })

  it("covers tsir, front and translate, and names the two name-capture corpus tests (48 % of translate)", () => {
    expect([...committed.packages].sort()).toEqual(["front", "translate", "tsir"])
    const ids = committed.tests.map((test: { id: string }) => test.id)
    expect(ids.filter((id: string) => id.startsWith("packages/translate/test/name-capture.test.ts > "))).toHaveLength(2)
  })

  it("budgetProblems rejects a hand-edited budget, a duplicate id, an unknown package and a figure that does not exist", () => {
    const edited = structuredClone(committed)
    edited.tests[0].ms += 1
    expect(budgetProblems(edited, ROOT).join("\n")).toContain("does not re-derive")
    const dup = structuredClone(committed)
    dup.tests.push(dup.tests[0])
    expect(budgetProblems(dup, ROOT).join("\n")).toContain("duplicate id")
    const pkg = structuredClone(committed)
    pkg.packages = ["front", "cli"]
    expect(budgetProblems(pkg, ROOT).join("\n")).toContain("unknown package cli")
    const outside = structuredClone(committed)
    outside.tests[0].id = `packages/cli/test/x.test.ts > y`
    expect(budgetProblems(outside, ROOT).join("\n")).toContain("not a test of a listed package")
    const missing = structuredClone(committed)
    missing.tests[0].derivation.heaviestTest = "packages/front/test/nope.test.ts > nope"
    expect(budgetProblems(missing, ROOT).join("\n")).toContain("no heaviestTests entry")
    const noDefault = structuredClone(committed)
    delete noDefault.default
    expect(budgetProblems(noDefault, ROOT).join("\n")).toContain("default")
    const badLoad = structuredClone(committed)
    badLoad.loadReference = 0
    expect(budgetProblems(badLoad, ROOT).join("\n")).toContain("loadReference must be a number > 0")
    const badFigures = structuredClone(committed)
    badFigures.tests[0].derivation.figures = "scripts/test-time-budgets.json"
    expect(budgetProblems(badFigures, ROOT).join("\n")).toContain("figures must be a T-P2-102 figures file")
  })
})
