/**
 * T-P4-22 (owner decision 2026-12-13, "do not run mutation tests on ci"): the check profile.
 *
 * Under the `ci` profile `pnpm check` skips exactly the listed check-steps (CI_SKIPPED_STEPS, each with its line),
 * vitest excludes exactly the listed Stryker-launching test files (CI_EXCLUDED_TESTS) and, while mutation is deferred, DEFERRED_EXCLUDED_TESTS (T-P6-117), and step 65 refuses its Stryker
 * modes; under the `local` profile nothing is skipped. While mutation testing is deferred (D-21 item 6, T-TRK-46) the
 * default skips, excludes and refuses the same, naming D-21. All sides are proven here, on the real run-check.mjs (its
 * `--step` mode over a scratch step directory), the real vitest config (`vitest list`) and the real step 65.
 */
import { existsSync, globSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, afterEach, describe, expect, it, vi } from "vitest"
import { CI_EXCLUDED_TESTS, CI_SKIP_REASON, CI_SKIPPED_STEPS, DEFERRED_EXCLUDED_TESTS, MUTATION_DEFERRED, checkProfile, excludedTests, skipLine, skipsStep } from "../scripts/lib/check-profile.mjs"
import { run as mutationGate } from "../scripts/check-steps/65-mutation.mjs"
import { loadsStarter } from "../scripts/lib/command-starters.mjs"
import { ECHO_LINE_MAX, capMarker, lineCapper } from "../scripts/lib/line-cap.mjs"
import { TEST_INCLUDE } from "../vitest.config.ts"
import { useCompileCache } from "./support/compile-cache.ts"
import { runCommand } from "./support/run-command.mjs"

useCompileCache()

const ROOT = process.cwd()
const D21_LINE = "68-test-time-budget: skipped while mutation testing is deferred (D-21; TSL_CHECK_PROFILE=local runs it)"
const scratch = mkdtempSync(path.join(os.tmpdir(), "tsl-run-check-profile-"))
afterAll(() => rmSync(scratch, { recursive: true, force: true }))
afterEach(() => vi.unstubAllEnvs())

describe("checkProfile: TSL_CHECK_PROFILE, else GITHUB_ACTIONS", () => {
  it("is ci exactly when GITHUB_ACTIONS is \"true\", else deferred while mutation is deferred and local once it is not", () => {
    for (const [mutationDeferred, fallback] of [[true, "deferred"], [false, "local"]] as const) {
      expect(checkProfile({}, mutationDeferred)).toBe(fallback)
      expect(checkProfile({ TSL_CHECK_PROFILE: "" }, mutationDeferred)).toBe(fallback)
      expect(checkProfile({ GITHUB_ACTIONS: "true" }, mutationDeferred)).toBe("ci")
      expect(checkProfile({ GITHUB_ACTIONS: "false" }, mutationDeferred)).toBe(fallback)
      expect(checkProfile({ GITHUB_ACTIONS: "1" }, mutationDeferred)).toBe(fallback)
      expect(checkProfile({ TSL_CHECK_PROFILE: "" , GITHUB_ACTIONS: "true" }, mutationDeferred)).toBe("ci")
    }
  })

  it("mutation is deferred today (D-21 item 6): the default is deferred", () => {
    expect(MUTATION_DEFERRED).toBe(true)
    expect(checkProfile({})).toBe("deferred")
  })

  it("an explicit ci or local keeps its meaning whether or not mutation is deferred", () => {
    for (const mutationDeferred of [true, false]) {
      expect(checkProfile({ TSL_CHECK_PROFILE: "local" }, mutationDeferred)).toBe("local")
      expect(checkProfile({ TSL_CHECK_PROFILE: "ci" }, mutationDeferred)).toBe("ci")
    }
  })

  it("an explicit TSL_CHECK_PROFILE wins over GITHUB_ACTIONS, both ways", () => {
    expect(checkProfile({ TSL_CHECK_PROFILE: "ci" })).toBe("ci")
    expect(checkProfile({ TSL_CHECK_PROFILE: "local", GITHUB_ACTIONS: "true" })).toBe("local")
    expect(checkProfile({ TSL_CHECK_PROFILE: "ci", GITHUB_ACTIONS: "false" })).toBe("ci")
  })

  it("refuses any other value (refuse, never guess)", () => {
    for (const value of ["CI", "github", "1", "true", " ci", "deferred"]) expect(() => checkProfile({ TSL_CHECK_PROFILE: value }), value).toThrow(`TSL_CHECK_PROFILE must be unset, "ci" or "local"; got "${value}"`)
  })
})

