import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { describeLeft } from "../scripts/lib/leftovers.mjs"
import { evaluateRatchet, formatRatchet, ratchetVitestArgs, testId, validateList } from "../scripts/lib/known-failures.mjs"
import { acquireSlot } from "../scripts/lib/check-slots.mjs"
import { useCompileCache } from "./support/compile-cache.ts"
import { ROW_OF_COMMANDS_MS, runCommand } from "./support/run-command.mjs"

useCompileCache()

type Entry = { id: string; reason: string; owner: string; retiredBy: string }
const ROOT = process.cwd()
/** A list as it could be: the real one is empty, and shows nothing of the ratchet. */
const listed: Entry[] = ["one", "two", "three"].map((name) => ({ id: `tests/listed.test.ts > suite > ${name}`, reason: "a program outside this repository", owner: "somebody", retiredBy: "a task" }))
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

/** A command here uses 1 to 2 s. One without `--step` would start the whole check. */
const PROCESSOR_MS = 20_000

/** Run the real CLI entry (`run-check.mjs --ratchet-report`) on a saved report, with the list above. */
const LISTED = path.join(scratch, "listed.json")
writeFileSync(LISTED, JSON.stringify(listed))
function cli(body: unknown, env: Record<string, string> = {}, extraArgs: string[] = []) {
  const file = path.join(scratch, `report-${Math.random().toString(36).slice(2)}.json`)
  writeFileSync(file, JSON.stringify(body))
  // TSL_PARTIAL_OK=1 by default: this mode is a partial run, which exits 3 when green (tested below without it).
  const result = runCommand(process.execPath, ["scripts/run-check.mjs", "--ratchet-report", file, ...extraArgs], { cwd: ROOT, env: { ...process.env, TSL_PARTIAL_OK: "1", TSL_KNOWN_FAILURES_FILE: LISTED, ...env }, processorMs: PROCESSOR_MS })
  return { status: result.code, out: `${result.stdout}${result.stderr}` }
}

