import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { evaluateRatchet, formatRatchet, ratchetVitestArgs, testId, validateList } from "../scripts/lib/known-failures.mjs"
import { acquireSlot } from "../scripts/lib/check-slots.mjs"

type Entry = { id: string; reason: string; owner: string; retiredBy: string }
const ROOT = process.cwd()
const listed: Entry[] = JSON.parse(readFileSync("tests/known-failures.json", "utf8"))
const scratch = mkdtempSync(path.join(os.tmpdir(), "tsl-ratchet-test-"))
afterAll(() => rmSync(scratch, { recursive: true, force: true }))

type Assertion = { ancestorTitles: string[]; title: string; status: string; failureMessages: string[] }
const assertionFor = (id: string, status: string): { file: string; assertion: Assertion } => {
  const [file, ...rest] = id.split(" > ")
  const title = rest[rest.length - 1] as string
  return { file: path.join(ROOT, file as string), assertion: { ancestorTitles: rest.slice(0, -1), title, status, failureMessages: status === "failed" ? ["Error: boom"] : [] } }
}
/** A vitest JSON report in which each (id, status) pair is one assertion. */
function report(items: Array<[string, string]>, extra: Array<Record<string, unknown>> = []) {
  const byFile = new Map<string, Assertion[]>()
  for (const [id, status] of items) {
    const { file, assertion } = assertionFor(id, status)
    byFile.set(file, [...(byFile.get(file) ?? []), assertion])
  }
  const testResults = [...byFile].map(([name, assertionResults]) => ({
    name,
    status: assertionResults.some((a) => a.status === "failed") ? "failed" : "passed",
    message: "",
    assertionResults,
  }))
  return { numTotalTests: items.length, numFailedTests: items.filter(([, s]) => s === "failed").length, testResults: [...testResults, ...extra] }
}

const OTHER = "tests/some-other.test.ts > suite > a healthy test"
const knownIds = listed.map((entry) => entry.id)
const healthy = (): Array<[string, string]> => [[OTHER, "passed"], ["tests/some-other.test.ts > suite > second", "passed"]]
const stillFailing = (): Array<[string, string]> => knownIds.map((id) => [id, "failed"])

/** Run the real CLI entry (`run-check.mjs --ratchet-report`) on a saved report. */
function cli(body: unknown, env: Record<string, string> = {}, extraArgs: string[] = []) {
  const file = path.join(scratch, `report-${Math.random().toString(36).slice(2)}.json`)
  writeFileSync(file, JSON.stringify(body))
  // TSL_PARTIAL_OK=1 by default: this mode is a partial run, which exits 3 when green (tested below without it).
  const result = spawnSync(process.execPath, ["scripts/run-check.mjs", "--ratchet-report", file, ...extraArgs], { cwd: ROOT, encoding: "utf8", env: { ...process.env, TSL_PARTIAL_OK: "1", ...env } })
  return { status: result.status, out: `${result.stdout}${result.stderr}` }
}

describe("tests/known-failures.json", () => {
  it("is a valid list of { id, reason, owner, retiredBy } and starts with the three evaluate-decision differential tests", () => {
    expect(validateList(listed)).toEqual([])
    expect(listed).toHaveLength(3)
    for (const entry of listed) expect(entry.id.startsWith("tests/differential/evaluate-decision.differential.test.ts > ")).toBe(true)
  })
})

