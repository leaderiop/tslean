import { spawn } from "node:child_process"
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import { testFilesAtATime } from "../scripts/lib/check-slots.mjs"
import { greenCounts } from "../scripts/lib/suite-record.mjs"
import { readNet, writeNet } from "../scripts/lib/net.mjs"
import { readRecord, writeRecord } from "../scripts/lib/test-record.mjs"
import { turnOn } from "../scripts/lib/test-reuse.mjs"
import { commit, DATA, dir, environment, GIT, git, install, LEAF, LEAN, linux, node, PACKAGE, pathWithTools, put, root, store, test, useRepository } from "./support/reuse-repository.ts"

/** What the commands reuse (T-P6-375): test-record.mjs, heavy.mjs and run-check.mjs in the small repository. */

/** Many processes per row, on a machine that may be busy with other checks: a bound on a hang only. */
vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 })
useRepository()

describe.runIf(linux)("the commands", () => {
  const run = (...args: string[]) => node(["scripts/test-record.mjs", "run", ...args])

  it("run --fresh tells the tests to share no work", () => {
    install()
    test(LEAF, '  console.log("FRESH", process.env.TSL_TEST_FRESH, process.env.TSL_LEAN_PROBE_CACHE)')
    expect(run("--fresh", LEAF).text).toContain("FRESH 1 again")
  })

  it("run: each file once, then from its record; `--fresh` and TSL_CHECK_FRESH=1 run all; the last lines are those of vitest", () => {
    install()
    const one = run("packages/p")
    expect(one, one.text).toMatchObject({ status: 0 })
    expect(one.text).toContain("test-reuse: 3 test files: 0 reused, 3 ran alone, 0 run in vitest")
    const two = run("packages/p/", GIT)
    expect(two, two.text).toMatchObject({ status: 0 })
    expect(two.text).toContain("test-reuse: 4 test files: 3 reused, 1 ran alone, 0 run in vitest")
    expect(greenCounts(two.text)).toEqual({ files: "4 passed (4)", tests: "4 passed (4)" })
    expect(two.text).toContain("test-record: 3 of the files reused, not run\n")
    // Git's file can have no key: it runs alone each time (T-P6-747). A known failure goes to vitest, and the tests of all three are in the sum.
    put("tests/known-failures.json", JSON.stringify([{ id: `${LEAF} > t` }]))
    const three = run(LEAF, DATA, GIT)
    expect(three.text).toContain(`${LEAF} runs in vitest: it is in the list of known failures`)
    expect(three.text).toContain("1 reused, 1 ran alone, 1 run in vitest")
    expect(greenCounts(three.text)).toEqual({ files: "3 passed (3)", tests: "3 passed (3)" })
    for (const [args, extra] of [[["--fresh"], {}], [[], { TSL_CHECK_FRESH: "1" }]] as const) {
      const fresh = node(["scripts/test-record.mjs", "run", ...args, LEAF], extra)
      expect(fresh, fresh.text).toMatchObject({ status: 0 })
      expect(fresh.text).toContain("every test file runs in vitest")
      expect(greenCounts(fresh.text)).toEqual({ files: "1 passed (1)", tests: "1 passed (1)" })
    }
  })

  it("run: red in vitest is red, a name without a test file is red, and a project can be left out", () => {
    install()
    put("packages/p/src/deep.ts", "export const deep = 8\n")
    const red = run(LEAF, PACKAGE)
    expect(red, red.text).toMatchObject({ status: 1 })
    expect(red.text).toContain("expected 8 to be 7")
    expect(greenCounts(red.text)).toBeNull()
    expect(run("packages/p", "packages/none")).toMatchObject({ status: 1, text: "test-record: no test file in packages/none\n" })
    expect(run()).toMatchObject({ status: 1, text: "test-record: no test file in no argument\n" })
    expect(run("--project=!unit", LEAF).text).toContain("no test file in")
    expect(run("--project=stress", LEAF).text).toContain("no test file in")
    expect(run("--project=unit", PACKAGE)).toMatchObject({ status: 0 })
    expect(run("--project=!stress", PACKAGE)).toMatchObject({ status: 0 })
  })

  it("run: where the parser of vitest cannot be loaded, a comment in the settings ends the records too, and that is said once (T-P6-699)", () => {
    // The vitest of the small repository hands on ours, and beside it there is no vite. The one that starts our tests may name ours in NODE_PATH.
    install()
    const without = () => node(["scripts/test-record.mjs", "run", LEAF, DATA], { NODE_PATH: "" })
    const said = /comments in the settings of vitest count as code, since the parser cannot be loaded: Cannot find module 'vite'/g
    expect(without().text.match(said)).toHaveLength(1)
    expect(without().text).toContain("2 reused, 0 ran alone")
    put("vitest.config.ts", `// Why the project has these files.\n${readFileSync(path.join(root, "vitest.config.ts"), "utf8")}`)
    const after = without()
    expect(after, after.text).toMatchObject({ status: 0 })
    expect(after.text).toContain("0 reused, 2 ran alone")
    expect(after.text).toContain("2 × the settings changed")
  })

  it("run: other rules of the key end the records, and a run without reuse that finds a wrong record is red", () => {
    install()
    run(LEAF)
    const rules = path.join(root, "scripts/lib/record-key.mjs")
    const text = readFileSync(rules, "utf8")
    writeFileSync(rules, `${text}// other rules\n`)
    expect(run(LEAF).text).toContain("0 reused, 1 ran alone")
    writeFileSync(rules, text)
    expect(run(LEAF).text).toContain("1 reused, 0 ran alone")
    // The newest record is the one of the other rules; this one is of the rules as they are.
    run("--fresh", LEAF)
    turnOn(store)
    run(LEAF)
    writeRecord(store, { ...readRecord(store, LEAF)!, counts: { passed: 2, failed: 0, skipped: 0 } })
    const wrong = run("--fresh", LEAF)
    expect(wrong, wrong.text).toMatchObject({ status: 1 })
    expect(wrong.text).toContain("test-record: A RECORD WAS WRONG")
    expect(greenCounts(wrong.text.slice(wrong.text.indexOf("A RECORD WAS WRONG")))).toBeNull()
  })

  it("on: turns the reuse on and drops the records", () => {
    install()
    run(LEAF)
    writeFileSync(path.join(store, "OFF"), JSON.stringify({ at: "x", commit: "y", differences: ["z"] }))
    expect(run(LEAF).text).toContain("THE REUSE IS OFF, tell the owner. It was turned off at x by the check of y: z")
    expect(node(["scripts/test-record.mjs", "on"])).toMatchObject({ status: 0 })
    expect(run(LEAF).text).toContain("0 reused, 1 ran alone")
  })

  it("a suite of the heavy-run queue reuses the files that did not change, and `--fresh` none", () => {
    // The queue keeps no record of a suite that leaves what it does not know, as this small Lake does.
    rmSync(path.join(root, LEAN))
    const shares = path.join(dir, "shares")
    test(LEAF, `  if (process.env.TSL_TEST_FRESH === "1") fs.writeFileSync(${JSON.stringify(shares)}, "no")\n  expect(leaf).toBe(7)`, 'import { leaf } from "../src/leaf.ts"')
    install()
    const queue = { TSL_SLOT_DIR: path.join(dir, "slots"), TSL_HEAVY_MAX_LOAD: "1000000", TSL_HEAVY_SETTLE_MS: "0", TSL_HEAVY_POLL_MS: "50", TMPDIR: os.tmpdir() }
    const suite = (...flags: string[]) => node(["scripts/heavy.mjs", "--kind", "suite", ...flags, "--", "npx", "vitest", "run", "packages/p"], queue)
    const one = suite()
    expect(one, one.text).toMatchObject({ status: 0 })
    expect(one.text).toContain("0 reused, 2 ran alone")
    expect(one.text).toContain("heavy: RECORDED npx vitest run packages/p → exit 0, 2 passed (2), files 2 passed (2)")
    expect(suite().text).toContain("heavy: REUSED")
    put("packages/p/test/fixtures/in.json", "7\n\n")
    commit("a fixture")
    const cheap = suite("--stage", "first")
    expect(cheap, cheap.text).toMatchObject({ status: 1 })
    const red = suite()
    expect(red, red.text).toMatchObject({ status: 1 })
    // By the load of the machine it is red at once, or in vitest too.
    expect(red.text).toMatch(/1 reused, 0 ran alone, (?:1 run in vitest|0 run in vitest, 1 RED)\n/)
    put("packages/p/test/fixtures/in.json", "7\n")
    put("packages/p/src/other.ts", "")
    commit("back")
    expect(existsSync(shares)).toBe(false)
    expect(suite("--fresh").text).toContain("test-reuse: every test file runs in vitest: --fresh")
    expect(existsSync(shares), "the tests share no work").toBe(true)
    put("packages/p/src/other.ts", "1\n")
    commit("other")
    for (const _ of [1, 2]) expect(suite("--stage", "first"), "green of its cheap files is no record of the suite").toMatchObject({ status: 0, text: expect.not.stringMatching(/heavy: RE(?:USED|CORDED)/) })
    const last = suite()
    expect(last.text).toContain("2 reused, 0 ran alone, 0 run in vitest")
    expect(last.text).toContain("heavy: RECORDED")
  })

  describe("a suite that has to wait for its place looks at the records meanwhile (T-P6-850)", () => {
    const WAITS = "waiting for a check slot"
    /** The queue on a machine whose memory the row gives; `start` begins the suite, `said` waits for a line of it. */
    const queue = () => {
      rmSync(path.join(root, LEAN))
      install()
      const meminfo = path.join(dir, "meminfo")
      const free = (gib: number): void => writeFileSync(meminfo, `MemTotal: ${64 * 1024 ** 2} kB\nMemAvailable: ${gib * 1024 ** 2} kB\nSwapTotal: 0 kB\nSwapFree: 0 kB\n`)
      free(60)
      const env = { TSL_SLOT_DIR: path.join(dir, "slots"), TSL_HEAVY_MAX_LOAD: "", TSL_HEAVY_MIN_IDLE: "0", TSL_HEAVY_IDLE_WINDOW_MS: "100", TSL_HEAVY_SETTLE_MS: "0", TSL_HEAVY_POLL_MS: "50", TSL_HEAVY_MEMINFO: meminfo, TMPDIR: os.tmpdir() }
      const words = ["scripts/heavy.mjs", "--kind", "suite", "--", "npx", "vitest", "run", "packages/p"]
      const start = () => {
        const child = spawn(process.execPath, words, { cwd: root, env: environment({ PATH: pathWithTools(path.join(dir, "bin")), ...env }) })
        let text = ""
        for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => (text += chunk))
        const ended = new Promise<{ status: number | null; text: string }>((resolve) => child.on("close", (status) => resolve({ status, text })))
        const said = (what: string) => vi.waitFor(() => expect(text).toContain(what), { timeout: 60_000, interval: 50 })
        return { ended, said, text: () => text }
      }
      return { free, start, suite: () => node(words, env) }
    }
    /** A file that no test reads, so that the record of the whole suite does not answer. */
    const other = (text: string) => (put("packages/p/src/other.ts", text), commit("other"))

    it("and ends with their result when each counts, without any place", async () => {
      const { free, start, suite } = queue()
      expect(suite()).toMatchObject({ status: 0 })
      other("1\n")
      free(1)
      const { status, text } = await start().ended
      expect(status, text).toBe(0)
      expect(text).toContain(WAITS)
      expect(text).toContain("2 reused, 0 ran alone, 0 run in vitest")
      expect(text).toContain("heavy: RECORDED npx vitest run packages/p → exit 0, 2 passed (2), files 2 passed (2)")
      expect(text).toContain("so it took no place")
      expect(text).not.toMatch(/heavy: slot-/)
      expect(readdirSync(path.join(dir, "slots")).filter((name) => /^(?:slot|wait)-/.test(name))).toEqual([])
      free(60)
      expect(suite().text, "the next one asks the record of the suite").toContain("heavy: REUSED")
    })

    it("and waits on when one file has to run; what changes during the wait is judged as it is then", async () => {
      const { free, start, suite } = queue()
      expect(suite()).toMatchObject({ status: 0 })
      put("packages/p/test/fixtures/in.json", "7\n\n")
      commit("a fixture")
      free(1)
      const waiting = start()
      await waiting.said(WAITS)
      await waiting.said("looked at the records: some test files have to run")
      expect(waiting.text()).not.toContain("took no place")
      put("packages/p/test/fixtures/in.json", "7\n")
      put("packages/p/src/leaf.ts", 'import { deep } from "./deep.ts"\nexport const leaf = deep + 1\n')
      commit("the fixture is back, and the code is another one")
      free(60)
      const { status, text } = await waiting.ended
      expect(status, text).toBe(1)
      expect(text).toMatch(/heavy: slot-/)
      expect(text, "the fixture, as it is now").toMatch(new RegExp(`${DATA}.*reused`))
    })

    it("and a suite with a red file does not end before its place", async () => {
      const { free, start, suite } = queue()
      test(DATA, "  expect(1).toBe(2)")
      commit("red")
      expect(suite()).toMatchObject({ status: 1 })
      free(1)
      const waiting = start()
      await waiting.said("looked at the records: some test files have to run")
      free(60)
      expect(await waiting.ended).toMatchObject({ status: 1 })
    })
  })

  it("the two stages of a suite: the first runs what is cheap or was never timed, the second the rest and nothing that was green on this tree; a red file runs in both (T-P6-832)", () => {
    install()
    const first = () => run("--stage", "first", "packages/q")
    const second = () => run("--stage", "second", "packages/q")
    expect(run("packages/q")).toMatchObject({ status: 0 })
    writeRecord(store, { ...readRecord(store, PACKAGE)!, ms: 41_000, aloneMs: 41_000 })
    put(PACKAGE, `${readFileSync(path.join(root, PACKAGE), "utf8")}// another text\n`)
    commit("the dear file is another one")
    const one = first()
    expect(one, one.text).toMatchObject({ status: 0 })
    expect(one.text).toContain("1 dear test file(s) are left to the second stage")
    expect(one.text).toContain("0 reused, 1 ran alone, 0 run in vitest")
    expect(one.text).not.toContain(`${PACKAGE} `)
    // Git's file has no key, so no record could say that it was green.
    const two = second()
    expect(two, two.text).toMatchObject({ status: 0 })
    expect(two.text).toMatch(new RegExp(`${GIT}.*reused from the first stage of this gate`))
    expect(two.text).toContain("1 reused, 1 ran alone, 0 run in vitest")
    expect(greenCounts(two.text), "of the whole suite").toEqual({ files: "2 passed (2)", tests: "2 passed (2)" })
    expect(run("packages/q").text, "only the second stage takes it").toContain("1 reused, 1 ran alone")
    expect(node(["scripts/test-record.mjs", "run", "--stage", "second", "packages/q"], { TSL_CHECK_FRESH: "1" }).text).toContain("every test file runs in vitest")
    put("note.txt", "an edit")
    expect(second().text, "another tree").not.toContain("first stage of this gate")
    commit("an edit")
    expect(second().text, "another commit").not.toContain("first stage of this gate")
    test(GIT, "  expect(1).toBe(2)")
    commit("a red one")
    expect(first()).toMatchObject({ status: 1 })
    const red = second()
    expect(red, red.text).toMatchObject({ status: 1 })
    expect(red.text, "what was green stays").toMatch(new RegExp(`${PACKAGE}.*reused from the first stage of this gate`))
    expect(red.text).not.toMatch(new RegExp(`${GIT}.*reused from`))
    const none = node(["scripts/test-record.mjs", "run", "--stage", "first", "packages/q"], { TSL_CHECK_FRESH: "1" })
    expect(none, none.text).toMatchObject({ status: 0, text: "test-record: nothing ran: without the records of this machine the second stage runs every file\n" })
    expect(run("--stage", "third", "packages/q").status).not.toBe(0)
  })

  it.each([
    ["leaves an error outside the tests", '  void Promise.reject(new Error("outside"))\n  expect(1).toBe(1)'],
    ["ends its process", '  process.kill(process.pid, "SIGKILL")'],
  ])("a test file that %s is red in each stage, however often it runs: vitest calls it green then (T-P6-832)", (_, body) => {
    install()
    test(GIT, body)
    // A file of that list runs in vitest. Alone it is red at once.
    put("tests/known-failures.json", JSON.stringify([{ id: `${GIT} > another test` }]))
    commit("it")
    const stages = ["first", "first", "second"].map((stage) => run("--stage", stage, "packages/q"))
    expect(stages.map(({ status }) => status), stages.map(({ text }) => text).join("\n---\n")).toEqual([1, 1, 1])
    for (const { text } of stages) {
      expect(text).toContain(`${GIT} runs in vitest`)
      expect(text).not.toMatch(new RegExp(`${GIT}.*reused from`))
    }
  })

  it("what the first stage ran green does not count with other packages, and a red file stays in that stage though it is dear now (T-P6-832)", () => {
    install()
    const first = () => run("--stage", "first", "packages/q")
    const second = () => run("--stage", "second", "packages/q")
    expect(first()).toMatchObject({ status: 0 })
    expect(second().text).toContain("reused from the first stage of this gate")
    put("node_modules/dep/index.js", "export const seven = 8\n")
    put("node_modules/.pnpm/lock.yaml", "other\n")
    const other = second()
    expect(other, other.text).toMatchObject({ status: 1 })
    expect(other.text).not.toContain("first stage of this gate")
    expect(first(), "red now").toMatchObject({ status: 1 })
    const dear = () => writeRecord(store, { ...readRecord(store, PACKAGE)!, ms: 41_000, aloneMs: 41_000 })
    dear()
    const again = first()
    expect(again, again.text).toMatchObject({ status: 1 })
    expect(again.text).not.toContain("left to the second stage")
    put("packages/p/src/deep.ts", "export const deep = 6\n")
    commit("another tree, as in the search for the branch at fault")
    expect(first()).toMatchObject({ status: 1 })
    test(PACKAGE, "  expect(seven).toBe(8)", 'import { seven } from "dep"')
    commit("the repair")
    expect(first()).toMatchObject({ status: 0 })
    dear()
    test(PACKAGE, "  expect(seven).toBe(8) // and", 'import { seven } from "dep"')
    commit("green since, so it is dear like any other")
    expect(first().text).toContain("1 dear test file(s) are left to the second stage")
    writeFileSync(path.join(store, "OFF"), JSON.stringify({ at: "x", commit: "y", differences: ["z"] }))
    expect(first(), "without the reuse the second stage runs every file").toMatchObject({ status: 0 })
    expect(second().text).toContain("every test file runs in vitest")
  })

  it("the vitest phase of the full check: everything when the net is overdue, then the records, and a wrong record makes it red", () => {
    install()
    put("tests/known-failures.json", "[]\n")
    // As TypeScript does, it asks in every folder above; a check has another temporary folder each time.
    test(GIT, `  fs.appendFileSync(${JSON.stringify(path.join(dir, "fresh"))}, process.env.TSL_TEST_FRESH + ",")\n  execFileSync("git", ["log"])`)
    test(DATA, `  for (let at = process.env.TMPDIR!; at !== "/"; at = at.slice(0, at.lastIndexOf("/")) || "/") fs.existsSync(\`\${at}/tsconfig.json\`)`)
    commit("known")
    const check = (extra: Record<string, string> = {}) => node(["scripts/run-check.mjs", "--tests-only"], { TSL_SLOT_DIR: path.join(dir, "slots"), TSL_MIN_FREE_GB: "0", TSL_PARTIAL_OK: "1", ...extra })
    const daily = check()
    expect(daily, daily.text).toMatchObject({ status: 0 })
    expect(daily.text).toContain("test-reuse: every test file runs in vitest: the daily net has not been full for 36 hours, so this check of main reuses nothing")
    expect(daily.text).toContain("run-check: every check-step runs, none is reused (the daily net has not been full for 36 hours, so this check of main reuses nothing)")
    expect(daily.text).toContain("0 records would have been used, 0 of them wrong")
    const next = check()
    expect(next, next.text).toMatchObject({ status: 0 })
    expect(next.text).toContain("0 reused, 5 ran alone, 0 run in vitest")
    const third = check()
    expect(third.text).toContain("4 reused, 1 ran alone, 0 run in vitest")
    expect(third.text).not.toContain("every check-step runs")
    expect(readFileSync(path.join(dir, "fresh"), "utf8"), "the daily run, then two alone: its file can have no key").toBe("1,undefined,undefined,")
    writeNet(store, (state: { tried?: number }) => delete state.tried)
    const again = check()
    expect(again, again.text).toMatchObject({ status: 0 })
    expect(again.text).toContain("4 files compared with their records")
    expect(again.text, "the check-steps did not run (T-P6-817)").not.toContain("the net is FULL")
    expect(readNet(store)).not.toHaveProperty("full")
    put("tests/known-failures.json", JSON.stringify([{ id: `${LEAF} > t` }]))
    commit("one known failure")
    const fourth = check()
    expect(fourth.text).toContain("3 reused, 1 ran alone, 1 run in vitest")
    expect(fourth.text, "vitest gets the one file").toMatch(/ Test Files {2}1 passed \(1\)/)
    put("tests/known-failures.json", "[]\n")
    commit("none")
    // An input no list holds: only the run without reuse can find it.
    const record = readRecord(store, LEAF)!
    writeRecord(store, { ...record, counts: { passed: 2, failed: 0, skipped: 0 } })
    const wrong = check({ TSL_CHECK_FRESH: "1" })
    expect(wrong, wrong.text).toMatchObject({ status: 1 })
    expect(wrong.text).toContain(`run-check: A RECORD WAS WRONG, the reuse is now OFF on this machine, tell the owner: ${LEAF}: recorded 2 passed`)
    expect(check().text).toContain("THE REUSE IS OFF")
  })

  it("the whole check alone tells the reuse that it ended green, and only when nothing has made its code another one (T-P6-817)", () => {
    const text = readFileSync(path.join(import.meta.dirname, "../scripts/run-check.mjs"), "utf8")
    expect(text.trimEnd().endsWith("\nisWholeCheck = true\nfinish(0)"), "after the last step").toBe(true)
    expect(text.split("isWholeCheck = true")).toHaveLength(2)
    const end = text.slice(text.indexOf("\nfunction finish(code) {"), text.indexOf("\n}\n", text.indexOf("\nfunction finish(code) {")))
    const at = end.indexOf("if (isWholeCheck && code === 0) checkEndsGreen()")
    expect(at).toBeGreaterThan(0)
    expect(end.slice(at), "its code is final there").not.toMatch(/\bcode = /)
  })

  /** The check that makes the records has the variables of the net, as with the sentinel: they are in every key. */
  const shell = () => ({ TSL_SLOT_DIR: path.join(dir, "slots"), TSL_HEAVY_MAX_LOAD: "1000000", TSL_HEAVY_SETTLE_MS: "0", TSL_HEAVY_POLL_MS: "50", TSL_HEAVY_NO_SCOPE: "1", TSL_MIN_FREE_GB: "0" })
  const net = (...args: string[]) => node(["scripts/net.mjs", ...args], shell())
  const makeRecords = () => {
    const made = node(["scripts/test-record.mjs", "run", "packages/"], shell())
    expect(made, made.text).toMatchObject({ status: 0 })
  }
  /** The steps of the real repository have nothing to judge here: they were made an hour ago. */
  const installNet = (workers = 1) => {
    install()
    put("tests/support/random.ts", readFileSync(path.join(import.meta.dirname, "support/random.ts"), "utf8"))
    put("tests/known-failures.json", "[]\n")
    put("vitest.config.ts", `export default { test: { isolate: false, pool: "forks", maxWorkers: ${workers}, projects: [{ test: { name: "unit", include: ["packages/*/test/*.test.ts"], exclude: [], setupFiles: ["scripts/lib/leftovers-setup.mjs"], testTimeout: 30000, hookTimeout: 30000 } }] } }\n`)
    commit("known")
    writeNet(store, (next) => Object.assign(next, { steps: Date.now() - 3_600_000, full: Date.now() - 3_600_000 }))
  }

  /** A commit of main that changes one file, made by a shell while a part waits or runs. */
  const COMMIT = "git -c user.name=t -c user.email=t@example.invalid -c commit.gpgsign=false commit -q -m new"
  const changing = (file: string) => `mkdir -p "$(dirname ${file})" && date +%N >> ${file} && git add ${file} && ${COMMIT}`

  it("a new commit of main does not wait for a part: the file that runs ends and counts, the next one does not begin (T-P6-749)", () => {
    for (const file of [GIT, LEAN, PACKAGE]) rmSync(path.join(root, file))
    installNet()
    // In a part of the net alone: main gets a commit, and the test goes on for longer than the net needs to see it.
    const slow = `  if (process.env.TSL_TEST_FRESH) execFileSync("sh", ["-c", ${JSON.stringify(`${changing("notes/new.txt")} && sleep 6`)}])`
    for (const file of [LEAF, DATA]) test(file, slow)
    commit("two files")
    makeRecords()
    const part = net()
    expect(part, part.text).toMatchObject({ status: 3 })
    expect(part.text).toContain("net: main has a new commit: the part ends after what runs now")
    expect(part.text).toContain("test-reuse: GAVE WAY after 1 of 2 test files: the others did not run")
    expect(part.text).toContain("net: 1 of the 2 files compared; not compared: ")
    expect(part.text).not.toMatch(/WRONG|RED/)
    const rest = net()
    expect(rest, rest.text).toMatchObject({ status: 0 })
    expect(rest.text).toContain("net: 1 of the 1 files compared\n")
  })

  it("commits of plan documents alone do not end a part (T-P6-749)", () => {
    for (const file of [GIT, LEAN, PACKAGE]) rmSync(path.join(root, file))
    installNet()
    const slow = `  if (process.env.TSL_TEST_FRESH) execFileSync("sh", ["-c", ${JSON.stringify(`${changing(".plan/phases/P6/tasks/T-1.md")} && sleep 6`)}])`
    for (const file of [LEAF, DATA]) test(file, slow)
    commit("two files")
    makeRecords()
    const before = git("rev-parse", "HEAD")
    const part = net()
    expect(git("rev-parse", "HEAD")).not.toBe(before)
    expect(part, part.text).toMatchObject({ status: 0 })
    expect(part.text).toContain("net: 2 of the 2 files compared\n")
    expect(part.text).not.toContain("main has a new commit")
  })

  it.each([[37, 1, "keeps its place, and runs"], [1, 1, "ends"], [1, 31, "keeps its place, and runs"]])("a part whose file waits for %d h, %d h after the net was full, and that is in the queue when main gets a commit %s (T-P6-749, T-P6-817)", (age, full) => {
    const isLate = age > 36 || full > 30
    for (const file of [GIT, LEAN, PACKAGE, DATA]) rmSync(path.join(root, file))
    installNet()
    commit("one file")
    makeRecords()
    writeNet(store, (next) => Object.assign(next, { files: { [LEAF]: { since: Date.now() - age * 3_600_000 } }, full: Date.now() - full * 3_600_000 }))
    // Every place is taken, until some seconds after the commit.
    const slots = path.join(dir, "slots")
    for (const name of [0, 1, 2, 3, 4, 5, 6, 7].flatMap((n) => [`slot-${n}`, `slot-suite-${n}`, `slot-low-${n}`, `slot-low-suite-${n}`])) {
      put(path.relative(root, path.join(slots, name, "owner.json")), JSON.stringify({ kind: "suite", token: name, pid: process.pid, startedAt: Date.now() }))
    }
    const other = spawn("sh", ["-c", `until ls ${slots} | grep -q '^wait-'; do sleep 0.2; done; ${changing("notes/new.txt")}; sleep 6; rm -rf ${slots}/slot-*`], { cwd: root, stdio: "ignore" })
    try {
      const part = net()
      expect(part.text).toContain(`net: main has a new commit: the part ${isLate ? "is late, and keeps its place in the queue" : "has not begun, and ends"}\n`)
      expect(part.text).toContain(`net: ${isLate ? 1 : 0} of the 1 files compared`)
      expect(part, part.text).toMatchObject({ status: isLate ? 0 : 3 })
    } finally {
      other.kill()
    }
  })

  it("a file is held back until the one beside it has ended, and that one counts whole (T-P6-749)", () => {
    for (const file of [GIT, LEAN]) rmSync(path.join(root, file))
    installNet(2)
    const at = (name: string) => JSON.stringify(path.join(dir, name))
    // By the order in which they begin: the first goes on until the second has ended and for a while after it, the second makes the commit, the third is held.
    const body = `  const isFirst = (name: string) => { try { fs.mkdirSync(name); return true } catch { return false } }
  if (process.env.TSL_TEST_FRESH) {
    if (isFirst(${at("long")})) {
      while (!fs.existsSync(${at("short-ended")})) execFileSync("sleep", ["0.2"])
      execFileSync("sleep", ["4"])
      fs.writeFileSync(${at("long-ended")}, "")
    } else if (isFirst(${at("short")})) {
      execFileSync("sh", ["-c", ${JSON.stringify(`${changing("notes/new.txt")} && sleep 6`)}])
      fs.writeFileSync(${at("short-ended")}, "")
    } else fs.writeFileSync(${at("third")}, "")
  }`
    for (const file of [LEAF, DATA, PACKAGE]) test(file, body)
    commit("three files")
    makeRecords()
    const part = net()
    expect(part, part.text).toMatchObject({ status: 3 })
    expect(part.text).toContain("test-reuse: GAVE WAY after 2 of 3 test files: the others did not run")
    expect(part.text).toContain("net: 2 of the 3 files compared; not compared: ")
    expect(part.text).not.toMatch(/WRONG|RED/)
    expect(existsSync(path.join(dir, "long-ended"))).toBe(true)
    expect(existsSync(path.join(dir, "third")), part.text).toBe(false)
    const rest = net()
    expect(rest, rest.text).toMatchObject({ status: 0 })
    expect(rest.text).toContain("net: 1 of the 1 files compared\n")
    expect(existsSync(path.join(dir, "third"))).toBe(true)
  })

  it("a file is held back, and the process of the one beside it dies: the part ends, is red, and nothing of it counts (T-P6-749)", () => {
    for (const file of [GIT, LEAN]) rmSync(path.join(root, file))
    installNet(2)
    const at = (name: string) => JSON.stringify(path.join(dir, name))
    // The first waits until the second has ended and the third is held, and ends its own process. In the second try, alone, it does nothing.
    const body = `  const isFirst = (name: string) => { try { fs.mkdirSync(name); return true } catch { return false } }
  if (process.env.TSL_TEST_FRESH) {
    if (isFirst(${at("dies")})) {
      while (!fs.existsSync(${at("short-ended")})) execFileSync("sleep", ["0.2"])
      execFileSync("sleep", ["4"])
      process.kill(process.pid, "SIGKILL")
    } else if (isFirst(${at("short")})) {
      execFileSync("sh", ["-c", ${JSON.stringify(`${changing("notes/new.txt")} && sleep 6`)}])
      fs.writeFileSync(${at("short-ended")}, "")
    }
  }`
    for (const file of [LEAF, DATA, PACKAGE]) test(file, body)
    commit("three files")
    makeRecords()
    const part = net()
    expect(part.text).toContain("net: main has a new commit: the part ends after what runs now")
    expect(part.text).toContain("Worker exited unexpectedly")
    expect(part.text).toContain("net: 0 of the 3 files compared; not compared: ")
    expect(part, part.text).toMatchObject({ status: 1 })
  })

  it("the net in parts: a part compares the files that are due and says which shared a process; a wrong record makes it red with both values (T-P6-749)", () => {
    installNet()
    const none = net()
    expect(none, none.text).toMatchObject({ status: 5 })
    expect(none.text).toContain("net: NO RESULT: no file has a record that counts here, so there is nothing to compare")
    expect(none.text).toContain("have no record of this tree")
    makeRecords()
    const other = node(["scripts/net.mjs"], { ...shell(), TSL_MIN_FREE_GB: "1" })
    expect(other, other.text).toMatchObject({ status: 5 })
    expect(other.text).toContain("Of the first one: the environment (TSL_MIN_FREE_GB) changed")
    // A landing waits: no part, until something waits for 36 hours.
    const ticket = path.join(dir, "slots", "wait-a")
    put(path.relative(root, path.join(ticket, "owner.json")), JSON.stringify({ kind: "suite", train: true, token: "a", pid: process.pid, startedAt: Date.now() }))
    const waits = net()
    expect(waits, waits.text).toMatchObject({ status: 6 })
    expect(waits.text).toContain("net: no part: a landing or a full check runs or waits")
    rmSync(ticket, { recursive: true })
    // Main has moved on since the watcher looked.
    git("checkout", "-q", "--detach")
    put("notes/new.txt", "new\n")
    commit("newer")
    git("branch", "-f", "main", "HEAD")
    git("checkout", "-q", "HEAD~1")
    const behind = net()
    expect(behind, behind.text).toMatchObject({ status: 6 })
    expect(behind.text).toContain("net: no part: main has a newer commit")
    git("checkout", "-q", "main")
    const part = net()
    expect(part, part.text).toMatchObject({ status: 0 })
    expect(part.text).toMatch(/net: a part: 4 files, drawn with the seed \d+: /)
    expect(part.text).toContain("net: 4 of the 4 files compared\n")
    expect(part.text).toContain("net: FULL: 4 of 4 files compared within 30.0 h, 0 open; ")
    expect(readNet(store).full).toBeGreaterThan(0)
    const mix = /which files shared a process is in (\S+)/.exec(part.text)![1]!
    expect(readFileSync(mix, "utf8").trim().split("\n").map((line) => line.replace(/^\d+ /, "")).sort()).toEqual([DATA, LEAF, LEAN, PACKAGE].sort())
    expect(net().text).toContain("net: nothing is due")
    const again = net("--again", mix, LEAF)
    expect(again, again.text).toMatchObject({ status: 0 })
    // What waits too long is said before the next check of main.
    writeNet(store, (next) => (next.files[LEAF] = { at: Date.now() - 37 * 3_600_000 }))
    expect(net("--state").status).toBe(4)
    writeRecord(store, { ...readRecord(store, LEAF)!, counts: { passed: 2, failed: 0, skipped: 0 } })
    const wrong = net()
    expect(wrong, wrong.text).toMatchObject({ status: 1 })
    expect(wrong.text).toContain(`A RECORD WAS WRONG, the reuse is now OFF on this machine, tell the owner: ${LEAF}: recorded 2 passed`)
    expect(wrong.text).toContain("net: 0 of the 1 files compared; not compared: ")
    expect(net()).toMatchObject({ status: 5 })
  })

  it("a file whose record counts in one worktree and not in that of the net runs in every check, that of a gate, of main and of the queue, until a comparison of it held (T-P6-791)", () => {
    // The queue keeps no record of a suite that leaves what it does not know, as this small Lake does.
    rmSync(path.join(root, LEAN))
    installNet()
    // It stays the same in one worktree until the next `pnpm install`, and is another one in each.
    const NOTE = "node_modules/.pnpm-workspace-state-v1.json"
    test(LEAF, `  expect(fs.readFileSync(${JSON.stringify(NOTE)}, "utf8")).not.toBe("")`)
    commit("reads the note")
    const ofGate = ["scripts/test-record.mjs", "run", "packages/p/"]
    const ofMain = ["scripts/run-check.mjs", "--tests-only", LEAF, DATA]
    const ofQueue = ["scripts/heavy.mjs", "--kind", "suite", "--", "npx", "vitest", "run", "packages/p"]
    const check = (command: string[]) => {
      const { status, text } = node(command, shell())
      // A run of the tests alone ends with 3 when it is green: it is no whole check.
      expect(status, text).toBe(command === ofMain ? 3 : 0)
      return text
    }
    put(NOTE, "the worktree of the check")
    makeRecords()
    check(ofQueue)
    expect(check(ofQueue)).toContain("heavy: REUSED")
    // It was compared, and too long ago to count.
    writeNet(store, (next) => (next.files[LEAF] = { at: Date.now() - 31 * 3_600_000 }))
    put(NOTE, "the worktree of the net")
    const part = net()
    expect(part, part.text).toMatchObject({ status: 0 })
    expect(part.text).toMatch(/net: FULL: \d of \d files compared within 30\.0 h, 0 open; 1 have no record of this tree and run in every check, and 46 may; /)
    expect(part.text).toContain(`\n  no record: ${LEAF}: ${NOTE} changed\n`)
    put(NOTE, "the worktree of the check")
    for (const command of [ofGate, ofMain, ofQueue, ofGate]) {
      const text = check(command)
      expect(text, command.join(" ")).toContain("2 test files: 1 reused, 1 ran alone, 0 run in vitest")
      expect(text).toContain("no record counts for 1 files: 1 × the net had no record of it to compare")
    }
    expect(check([...ofGate.slice(0, 2), "--fresh", LEAF])).toContain("test-reuse: 1 files compared with their records")
    for (const command of [ofGate, ofMain]) expect(check(command), command.join(" ")).toContain("2 test files: 2 reused, 0 ran alone")
    expect(check(ofQueue)).toContain("heavy: REUSED")
  })

  it("--fill: the first stage takes dear files too, the shortest first, for 3 minutes at most; with records of their own their time is that of the usual ones (T-P6-893)", () => {
    install()
    const stage = (name: string) => node(["scripts/test-record.mjs", "run", "--records", path.join(root, ".tmp/other-records"), "--stage", name, "--fill", LEAF, DATA, PACKAGE], { TSL_VITEST_WORKERS: "1" })
    expect(node(["scripts/test-record.mjs", "run", LEAF, DATA, PACKAGE]).status).toBe(0)
    for (const [file, ms] of [[LEAF, 110_000], [DATA, 100_000], [PACKAGE, 1_000]] as const) {
      const record = readRecord(store, file)!
      writeRecord(store, { ...record, ms, aloneMs: ms })
    }
    const order = (text: string) => [...text.matchAll(/^ ✓ \|\w+\| (\S+) \(.*alone/gm)].map(([, file]) => file).sort()
    const first = stage("first")
    expect(first, first.text).toMatchObject({ status: 0 })
    expect(order(first.text)).toEqual([DATA, PACKAGE].sort())
    expect(first.text).toContain("1 dear test file(s) are left to the second stage")
    const second = stage("second")
    expect(second, second.text).toMatchObject({ status: 0 })
    expect(order(second.text)).toEqual([LEAF])
  })

  it("a file that was red in a long check of the last days goes into the first stage, or runs first in the second one, when an input of it changed, and no other one (T-P6-885)", () => {
    install()
    const settings = { TSL_VITEST_WORKERS: "1" }
    const stage = (name: string) => node(["scripts/test-record.mjs", "run", "--stage", name, LEAF, DATA, PACKAGE], settings)
    const history = path.join(root, ".git/tsl-red-before.jsonl")
    const note = (...files: string[]) => writeFileSync(history, files.map((file, at) => `${JSON.stringify({ file, check: "p-suite", commit: String(at), at: Date.now() })}\n`).join(""))
    const slow = (file: string, ms: number) => {
      const record = readRecord(store, file)!
      writeRecord(store, { ...record, ms, aloneMs: ms })
    }
    const change = (text: string) => {
      put(`packages/p/test/fixtures/${text}.json`, "7\n")
      put("packages/p/src/deep.ts", `export const deep = 7 // ${text}\nexport const ${text} = 1\n`)
      commit(text)
    }
    const order = (text: string) => [...text.matchAll(/^ ✓ \|\w+\| (\S+) \(.*alone/gm)].map(([, file]) => file)
    expect(stage("second").status).toBe(0)
    for (const file of [LEAF, DATA, PACKAGE]) slow(file, 100_000)
    // Nothing changed: who was red there has a record and runs nowhere.
    note(LEAF)
    const idle = stage("first")
    expect(idle, idle.text).toMatchObject({ status: 0 })
    expect(idle.text).toContain("3 reused, 0 ran alone")
    expect(idle.text).not.toContain("red for a real cause")
    // One fits: with one place the two would take 200 s.
    note(DATA, LEAF, LEAF)
    change("one")
    const first = stage("first")
    expect(first, first.text).toMatchObject({ status: 0 })
    expect(first.text).toContain(`of these the first stage takes, beside its own: ${LEAF} (2 ×)`)
    expect(first.text).toContain(`these would make it more than 180 s longer, and run first in the second stage: ${DATA} (1 ×)`)
    expect(order(first.text)).toEqual([LEAF])
    const second = stage("second")
    expect(second, second.text).toMatchObject({ status: 0 })
    expect(second.text).toContain(`${LEAF} (1 tests) reused from the first stage of this gate`)
    expect(order(second.text)).toEqual([DATA])
    // The second stage begins with it, though another one takes longer.
    slow(LEAF, 50_000)
    slow(DATA, 200_000)
    note(LEAF)
    change("two")
    expect(order(stage("second").text)).toEqual([LEAF, DATA])
    // Without a history the stages are as they were, and the log says so.
    rmSync(history)
    for (const file of [LEAF, DATA]) slow(file, 100_000)
    change("three")
    const without = stage("first")
    expect(without, without.text).toMatchObject({ status: 0 })
    expect(without.text).toContain("of the files that were red in the long checks of the last days: no gate has noted a red file yet")
    expect(order(without.text)).toEqual([])
    expect(without.text).toContain("2 dear test file(s) are left to the second stage")
  })

  it("the vitest phase for named files: only these, with the records, never as the daily run, and red for a name nobody has", () => {
    install()
    put("tests/known-failures.json", "[]\n")
    commit("known")
    const settings = { TSL_SLOT_DIR: path.join(dir, "slots"), TSL_MIN_FREE_GB: "0" }
    const check = (names: string[], extra: Record<string, string> = {}) => node(["scripts/run-check.mjs", "--tests-only", ...names], { ...settings, TSL_PARTIAL_OK: "1", ...extra })
    const first = check([LEAF])
    expect(first, first.text).toMatchObject({ status: 0 })
    expect(first.text).toContain("1 test files: 0 reused, 1 ran alone, 0 run in vitest")
    expect(first.text).not.toContain("the daily net")
    expect(node(["scripts/test-record.mjs", "run", LEAF], settings).text, "the record is that of any other check").toContain("1 reused, 0 ran alone")
    put("packages/p/test/fixtures/in.json", "8\n")
    const second = check([LEAF, "packages/p/test/d"])
    expect(second, second.text).toMatchObject({ status: 2 })
    expect(second.text).toContain("run-check: --tests-only: no test file of this profile is packages/p/test/d")
    const third = check([LEAF, DATA])
    expect(third, third.text).toMatchObject({ status: 1 })
    expect(third.text).toContain("2 test files: 1 reused, 0 ran alone, 1 run in vitest")
    put("packages/p/test/fixtures/in.json", "7\n")
    expect(check(["packages/q/"]).text).toContain("2 test files: 0 reused, 2 ran alone, 0 run in vitest")
    // Only the side of the landing: below a real one this test has it above itself too.
    put("scripts/gate.mjs", `import { spawnSync } from "node:child_process"\nprocess.exit(spawnSync(process.execPath, ["scripts/run-check.mjs", "--tests-only", ${JSON.stringify(LEAF)}], { stdio: "inherit" }).status)\n`)
    const landing = node(["scripts/gate.mjs"], { ...settings, TSL_PARTIAL_OK: "1", TSL_VITEST_WORKERS: "" })
    expect(landing, landing.text).toMatchObject({ status: 0 })
    expect(landing.text).toContain(`run-check: ${testFilesAtATime(true)} test files at a time\n`)
    const all = check([LEAF], { TSL_CHECK_FRESH: "1" })
    expect(all, all.text).toMatchObject({ status: 0 })
    expect(all.text).toMatch(/ Test Files {2}1 passed \(1\)/)
    expect(readNet(store), "main is still due").toEqual({ files: { [LEAF]: { at: expect.any(Number) } } })
  })

  it("a file that is red alone and does not run again makes each command red, with no file left for vitest", () => {
    // The load of the machine never comes in here: no guard is that high.
    install()
    const guard = path.join(root, "scripts/lib/check-slots.mjs")
    const text = readFileSync(guard, "utf8")
    expect(text).toContain("export const MAX_START_LOAD = 24\n")
    writeFileSync(guard, text.replace("export const MAX_START_LOAD = 24\n", "export const MAX_START_LOAD = 1e9\n"))
    put("tests/known-failures.json", "[]\n")
    commit("known")
    const settings = { TSL_SLOT_DIR: path.join(dir, "slots"), TSL_MIN_FREE_GB: "0", TSL_PARTIAL_OK: "1" }
    for (const command of [["scripts/test-record.mjs", "run", LEAF], ["scripts/run-check.mjs", "--tests-only", LEAF]]) {
      put("packages/p/src/deep.ts", "export const deep = 7\n")
      turnOn(store)
      expect(node(command, settings)).toMatchObject({ status: 0 })
      put("packages/p/src/deep.ts", "export const deep = 8\n")
      const red = node(command, settings)
      expect(red, red.text).toMatchObject({ status: 1 })
      expect(red.text).toContain("0 reused, 0 ran alone, 0 run in vitest, 1 RED\n")
      expect(red.text).toContain(`${LEAF} is red: it failed alone, see above`)
      expect(red.text).toContain("expected 8 to be 7")
      expect(greenCounts(red.text)).toBeNull()
    }
  })

  it("the check `script-tests` of the gate ends with 0 when its test files are green, and else with the code of the run", () => {
    install()
    put("tests/known-failures.json", "[]\n")
    commit("known")
    const settings = { TSL_SLOT_DIR: path.join(dir, "slots"), TSL_MIN_FREE_GB: "0", TSL_PARTIAL_OK: "0" }
    const check = (...names: string[]) => node(["scripts/tests-of-packages.mjs", "packages/p/src/deep.ts", "--tests-only", ...names], settings)
    const green = check(LEAF)
    expect(green, green.text).toMatchObject({ status: 0 })
    expect(green.text).toContain("1 ran alone, 0 run in vitest")
    expect(node(["scripts/run-check.mjs", "--tests-only", LEAF], settings), "a partial run by itself").toMatchObject({ status: 3 })
    put("packages/p/src/deep.ts", "export const deep = 8\n")
    const red = check(LEAF)
    expect(red, red.text).toMatchObject({ status: 1 })
    expect(red.text).toContain("expected 8 to be 7")
    expect(check("packages/p/test/none")).toMatchObject({ status: 2 })
  })

  it("the full check hands the known failures to vitest", () => {
    install()
    put("tests/known-failures.json", JSON.stringify([{ id: `${LEAF} > t`, reason: "r", owner: "o", retiredBy: "T" }]))
    put("packages/p/src/deep.ts", "export const deep = 8\n")
    git("checkout", "-q", "-b", "side")
    commit("known")
    const listed = node(["scripts/run-check.mjs", "--tests-only"], { TSL_SLOT_DIR: path.join(dir, "slots"), TSL_MIN_FREE_GB: "0", TSL_PARTIAL_OK: "1" })
    expect(listed, listed.text).toMatchObject({ status: 0 })
    expect(listed.text).toContain(`${LEAF} runs in vitest: it is in the list of known failures`)
    expect(listed.text).toContain(`KNOWN-FAILURE ${LEAF} > t`)
  })
})