describe("tests/known-failures.json", () => {
  it("is empty: every test is green, and only the owner accepts one that is not", () => {
    expect(JSON.parse(readFileSync("tests/known-failures.json", "utf8"))).toEqual([])
    expect(validateList(listed), "the list of the rows below").toEqual([])
  })
  it("the gate adds the files of its entries to the tests it chooses, once each", () => {
    mkdirSync(path.join(scratch, "tests"))
    writeFileSync(path.join(scratch, "tests/known-failures.json"), JSON.stringify(listed))
    const ask = `import { withKnownFailures } from ${JSON.stringify(path.join(ROOT, "scripts/lib/gate-words.mjs"))}; console.log(JSON.stringify(withKnownFailures(["tests/a.test.ts"])))`
    const { code, stdout, stderr } = runCommand(process.execPath, ["--input-type=module", "-e", ask], { cwd: scratch, env: { ...process.env } })
    expect(code, stderr).toBe(0)
    expect(JSON.parse(stdout)).toEqual(["tests/a.test.ts", "tests/listed.test.ts"])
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
    const sameNameElsewhere = ["tests/other.test.ts", ...rest].join(" > ")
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
    expect(passes.out).toContain(`remove it from ${LISTED}`)
    const missing = cli(report([...healthy(), ...stillFailing().slice(1)]))
    expect(missing.status).toBe(1)
    expect(missing.out).toContain("did not run")
  })
  it("exit 1 when vitest crashed (non-zero status, nothing failed in the report) or claimed success with failures, or printed unhandled errors", () => {
    expect(cli(report(healthy()), { TSL_RATCHET_VITEST_STATUS: "1" }).status).toBe(1)
    expect(cli(report([...healthy(), ...stillFailing()]), { TSL_RATCHET_VITEST_STATUS: "0" }).status).toBe(1)
    expect(cli(report([...healthy(), ...stillFailing()]), { TSL_RATCHET_VITEST_TEXT: "⎯⎯⎯⎯⎯⎯ Unhandled Errors ⎯⎯⎯⎯⎯⎯" }).status).toBe(1)
  })
  it("exit 1 and the reason when the run left processes alive (T-P6-452)", () => {
    const left = cli(report([...healthy(), ...stillFailing()]), { TSL_RATCHET_VITEST_STATUS: "1", TSL_RATCHET_VITEST_TEXT: "error during close Error: LEFT ALIVE 2 processes, ended now." })
    expect(left).toMatchObject({ status: 1, out: expect.stringContaining("LEFT ALIVE 2 processes at the end of the vitest run") })
    const unknown = cli(report([...healthy(), ...stillFailing()]), { TSL_RATCHET_VITEST_STATUS: "1", TSL_RATCHET_VITEST_TEXT: `error during close Error: ${describeLeft([{ pid: 7, unknown: true }])}` })
    expect(unknown).toMatchObject({ status: 1, out: expect.stringContaining("NOT KNOWN whether something was left alive at the end of the vitest run") })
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
      const vitest = runCommand(path.join(ROOT, "node_modules/.bin/vitest"), [...ratchetVitestArgs(reportPath, ["--root", dir]).slice(1)], {
        cwd: ROOT,
        processorMs: PROCESSOR_MS,
        env: { ...process.env, TSL_VITEST_ERRORS_FILE: errorsPath, CI: "1" },
      })
      const id = `${path.relative(ROOT, path.join(dir, "probe.test.ts")).split(path.sep).join("/")} > suite > listed failing`
      const list = path.join(dir, "known-failures.json")
      writeFileSync(list, JSON.stringify([{ id, reason: "probe", owner: "test", retiredBy: "test" }]))
      const judged = runCommand(process.execPath, ["scripts/run-check.mjs", "--ratchet-report", reportPath, "--errors", errorsPath], {
        cwd: ROOT,
        processorMs: PROCESSOR_MS,
        env: { ...process.env, TSL_PARTIAL_OK: "1", TSL_KNOWN_FAILURES_FILE: list, ...env },
      })
      return { vitestStatus: vitest.code, status: judged.code, out: `${judged.stdout}${judged.stderr}`, errorsPath }
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }

  it("control: the listed failing test alone is a KNOWN-FAILURE and the run is OK", () => {
    const result = probe(control)
    expect(result.vitestStatus).not.toBe(0)
    expect(result.out).toContain("KNOWN-FAILURE ")
    expect(result.status).toBe(0)
  }, ROW_OF_COMMANDS_MS)

  for (const [name, source] of Object.entries(variants)) {
    it(`exits 1 naming the hook error: ${name}`, () => {
      const result = probe(source)
      expect(result.out).toContain("HOOK/MODULE ERROR")
      expect(result.out).toContain("hook boom")
      expect(result.status).toBe(1)
    }, ROW_OF_COMMANDS_MS)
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
    runCommand(process.execPath, ["scripts/run-check.mjs", "--vitest-only", "tests/does-not-exist-anywhere.test.ts"], { cwd: ROOT, env: { ...process.env, TSL_PARTIAL_OK: "1", ...env }, processorMs: PROCESSOR_MS })

  it("a nested run inside a process that holds a slot fails fast with exit 6 and a clear message", () => {
    const dir = mkdtempSync(path.join(scratch, "slots-"))
    const result = heavy({ TSL_SLOT_DIR: dir, TSL_SLOTS: "1", TSL_CHECK_SLOT_HELD: String(process.pid) })
    expect(result.code).toBe(6)
    expect(`${result.stdout}${result.stderr}`).toContain("refusing to start a nested heavy phase")
  }, ROW_OF_COMMANDS_MS)

  it("a full slot directory times out after TSL_SLOT_WAIT_MIN instead of waiting forever (exit 6, holders named)", async () => {
    const dir = mkdtempSync(path.join(scratch, "slots-"))
    // The run waits for a place of its own sort: one that stands back, or below a gate, which may run these rows, a normal one (T-P6-447). Both are taken.
    const holders = [await acquireSlot({ dir, slots: 1, low: true, owner: { label: "test holder" } }), await acquireSlot({ dir, slots: 1, owner: { label: "test holder" } })]
    try {
      const started = Date.now()
      const result = heavy({ TSL_SLOT_DIR: dir, TSL_SLOTS: "1", TSL_SLOT_WAIT_MIN: "0.01", TSL_CHECK_SLOT_HELD: "" })
      expect(result.code).toBe(6)
      expect(`${result.stdout}${result.stderr}`).toMatch(/no check slot became free within \d+ s/)
      expect(`${result.stdout}${result.stderr}`).toContain("test holder")
      expect(Date.now() - started).toBeLessThan(60_000)
    } finally {
      for (const holder of holders) holder.release()
    }
  }, ROW_OF_COMMANDS_MS)
})

describe("run-check.mjs --step <name>... runs only the named check-step modules (T-TRK-39)", () => {
  // A scratch check-step directory (TSL_CHECK_STEPS_DIR, read by --step only): each module prints a marker,
  // so a test can see exactly which modules ran. Two modules share number 71 and two share the slug "alpha".
  const stepsDir = mkdtempSync(path.join(scratch, "check-steps-"))
  const modules: Record<string, string> = {
    "10-alpha.mjs": `export const title = "scratch alpha"\nexport function run() { console.log("RAN 10-alpha"); return 0 }\n`,
    "11-beta.mjs": `export const title = "scratch beta"\nexport async function run() { console.log("RAN 11-beta"); return 0 }\n`,
    "12-fails.mjs": `export const title = "scratch failing step"\nexport function run() { console.log("RAN 12-fails"); return 7 }\n`,
    "71-one.mjs": `export const title = "scratch 71 one"\nexport function run() { console.log("RAN 71-one"); return 0 }\n`,
    "71-two.mjs": `export const title = "scratch 71 two"\nexport function run() { console.log("RAN 71-two"); return 0 }\n`,
    "72-alpha.mjs": `export const title = "scratch heavy alpha"\nexport function run() { console.log("RAN 72-alpha TMPDIR=" + process.env.TMPDIR); return 0 }\n`,
  }
  for (const [name, source] of Object.entries(modules)) writeFileSync(path.join(stepsDir, name), source)
  const slotDir = mkdtempSync(path.join(scratch, "step-slots-"))

  function step(args: string[], env: Record<string, string> = {}) {
    // The limit guards the red run against a run-check without --step (which would start the full gate).
    const result = runCommand(process.execPath, ["scripts/run-check.mjs", "--step", ...args], {
      cwd: ROOT,
      processorMs: PROCESSOR_MS,
      env: { ...process.env, TSL_CHECK_STEPS_DIR: stepsDir, TSL_SLOT_DIR: slotDir, TSL_CHECK_SLOT_HELD: "", TSL_PARTIAL_OK: "", ...env },
    })
    const out = `${result.stdout}${result.stderr}`
    return { status: result.code, out, ran: out.match(/^RAN \S+/gm) ?? [], steps: out.match(/^> check-step \S+/gm) ?? [] }
  }

  it("a passing named step exits 3 with the PARTIAL RUN banner, and 0 under TSL_PARTIAL_OK=1", () => {
    const partial = step(["11-beta"])
    expect(partial.status).toBe(3)
    expect(partial.out).toContain("run-check: PARTIAL RUN (--step 11-beta)")
    expect(partial.out).toContain("NOT `pnpm check` passing")
    expect(partial.steps).toEqual(["> check-step 11-beta.mjs:"])
    const allowed = step(["11-beta"], { TSL_PARTIAL_OK: "1" })
    expect(allowed.status).toBe(0)
    expect(allowed.out).toContain("run-check: PARTIAL RUN (--step 11-beta)")
  }, ROW_OF_COMMANDS_MS)

  it("only the named steps run, in the order given, with no vitest phase; .mjs and an unambiguous slug are accepted", () => {
    const result = step(["72-alpha.mjs", "beta"], { TSL_PARTIAL_OK: "1" })
    expect(result.status).toBe(0)
    expect(result.ran).toEqual(["RAN 72-alpha", "RAN 11-beta"])
    expect(result.steps).toEqual(["> check-step 72-alpha.mjs:", "> check-step 11-beta.mjs:"])
    expect(result.out).not.toMatch(/^> pnpm /m)
    expect(result.out).not.toMatch(/^STEP vitest /m)
    expect(result.out).not.toMatch(/lake-build/)
  }, ROW_OF_COMMANDS_MS)

  it("a heavy step (number > 19) runs after the heavy-phase slot is taken, under the per-run TMPDIR", () => {
    const result = step(["72-alpha"], { TSL_PARTIAL_OK: "1" })
    expect(result.status).toBe(0)
    const slotAt = result.out.indexOf("run-check: heavy phase holds")
    expect(slotAt).toBeGreaterThan(-1)
    expect(slotAt).toBeLessThan(result.out.indexOf("RAN 72-alpha"))
    expect(result.out).toMatch(new RegExp(`RAN 72-alpha TMPDIR=${path.join(ROOT, ".reports", "tmp", "check-")}\\d+`))
    const statics = step(["10-alpha"], { TSL_PARTIAL_OK: "1" })
    expect(statics.status).toBe(0)
    expect(statics.out).not.toContain("run-check: heavy phase holds")
  }, ROW_OF_COMMANDS_MS)

  it("a failing step exits with its own status, with or without TSL_PARTIAL_OK, and stops the run", () => {
    const failed = step(["12-fails", "11-beta"], { TSL_PARTIAL_OK: "1" })
    expect(failed.status).toBe(7)
    expect(failed.ran).toEqual(["RAN 12-fails"])
    expect(failed.out).toContain("run-check: FAILED (exit 7)")
    expect(step(["12-fails"]).status).toBe(7)
  }, ROW_OF_COMMANDS_MS)

  it("refuses with exit 2 and the module list, before any step runs: an unknown name, a bare number, an ambiguous slug, no name", () => {
    for (const args of [["no-such-step"], ["71"], ["alpha"], [], ["11-beta", "no-such-step"]]) {
      const result = step(args, { TSL_PARTIAL_OK: "1" })
      expect(result.status, args.join(" ")).toBe(2)
      expect(result.ran, args.join(" ")).toEqual([])
      expect(result.steps, args.join(" ")).toEqual([])
      for (const name of Object.keys(modules)) expect(result.out, args.join(" ")).toContain(name.replace(/\.mjs$/, ""))
    }
    expect(step(["71"]).out).toContain("a bare number is ambiguous")
    expect(step(["alpha"]).out).toMatch(/"alpha" matches 2 modules/)
  }, ROW_OF_COMMANDS_MS)

  it("the real tree: the cheapest static step (13-idiom-freeze) runs alone through --step", () => {
    const result = step(["13-idiom-freeze"], { TSL_CHECK_STEPS_DIR: "" })
    expect(result.status).toBe(3)
    expect(result.steps).toEqual(["> check-step 13-idiom-freeze.mjs:"])
    expect(result.out).toContain("run-check: PARTIAL RUN (--step 13-idiom-freeze)")
  }, ROW_OF_COMMANDS_MS)
})