describe("ratchet semantics (pure function)", () => {
  it("passes and reports each still-failing listed test as KNOWN-FAILURE", () => {
    const result = evaluateRatchet(report([...healthy(), ...stillFailing()]), listed, ROOT)
    expect(result.ok).toBe(true)
    expect(formatRatchet(result).filter((line) => line.startsWith("KNOWN-FAILURE "))).toHaveLength(3)
  })

  it("fails on an unlisted failing test and names it", () => {
    const result = evaluateRatchet(report([...healthy(), [OTHER, "failed"], ...stillFailing()]), listed, ROOT)
    expect(result.ok).toBe(false)
    expect(result.unexpected.map((u: { id: string }) => u.id)).toEqual([OTHER])
    expect(formatRatchet(result).join("\n")).toContain(`UNEXPECTED FAILURE ${OTHER}`)
  })

  it("fails when a listed test now passes, saying to remove it from the list", () => {
    const items = stillFailing()
    items[0] = [knownIds[0] as string, "passed"]
    const result = evaluateRatchet(report([...healthy(), ...items]), listed, ROOT)
    expect(result.ok).toBe(false)
    expect(formatRatchet(result).join("\n")).toContain(`${knownIds[0]} is listed as a known failure but now passed: remove it from tests/known-failures.json`)
  })

  it("fails when a listed test is skipped, or is absent from the run (renamed or deleted)", () => {
    const skipped = evaluateRatchet(report([...healthy(), [knownIds[0] as string, "skipped"], ...stillFailing().slice(1)]), listed, ROOT)
    expect(skipped.ok).toBe(false)
    const absent = evaluateRatchet(report([...healthy(), ...stillFailing().slice(1)]), listed, ROOT)
    expect(absent.ok).toBe(false)
    expect(absent.missing.map((m: Entry) => m.id)).toEqual([knownIds[0]])
    expect(formatRatchet(absent).join("\n")).toContain("did not run")
  })

  it("fails with an empty list: the three failures become unexpected and are listed", () => {
    const result = evaluateRatchet(report([...healthy(), ...stillFailing()]), [], ROOT)
    expect(result.ok).toBe(false)
    expect(result.unexpected.map((u: { id: string }) => u.id).sort()).toEqual([...knownIds].sort())
  })

  it("matches the FULL id: a same-named test in another file does not satisfy or hide an entry", () => {
    const [file, ...rest] = (knownIds[0] as string).split(" > ")
    expect(file).toBeDefined()
    const sameNameElsewhere = ["tests/differential/other.differential.test.ts", ...rest].join(" > ")
    const result = evaluateRatchet(report([...healthy(), [sameNameElsewhere, "failed"], ...stillFailing().slice(1)]), listed, ROOT)
    expect(result.ok).toBe(false)
    expect(result.unexpected.map((u: { id: string }) => u.id)).toEqual([sameNameElsewhere])
    expect(result.missing).toHaveLength(1)
  })

  it("fails on a file-level failure (no assertion ran) and on a malformed or duplicated list", () => {
    const fileFailure = { name: path.join(ROOT, "tests/broken-import.test.ts"), status: "failed", message: "Error: cannot import", assertionResults: [] }
    expect(evaluateRatchet(report([...healthy(), ...stillFailing()], [fileFailure]), listed, ROOT).ok).toBe(false)
    const bad = [{ id: knownIds[0], reason: "", owner: "x", retiredBy: "y" }, { ...(listed[0] as Entry) }, { ...(listed[0] as Entry) }]
    const verdict = evaluateRatchet(report([...healthy(), ...stillFailing()]), bad, ROOT)
    expect(verdict.ok).toBe(false)
    expect(verdict.malformed.join("\n")).toMatch(/"reason" must be a non-empty string/)
    expect(verdict.malformed.join("\n")).toMatch(/duplicate id/)
  })

  it("test.each titles that repeat: a listed id is failing only if every instance fails", () => {
    const result = evaluateRatchet(report([...healthy(), [knownIds[0] as string, "failed"], [knownIds[0] as string, "passed"], ...stillFailing().slice(1)]), listed, ROOT)
    expect(result.ok).toBe(false)
    expect(result.passing).toHaveLength(1)
  })

  it("builds ids as <repo-relative file> > <ancestors> > <title>", () => {
    expect(testId(ROOT, path.join(ROOT, "a/b.test.ts"), { ancestorTitles: ["x", "y"], title: "z" })).toBe("a/b.test.ts > x > y > z")
  })
})