describe("the listed set (the audit of T-P4-22)", () => {
  it("CI skips exactly step 68 and the six Stryker-launching test files; local skips nothing", () => {
    expect([...CI_SKIPPED_STEPS]).toEqual(["68-test-time-budget"])
    expect([...CI_EXCLUDED_TESTS]).toEqual([
      "tests/drt-mutation-real-runs.test.ts",
      "tests/mutation-enumerate.test.ts",
      "tests/mutation-incremental.test.ts",
      "tests/mutation-ledger.test.ts",
      "tests/mutation-runner.test.ts",
      "tests/mutation-timeouts.test.ts",
    ])
    expect(excludedTests("ci")).toEqual([...CI_EXCLUDED_TESTS, ...DEFERRED_EXCLUDED_TESTS])
    expect(excludedTests("local")).toEqual([])
    expect(skipsStep("ci", "68-test-time-budget")).toBe(true)
    expect(skipsStep("local", "68-test-time-budget")).toBe(false)
    for (const kept of ["65-mutation", "66-mutation-attestation", "67-mutation-policy", "80-drt-pr"]) expect(skipsStep("ci", kept), kept).toBe(false)
    expect(skipLine("68-test-time-budget")).toBe("68-test-time-budget: skipped on CI (owner decision 2026-12-13)")
    expect(CI_SKIP_REASON).toBe("skipped on CI (owner decision 2026-12-13)")
  })

  it("the deferred profile skips the same step and files, each line naming D-21", () => {
    expect(excludedTests("deferred")).toEqual([...CI_EXCLUDED_TESTS, ...DEFERRED_EXCLUDED_TESTS])
    expect(skipsStep("deferred", "68-test-time-budget")).toBe(true)
    for (const kept of ["65-mutation", "66-mutation-attestation", "67-mutation-policy", "80-drt-pr"]) expect(skipsStep("deferred", kept), kept).toBe(false)
    expect(skipLine("68-test-time-budget", "deferred")).toBe(D21_LINE)
    expect(skipLine("68-test-time-budget", "ci")).toBe("68-test-time-budget: skipped on CI (owner decision 2026-12-13)")
  })

  it("the tests of the paused mutation gate are excluded only while mutation is deferred, never under local, and their line names D-21 (T-P6-117)", () => {
    expect([...DEFERRED_EXCLUDED_TESTS]).toEqual(["tests/mutation-gate.test.ts"])
    for (const deferred of [true, false]) expect(excludedTests("local", deferred), String(deferred)).toEqual([])
    for (const profile of ["ci", "deferred"]) {
      expect(excludedTests(profile, true), profile).toContain("tests/mutation-gate.test.ts")
      expect(excludedTests(profile, false), profile).toEqual([...CI_EXCLUDED_TESTS])
      expect(skipLine("tests/mutation-gate.test.ts", profile)).toBe("tests/mutation-gate.test.ts: skipped while mutation testing is deferred (D-21; TSL_CHECK_PROFILE=local runs it)")
    }
  })

  it("every listed step and test file exists", () => {
    for (const name of CI_SKIPPED_STEPS) expect(existsSync(path.join(ROOT, "scripts/check-steps", `${name}.mjs`)), name).toBe(true)
    for (const file of [...CI_EXCLUDED_TESTS, ...DEFERRED_EXCLUDED_TESTS]) expect(existsSync(path.join(ROOT, file)), file).toBe(true)
  })

  const launches = (source: string): boolean =>
    // the text of the command itself: no test file has it that does not start it
    /@stryker-mutator\/core\/bin\/stryker|["']stryker["'],\s*["']run["']/.test(source) ||
    /\b(coldRun|seededRerun)\(/.test(source) ||
    /\benumerate\(\s*"/.test(source) ||
    // other files import this script for its functions
    (loadsStarter(source) && /scripts\/drt-mutation\.mjs/.test(source)) ||
    // the one root of tests/support/drt-mutation-roots.ts on which a mutant can run
    /\bheavyRoot\(/.test(source)

  it("a test file that starts Stryker, a ledger run, an enumeration or a DRT mutant run is listed, and every listed file does", () => {
    const files = TEST_INCLUDE.flatMap((glob) => globSync(glob, { cwd: ROOT }))
      .filter((file) => !file.split(path.sep).includes("node_modules") && file !== "tests/run-check.test.ts")
      .sort()
    expect(files.length).toBeGreaterThan(100)
    expect(files.filter((file) => launches(readFileSync(path.join(ROOT, file), "utf8")))).toEqual([...CI_EXCLUDED_TESTS])
  })

  it("such a file is recognised however it starts the command (T-P6-508)", () => {
    const stryker = '(process.execPath, ["node_modules/@stryker-mutator/core/bin/stryker.js", "run"])'
    const mutants = '(process.execPath, ["scripts/drt-mutation.mjs", "--jobs", "1"])'
    for (const [load, start] of [
      ['import { spawnSync } from "node:child_process"', "spawnSync"],
      ['import { spawnSync as start } from "child_process"', "start"],
      ['import { runCommand } from "./support/run-command.mjs"', "runCommand"],
      ['import { outputOf as run } from "../../../tests/support/run-command.mjs"', "run"],
    ]) for (const command of [stryker, mutants]) expect(launches(`${load}\n${start}${command}`), `${load} ${command}`).toBe(true)
    expect(launches('import { checkFresh } from "../scripts/drt-mutation.mjs"')).toBe(false)
  })

  it("a kept test file that drives step 65's scored modes over a fake run pins the local profile, so it runs on CI too (check run 49077103976)", () => {
    // Step 65 refuses TSL_MUTATION=pr|nightly on the ci profile. tests/mutation-gate.test.ts and
    // tests/mutation-equivalents.test.ts drive those modes in process with an injected runStryker that writes a saved
    // report: scoring logic, no Stryker. They stub TSL_CHECK_PROFILE=local where they set the
    // mode, so both pass on CI (the first is excluded there only while mutation is deferred, T-P6-117).
    const drivesScoredMode = (source: string): boolean => /vi\.stubEnv\("TSL_MUTATION",\s*(?!"")/.test(source) && /runStryker:/.test(source)
    const files = TEST_INCLUDE.flatMap((glob) => globSync(glob, { cwd: ROOT }))
      .filter((file) => !file.split(path.sep).includes("node_modules") && file !== "tests/run-check.test.ts" && !CI_EXCLUDED_TESTS.includes(file))
      .sort()
    const driving = files.filter((file) => drivesScoredMode(readFileSync(path.join(ROOT, file), "utf8")))
    expect(driving).toEqual(["tests/mutation-equivalents.test.ts", "tests/mutation-gate.test.ts"])
    for (const file of driving) expect(readFileSync(path.join(ROOT, file), "utf8"), file).toMatch(/vi\.stubEnv\("TSL_CHECK_PROFILE", "local"\)/)
  })
})

describe("run-check.mjs skips the listed steps on CI and while mutation is deferred (full run and --step share runCheckStep)", () => {
  const stepsDir = mkdtempSync(path.join(scratch, "check-steps-"))
  const modules: Record<string, string> = {
    "11-beta.mjs": `export const title = "scratch beta"\nexport function run() { console.log("RAN 11-beta"); return 0 }\n`,
    "65-mutation.mjs": `export const title = "scratch 65"\nexport function run() { console.log("RAN 65-mutation"); return 0 }\n`,
    "68-test-time-budget.mjs": `export const title = "scratch 68"\nexport function run() { console.log("RAN 68-test-time-budget"); return 0 }\n`,
  }
  for (const [name, source] of Object.entries(modules)) writeFileSync(path.join(stepsDir, name), source)
  const slotDir = mkdtempSync(path.join(scratch, "slots-"))

  function step(args: string[], env: Record<string, string>) {
    const result = runCommand(process.execPath, ["scripts/run-check.mjs", "--step", ...args], {
      cwd: ROOT,
      limitMs: 60_000,
      env: { ...process.env, TSL_CHECK_STEPS_DIR: stepsDir, TSL_SLOT_DIR: slotDir, TSL_CHECK_SLOT_HELD: "", TSL_PARTIAL_OK: "1", GITHUB_ACTIONS: "", TSL_CHECK_PROFILE: "", ...env },
    })
    const out = `${result.stdout}${result.stderr}`
    return { status: result.code, out, ran: out.match(/^RAN \S+/gm) ?? [] }
  }
  const all = ["11-beta", "65-mutation", "68-test-time-budget"]

  it("a part of the net ends after the step that runs when a new commit of main waits, and says which steps were green (T-P6-749)", () => {
    const stop = path.join(mkdtempSync(path.join(scratch, "stop-")), "stop")
    const whole = step(["11-beta", "65-mutation"], { TSL_CHECK_PROFILE: "ci", TSL_NET_STOP: stop })
    expect(whole.ran).toEqual(["RAN 11-beta", "RAN 65-mutation"])
    expect(readFileSync(`${stop}.done`, "utf8")).toBe("11-beta\n65-mutation\n")
    writeFileSync(stop, "")
    const cut = step(["11-beta", "65-mutation"], { TSL_CHECK_PROFILE: "ci", TSL_NET_STOP: stop })
    expect(cut.status, cut.out).toBe(0)
    expect(cut.ran).toEqual(["RAN 11-beta"])
    expect(cut.out).toContain("run-check: GAVE WAY: the other steps did not run")
    expect(readFileSync(`${stop}.done`, "utf8")).toBe("11-beta\n65-mutation\n11-beta\n")
  })

  it("ci (TSL_CHECK_PROFILE=ci): 68 prints its skip line and does not run; the others run; the summary counts it apart", () => {
    const result = step(all, { TSL_CHECK_PROFILE: "ci" })
    expect(result.status).toBe(0)
    expect(result.ran).toEqual(["RAN 11-beta", "RAN 65-mutation"])
    expect(result.out).toContain("run-check: profile ci (TSL_CHECK_PROFILE=ci): no mutation testing on CI (owner decision 2026-12-13)")
    expect(result.out.match(/^68-test-time-budget: skipped on CI \(owner decision 2026-12-13\)$/gm)).toHaveLength(1)
    expect(result.out).toContain("STEP-SUMMARY (3 steps, ") // slot-wait, 11-beta, 65-mutation
    expect(result.out).toContain("; 1 step(s) skipped and 0 test file(s) excluded on CI)")
    expect(result.out).toMatch(/^ {2}68-test-time-budget: skipped on CI \(owner decision 2026-12-13\)$/m)
    expect(result.out).not.toMatch(/^STEP 68-test-time-budget /m)
  }, 90_000)

  it("ci by GITHUB_ACTIONS=true alone: the same skip", () => {
    const result = step(["68-test-time-budget"], { GITHUB_ACTIONS: "true" })
    expect(result.status).toBe(0)
    expect(result.ran).toEqual([])
    expect(result.out).toContain("run-check: profile ci (GITHUB_ACTIONS=true)")
    expect(result.out).toContain("68-test-time-budget: skipped on CI (owner decision 2026-12-13)")
  }, 90_000)

  it("the default while mutation is deferred: 68 prints its D-21 line and does not run; the others run; no line blames CI", () => {
    const result = step(all, {})
    expect(result.status).toBe(0)
    expect(result.ran).toEqual(["RAN 11-beta", "RAN 65-mutation"])
    expect(result.out).toContain(
      "run-check: profile deferred (the default): mutation testing is deferred (D-21; TSL_CHECK_PROFILE=local runs everything): skips 68-test-time-budget and excludes 7 Stryker-launching test file(s)",
    )
    // once where the step is skipped, once (indented) in the summary
    expect(result.out.split("\n").filter((line) => line.trim() === D21_LINE)).toEqual([D21_LINE, `  ${D21_LINE}`])
    expect(result.out).toContain("; 1 step(s) skipped and 0 test file(s) excluded while mutation testing is deferred (D-21))")
    expect(result.out).not.toContain("on CI")
  }, 90_000)

  it("the vitest phase names each excluded file, there and in the summary, with the reason of its profile", () => {
    // The filter matches no file: run-check names the exclusions, and vitest finds nothing to run.
    for (const [profile, reason] of [["", "skipped while mutation testing is deferred (D-21; TSL_CHECK_PROFILE=local runs it)"], ["ci", CI_SKIP_REASON]]) {
      const result = runCommand(process.execPath, ["scripts/run-check.mjs", "--vitest-only", "tests/no-such-file.test.ts"], {
        cwd: ROOT,
        limitMs: 60_000,
        env: { ...process.env, TSL_SLOT_DIR: slotDir, TSL_CHECK_SLOT_HELD: "", TSL_PARTIAL_OK: "1", GITHUB_ACTIONS: "", TSL_CHECK_PROFILE: profile },
      })
      const lines = result.stdout.split("\n")
      for (const file of CI_EXCLUDED_TESTS) expect(lines.filter((line) => line.trim().startsWith(`${file}: `)), file).toEqual([`${file}: ${reason}`, `  ${file}: ${reason}`])
      for (const file of DEFERRED_EXCLUDED_TESTS) expect(lines.filter((line) => line.trim().startsWith(`${file}: `)), file).toEqual([skipLine(file, "deferred"), `  ${skipLine(file, "deferred")}`])
    }
  }, 130_000)

  it("local (TSL_CHECK_PROFILE=local, also over GITHUB_ACTIONS=true), with mutation deferred: every step runs, nothing is skipped", () => {
    for (const env of [{ TSL_CHECK_PROFILE: "local" }, { TSL_CHECK_PROFILE: "local", GITHUB_ACTIONS: "true" }]) {
      const result = step(all, env)
      expect(result.status, JSON.stringify(env)).toBe(0)
      expect(result.ran, JSON.stringify(env)).toEqual(["RAN 11-beta", "RAN 65-mutation", "RAN 68-test-time-budget"])
      expect(result.out).toContain("run-check: profile local: nothing is skipped")
      expect(result.out).not.toMatch(/skipped on CI|D-21/)
      expect(result.out).toContain("STEP-SUMMARY (4 steps, ")
    }
  }, 90_000)

  it("an unknown TSL_CHECK_PROFILE stops the run with exit 2 before any step", () => {
    const result = step(all, { TSL_CHECK_PROFILE: "github" })
    expect(result.status).toBe(2)
    expect(result.ran).toEqual([])
    expect(result.out).toContain('run-check: TSL_CHECK_PROFILE must be unset, "ci" or "local"; got "github"')
  }, 90_000)
})

describe("vitest.config.ts excludes exactly the listed files on CI and while mutation is deferred, nothing under local", () => {
  const list = (profile: string): string[] => {
    const result = runCommand(path.join(ROOT, "node_modules/.bin/vitest"), ["list", "--filesOnly"], {
      cwd: ROOT,
      limitMs: 240_000,
      env: { ...process.env, TSL_CHECK_PROFILE: profile, GITHUB_ACTIONS: "" },
    })
    expect(result.code, result.stderr).toBe(0)
    return result.stdout
      .split("\n")
      .map((line) => line.replace(/^\[[a-z]+\] /, "").trim())
      .filter((line) => line.endsWith(".test.ts"))
      .sort()
  }

  it("the ci file set, and the default one while mutation is deferred, is the local one minus the listed files", () => {
    const local = list("local")
    const ci = list("ci")
    const listed: string[] = [...CI_EXCLUDED_TESTS, ...DEFERRED_EXCLUDED_TESTS]
    for (const file of listed) expect(local, file).toContain(file)
    expect(local.length).toBeGreaterThan(100)
    expect(ci).toEqual(local.filter((file) => !listed.includes(file)))
    expect(list("")).toEqual(ci)
  }, 300_000)
})

describe("step 65 refuses its Stryker modes on CI and while mutation is deferred", () => {
  const noStryker = () => {
    throw new Error("a Stryker run started")
  }

  it("TSL_MUTATION=pr or nightly under the ci profile: exit 2 with the owner-decision message, before any Stryker run", () => {
    const errors: string[] = []
    const spy = vi.spyOn(console, "error").mockImplementation((line: string) => void errors.push(line))
    try {
      for (const [mode, env] of [["pr", { TSL_CHECK_PROFILE: "ci" }], ["nightly", { TSL_CHECK_PROFILE: "ci" }], ["pr", { TSL_CHECK_PROFILE: "", GITHUB_ACTIONS: "true" }]] as const) {
        vi.stubEnv("TSL_MUTATION", mode)
        for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value)
        expect(mutationGate({ root: ROOT, runStryker: noStryker }), mode).toBe(2)
        expect(errors.pop()).toMatch(new RegExp(`^mutation gate: TSL_MUTATION=${mode} refuses to start on CI \\(owner decision 2026-12-13: do not run mutation tests on ci\\)`))
        vi.unstubAllEnvs()
      }
    } finally {
      spy.mockRestore()
    }
  }, 60_000)

  it("TSL_MUTATION=pr or nightly with the profile unset while mutation is deferred: exit 2 naming D-21, before any Stryker run", () => {
    const errors: string[] = []
    const spy = vi.spyOn(console, "error").mockImplementation((line: string) => void errors.push(line))
    try {
      for (const mode of ["pr", "nightly"]) {
        vi.stubEnv("TSL_MUTATION", mode)
        vi.stubEnv("TSL_CHECK_PROFILE", "")
        vi.stubEnv("GITHUB_ACTIONS", "")
        expect(mutationGate({ root: ROOT, runStryker: noStryker }), mode).toBe(2)
        expect(errors.pop()).toBe(`mutation gate: TSL_MUTATION=${mode} refuses to start while mutation testing is deferred (D-21; TSL_CHECK_PROFILE=local runs it)`)
      }
    } finally {
      spy.mockRestore()
    }
  }, 60_000)

  it("the unset mode's consistency check runs on CI as everywhere (exit 0)", () => {
    vi.stubEnv("TSL_MUTATION", "")
    vi.stubEnv("TSL_CHECK_PROFILE", "ci")
    expect(mutationGate({ root: ROOT, runStryker: noStryker })).toBe(0)
  }, 60_000)

  it("locally the pr mode is not refused: with nothing changed since HEAD it reaches the diff and mutates nothing (exit 0)", () => {
    vi.stubEnv("TSL_MUTATION", "pr")
    vi.stubEnv("TSL_MUTATION_BASE", "HEAD")
    vi.stubEnv("TSL_CHECK_PROFILE", "local")
    const lines: string[] = []
    const spy = vi.spyOn(console, "log").mockImplementation((line: string) => void lines.push(line))
    try {
      expect(mutationGate({ root: ROOT, runStryker: noStryker })).toBe(0)
    } finally {
      spy.mockRestore()
    }
    expect(lines.at(-1)).toMatch(/^mutation gate: no source of tsir, front, translate changed since HEAD; nothing to mutate$/)
  }, 60_000)

  it("an unknown TSL_CHECK_PROFILE with a Stryker mode is exit 2, never a run", () => {
    vi.stubEnv("TSL_MUTATION", "nightly")
    vi.stubEnv("TSL_CHECK_PROFILE", "github")
    const spy = vi.spyOn(console, "error").mockImplementation(() => {})
    try {
      expect(mutationGate({ root: ROOT, runStryker: noStryker })).toBe(2)
    } finally {
      spy.mockRestore()
    }
  }, 60_000)
})

describe("run-check caps each echoed line of vitest's output (the cause of the `context canceled` runs)", () => {
  const capped = (chunks: Array<string | Buffer>, max: number): string => {
    let out = ""
    const capper = lineCapper((text: string) => void (out += text), max)
    for (const chunk of chunks) capper.write(chunk)
    capper.end()
    return out
  }

  it("a line up to the cap is echoed whole; a longer one is cut at the cap and ends with the count of what was cut", () => {
    expect(capped(["abc\n", "abcd\n", "abcdef\n"], 4)).toBe(`abc\nabcd\nabcd${capMarker(2)}\n`)
    expect(capMarker(1_990_000)).toBe(" … [run-check: 1990000 more characters of this line not shown]")
    expect(ECHO_LINE_MAX).toBe(10_000)
  })

  it("chunks split anywhere: a long line across chunks, several lines in one chunk, a split multi-byte character", () => {
    expect(capped(["ab", "cdef", "gh\nxy", "z\n"], 4)).toBe(`abcd${capMarker(4)}\nxyz\n`)
    const euro = Buffer.from("é€\n", "utf8")
    expect(capped([euro.subarray(0, 1), euro.subarray(1, 3), euro.subarray(3)], 4)).toBe("é€\n")
    expect(capped(["ab\r\n", "\n"], 4)).toBe("ab\r\n\n")
  })

  it("a last line with no newline is cut too, and end() adds its marker", () => {
    expect(capped(["abcdefg"], 3)).toBe(`abc${capMarker(4)}`)
    expect(capped(["abc"], 3)).toBe("abc")
  })

  it("on the real run: the 2 MB stdout row of packages/drt/test/tsrunner.test.ts is echoed capped, with no line over the cap", () => {
    const slotDir = mkdtempSync(path.join(scratch, "vitest-slots-"))
    const result = runCommand(process.execPath, ["scripts/run-check.mjs", "--vitest-only", "packages/drt/test/tsrunner.test.ts", "-t", "2 MB written to stdout"], {
      cwd: ROOT,
      limitMs: 240_000,
      env: { ...process.env, TSL_SLOT_DIR: slotDir, TSL_CHECK_SLOT_HELD: "", TSL_PARTIAL_OK: "1" },
    })
    const lines = `${result.stdout}${result.stderr}`.split("\n")
    expect(lines.filter((line) => line.endsWith(capMarker(2_000_000 - ECHO_LINE_MAX))).length).toBeGreaterThanOrEqual(1)
    expect(Math.max(...lines.map((line) => line.length))).toBeLessThanOrEqual(ECHO_LINE_MAX + capMarker(2_000_000).length)
    // the row itself passed (the ratchet then fails the partial run only because the listed known failures did not run)
    expect(result.stdout).toMatch(/1 passed/)
  }, 300_000)
})