describe("run-check.mjs --ratchet-report (the real entry point)", () => {
  it("exit 0 with exactly the three KNOWN-FAILURE lines when only the listed tests fail", () => {
    const result = cli(report([...healthy(), ...stillFailing()]))
    expect(result.status).toBe(0)
    expect(result.out.match(/^KNOWN-FAILURE /gm)).toHaveLength(3)
  })
  it("exit 1 naming an unexpected failure", () => {
    const result = cli(report([...healthy(), [OTHER, "failed"], ...stillFailing()]))
    expect(result.status).toBe(1)
    expect(result.out).toContain(OTHER)
  })
  it("exit 1 when a listed test passes, and when it is missing", () => {
    const passes = cli(report([...healthy(), [knownIds[0] as string, "passed"], ...stillFailing().slice(1)]))
    expect(passes.status).toBe(1)
    expect(passes.out).toContain("remove it from tests/known-failures.json")
    const missing = cli(report([...healthy(), ...stillFailing().slice(1)]))
    expect(missing.status).toBe(1)
    expect(missing.out).toContain("did not run")
  })
  it("exit 1 when vitest crashed (non-zero status, nothing failed in the report) or claimed success with failures, or printed unhandled errors", () => {
    expect(cli(report(healthy()), { TSL_RATCHET_VITEST_STATUS: "1" }).status).toBe(1)
    expect(cli(report([...healthy(), ...stillFailing()]), { TSL_RATCHET_VITEST_STATUS: "0" }).status).toBe(1)
    expect(cli(report([...healthy(), ...stillFailing()]), { TSL_RATCHET_VITEST_TEXT: "⎯⎯⎯⎯⎯⎯ Unhandled Errors ⎯⎯⎯⎯⎯⎯" }).status).toBe(1)
  })
})

describe("partial runs never look green (finding F2)", () => {
  it("--ratchet-report exits 3 with a PARTIAL RUN banner when the report is fine, and TSL_PARTIAL_OK=1 turns that into 0", () => {
    const body = report([...healthy(), ...stillFailing()])
    const partial = cli(body, { TSL_PARTIAL_OK: "" })
    expect(partial.status).toBe(3)
    expect(partial.out).toContain("PARTIAL RUN")
    expect(partial.out).toContain("NOT `pnpm check` passing")
    const allowed = cli(body)
    expect(allowed.status).toBe(0)
    expect(allowed.out).toContain("PARTIAL RUN")
  })
  it("a failing partial run still exits 1, with or without TSL_PARTIAL_OK", () => {
    const body = report([...healthy(), [OTHER, "failed"], ...stillFailing()])
    expect(cli(body, { TSL_PARTIAL_OK: "" }).status).toBe(1)
    expect(cli(body).status).toBe(1)
  })
})

describe("hook and module errors cannot pass the ratchet (finding F1)", () => {
  // Real vitest on a scratch project (no config: the probe files are not part of the repo's projects),
  // using the ratchet's own command line, then the real CLI on the two files it wrote.
  const probeRoot = path.join(ROOT, ".reports", "tmp")
  mkdirSync(probeRoot, { recursive: true })
  const variants: Record<string, string> = {
    "afterAll throws in a suite next to a listed failing test (the reviewer's probe)": `
      import { afterAll, describe, expect, it } from "vitest"
      describe("suite", () => {
        afterAll(() => { throw new Error("hook boom") })
        it("listed failing", () => { expect(1).toBe(2) })
        it("healthy", () => {})
      })`,
    "beforeAll throws in a suite": `
      import { beforeAll, describe, expect, it } from "vitest"
      describe("suite", () => {
        beforeAll(() => { throw new Error("hook boom") })
        it("listed failing", () => { expect(1).toBe(2) })
      })`,
    "afterAll throws at file level next to a listed failing test": `
      import { afterAll, describe, expect, it } from "vitest"
      afterAll(() => { throw new Error("hook boom") })
      describe("suite", () => { it("listed failing", () => { expect(1).toBe(2) }) })`,
    "an unhandled rejection after the tests finished, next to a listed failing test": `
      import { describe, expect, it } from "vitest"
      describe("suite", () => {
        it("listed failing", () => {
          setTimeout(() => { throw new Error("hook boom") }, 20)
          expect(1).toBe(2)
        })
        it("healthy", async () => { await new Promise((resolve) => setTimeout(resolve, 100)) })
      })`,
  }
  const control = `
    import { describe, expect, it } from "vitest"
    describe("suite", () => { it("listed failing", () => { expect(1).toBe(2) }) })`

  function probe(source: string, env: Record<string, string> = {}) {
    const dir = mkdtempSync(path.join(probeRoot, "ratchet-probe-"))
    try {
      writeFileSync(path.join(dir, "probe.test.ts"), source)
      const reportPath = path.join(dir, "report.json")
      const errorsPath = path.join(dir, "errors.json")
      const vitest = spawnSync(path.join(ROOT, "node_modules/.bin/vitest"), [...ratchetVitestArgs(reportPath, ["--root", dir]).slice(1)], {
        cwd: ROOT,
        encoding: "utf8",
        env: { ...process.env, TSL_VITEST_ERRORS_FILE: errorsPath, CI: "1" },
      })
      const id = `${path.relative(ROOT, path.join(dir, "probe.test.ts")).split(path.sep).join("/")} > suite > listed failing`
      const list = path.join(dir, "known-failures.json")
      writeFileSync(list, JSON.stringify([{ id, reason: "probe", owner: "test", retiredBy: "test" }]))
      const judged = spawnSync(process.execPath, ["scripts/run-check.mjs", "--ratchet-report", reportPath, "--errors", errorsPath], {
        cwd: ROOT,
        encoding: "utf8",
        env: { ...process.env, TSL_PARTIAL_OK: "1", TSL_KNOWN_FAILURES_FILE: list, ...env },
      })
      return { vitestStatus: vitest.status, status: judged.status, out: `${judged.stdout}${judged.stderr}`, errorsPath }
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }

  it("control: the listed failing test alone is a KNOWN-FAILURE and the run is OK", () => {
    const result = probe(control)
    expect(result.vitestStatus).not.toBe(0)
    expect(result.out).toContain("KNOWN-FAILURE ")
    expect(result.status).toBe(0)
  }, 60_000)

  for (const [name, source] of Object.entries(variants)) {
    it(`exits 1 naming the hook error: ${name}`, () => {
      const result = probe(source)
      expect(result.out).toContain("HOOK/MODULE ERROR")
      expect(result.out).toContain("hook boom")
      expect(result.status).toBe(1)
    }, 60_000)
  }

  it("fails closed when the error record is missing (the reporter did not run)", () => {
    const body = report([...healthy(), ...stillFailing()])
    const result = cli(body, {}, ["--errors", path.join(scratch, "does-not-exist.json")])
    expect(result.status).toBe(1)
    expect(result.out).toContain("the vitest error reporter did not run")
  })

  it("the pure function reports a recorded error as a violation", () => {
    const result = evaluateRatchet(report([...healthy(), ...stillFailing()]), listed, ROOT, [{ where: "x.test.ts > s", message: "boom" }])
    expect(result.ok).toBe(false)
    expect(formatRatchet(result).join("\n")).toContain("HOOK/MODULE ERROR in x.test.ts > s")
  })
})

describe("the heavy phase cannot hang on the slot semaphore (non-blocking review items)", () => {
  const heavy = (env: Record<string, string>) =>
    spawnSync(process.execPath, ["scripts/run-check.mjs", "--vitest-only", "tests/does-not-exist-anywhere.test.ts"], { cwd: ROOT, encoding: "utf8", env: { ...process.env, TSL_PARTIAL_OK: "1", ...env }, timeout: 60_000 })

  it("a nested run inside a process that holds a slot fails fast with exit 6 and a clear message", () => {
    const dir = mkdtempSync(path.join(scratch, "slots-"))
    const result = heavy({ TSL_SLOT_DIR: dir, TSL_SLOTS: "1", TSL_CHECK_SLOT_HELD: String(process.pid) })
    expect(result.status).toBe(6)
    expect(`${result.stdout}${result.stderr}`).toContain("refusing to start a nested heavy phase")
  }, 90_000)

  it("a full slot directory times out after TSL_SLOT_WAIT_MIN instead of waiting forever (exit 6, holders named)", async () => {
    const dir = mkdtempSync(path.join(scratch, "slots-"))
    const holder = await acquireSlot({ dir, slots: 1, owner: { label: "test holder" } })
    try {
      const started = Date.now()
      const result = heavy({ TSL_SLOT_DIR: dir, TSL_SLOTS: "1", TSL_SLOT_WAIT_MIN: "0.01", TSL_CHECK_SLOT_HELD: "" })
      expect(result.status).toBe(6)
      expect(`${result.stdout}${result.stderr}`).toMatch(/no check slot became free within \d+ s/)
      expect(`${result.stdout}${result.stderr}`).toContain("test holder")
      expect(Date.now() - started).toBeLessThan(60_000)
    } finally {
      holder.release()
    }
  }, 90_000)
})
