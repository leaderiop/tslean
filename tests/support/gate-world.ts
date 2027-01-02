/** The world of the tests of the gate: repositories of their own, with a table of fake checks (T-P6-385, T-P6-443). */
import { type ChildProcess, spawn } from "node:child_process"
import { chmodSync, closeSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach } from "vitest"
import { outputOf, runCommand } from "./run-command.mjs"

const ROOT = path.resolve(import.meta.dirname, "../..")

const dirs: string[] = []
export const children: ChildProcess[] = []
afterEach(() => {
  for (const child of children.splice(0)) child.kill("SIGKILL")
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

export const git = (cwd: string, ...args: string[]): string => outputOf("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args], { cwd }).trim()
export const put = (dir: string, file: string, text: string): void => {
  mkdirSync(path.dirname(path.join(dir, file)), { recursive: true })
  writeFileSync(path.join(dir, file), text)
}

/**
 * Each fake check notes its name in `ran.txt` beside the repositories, is red while the file `red-<name>` is there (with the exit code in it, else 1), and has no room for temporary files with `no-room-<name>`.
 * `fills-<name>` holds an exit code: the check fills the folder (the file `full`) and ends with it. `edits-<name>` names a file of the worktree that it changes. `quick-<name>` lets it end at once. Only the rows that
 * look at the time put the file `slow` there, and `hold-<name>` keeps a check running: then `a` and `b` last, `a` leaves a child, and the build uses a second of the processor.
 * `after-<name>` keeps it until each file named there has its text (`after`): checks that have to overlap wait for each other, and never for a time. For the
 * shared gate (T-P6-443) the content decides: a check is red where the file `<name>/bad` is, or `<name>/half` beside `shared/half`. In a tree with a lock file
 * it is red with the packages of another tree, and notes that (T-P6-738).
 */
const PACKAGES = `
const lockOf = (file) => (existsSync(file) ? readFileSync(file, "utf8") : "none")
const wrongPackages = lockOf("pnpm-lock.yaml") !== lockOf("node_modules/.pnpm/lock.yaml")
`
const FAKE = `
import { spawn } from "node:child_process"
import { appendFileSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs"
${PACKAGES}
const [name, ms] = process.argv.slice(2)
if (wrongPackages) {
  appendFileSync(process.env.GATE_NOTES + "/ran.txt", "WRONG PACKAGES " + name + "\\n")
  process.exit(1)
}
const slow = existsSync(process.env.GATE_NOTES + "/slow")
if (slow && name === "a") spawn(process.execPath, ["-e", "const wait = () => setTimeout(() => (fs.existsSync(process.env.GATE_NOTES + '/hold-a') ? wait() : fs.appendFileSync(process.env.GATE_NOTES + '/ran.txt', 'child of a\\\\n')), 500); wait()"], { stdio: "ignore" })
appendFileSync(process.env.GATE_NOTES + "/ran.txt", "start " + name + "\\n")
console.log("output of " + name)
if (existsSync(process.env.GATE_NOTES + "/no-reuse-" + name)) console.log("test-reuse: every test file runs in vitest: no key can be made: why")
const uses = process.env.GATE_NOTES + "/uses-" + name
if (existsSync(uses)) console.log(readFileSync(uses, "utf8"))
if (name === "a") console.log("LEFT TO THE CHECK OF MAIN, a.test.ts")
if (slow && name === "lean-build") while (process.cpuUsage().user < 1_000_000) for (let i = 0; i < 1e6; i++);
process.on("SIGTERM", () => {
  if (!existsSync(process.env.GATE_NOTES + "/lingers-" + name)) process.exit(143)
  setTimeout(() => (appendFileSync(process.env.GATE_NOTES + "/ran.txt", "ended " + name + "\\n"), process.exit(143)), 1500)
})
while (existsSync(process.env.GATE_NOTES + "/hold-" + name)) await new Promise((done) => setTimeout(done, 50))
const waits = process.env.GATE_NOTES + "/after-" + name
const met = ([file, text]) => existsSync(file) && readFileSync(file, "utf8").includes(text)
for (const end = Date.now() + 90_000; existsSync(waits) && !JSON.parse(readFileSync(waits, "utf8")).every(met) && Date.now() < end; ) await new Promise((done) => setTimeout(done, 50))
if (!existsSync(process.env.GATE_NOTES + "/quick-" + name) && (slow || !["a", "b", "lean-build"].includes(name))) await new Promise((done) => setTimeout(done, Number(ms)))
appendFileSync(process.env.GATE_NOTES + "/ran.txt", "end " + name + "\\n")
const together = existsSync(name + "/half") && existsSync("shared/half") // two changes, each of them right alone
const once = process.env.GATE_NOTES + "/red-once-" + name
const nth = process.env.GATE_NOTES + "/red-at-" + name // its run of this number is red
const runs = readFileSync(process.env.GATE_NOTES + "/ran.txt", "utf8").split("\\n").filter((line) => line === "start " + name).length
if (existsSync(once) || (existsSync(nth) && Number(readFileSync(nth, "utf8")) === runs)) {
  rmSync(once, { force: true })
  process.exit(1)
}
if (existsSync(process.env.GATE_NOTES + "/no-room-" + name)) process.exit(5)
const edits = process.env.GATE_NOTES + "/edits-" + name
if (existsSync(edits)) writeFileSync(readFileSync(edits, "utf8"), "edited")
const fills = process.env.GATE_NOTES + "/fills-" + name
if (existsSync(fills)) {
  writeFileSync(process.env.GATE_NOTES + "/full", "")
  process.exit(Number(readFileSync(fills, "utf8")))
}
const red = process.env.GATE_NOTES + "/red-" + name
if (existsSync(red)) process.exit(Number(readFileSync(red, "utf8")) || 1)
process.exit(existsSync(name + "/bad") || together ? 1 : 0)
`
/** The disk of this machine, but full while the file `full` is there, and soon full with `soon`. The gate loads this first, so `stress-never-begins` holds its stress part here. */
const ROOM = `
import { existsSync } from "node:fs"
import * as real from ${JSON.stringify(path.join(ROOT, "scripts/lib/temporary-room.mjs"))}
export const { NO_ROOM } = real
export const noRoom = (asked) => (existsSync(process.env.GATE_NOTES + "/full") ? "no room for temporary files, nothing was started: the file full" : real.noRoom(asked))
export const littleRoom = () => (existsSync(process.env.GATE_NOTES + "/soon") ? "/t fills up: the file soon" : null)
if (process.argv.includes("--stress") && existsSync(process.env.GATE_NOTES + "/stress-never-begins")) await new Promise((done) => setTimeout(done, 90_000))
`
const RULES = `
import { existsSync } from "node:fs"
import * as real from ${JSON.stringify(path.join(ROOT, "scripts/lib/gate-words.mjs"))}
export const { ALWAYS, CODE, CONFIG_ROWS, givesOneResult, insideSlot, isPlan, leftToTheSentinel, matchesAny, notASuite, SUITES, withoutResult } = real
const fake = (name, ms = 0) => ["node", "fake.mjs", name, String(ms)]
export const FRONT_SUITE = { whole: [fake("whole")], first: [fake("first")], stress: [fake("stress", 1500)], cheap: { whole: [fake("cheap-whole")], first: [fake("cheap-first")] } }
/** The processor has room for the second stage while \`ahead\` is there when the gate begins. */
export const AHEAD = { ms: 200, idle: existsSync(process.env.GATE_NOTES + "/ahead") ? 0 : 2 }
export const CHECKS = [
  { name: "slow-quick", first: true, seconds: 9, when: ALWAYS, reads: CODE, run: [fake("slow-quick")], why: "w" },
  { name: "plan", first: true, planOnly: true, seconds: 1, when: ALWAYS, run: ({ tasks, above }) => [["node", "fake.mjs", "plan", "0", ...tasks, ...(above === undefined ? [] : ["--above", above])]], why: "w" },
  ...[2, 3, 4].map((seconds) => ({ name: "quick-of-" + seconds, first: true, seconds, when: ["quick/"], run: [fake("quick-of-" + seconds)], why: "w" })),
  { name: "lean-build", seconds: 5, when: ["lean/"], run: [fake("lean-build", 200)], why: "w" },
  { name: "a", seconds: 30, builds: true, when: ["a/"], reads: ["shared/"], run: () => (existsSync("fake.mjs") ? [fake("a", 700)] : []), why: "the reason of a" },
  { name: "brought", seconds: 20, when: ["brought/"], reads: ["shared/"], run: () => (existsSync("brought/test") ? [fake("brought")] : []), why: "w" },
  { name: "b", seconds: 20, when: ["b/"], reads: ["shared/"], run: [fake("b", 700)], why: "w" },
  { name: "shared", seconds: 20, when: ["shared/"], run: ({ everything }) => [fake(everything ? "all-shared" : "shared")], why: "w" },
  ...[1, 2, 3, 4].map((n) => ({ name: "queued-" + n, seconds: n, when: ["q/"], run: [[...fake("queued-" + n, 1000), "scripts/heavy.mjs"]], why: "w" })),
  ...[1, 2, 3].map((n) => ({ name: "compiles-" + n, seconds: n, compiles: true, when: ["lean/Tests/"], run: [fake("compiles-" + n, 300)], why: "w" })),
  { name: "asks-lean", seconds: 1, when: ["lean/Tests/"], run: [fake("asks-lean")], why: "w" },
  { name: "variables", seconds: 1, when: ["variables/"], run: [["node", "-e", "require('fs').writeFileSync(process.env.GATE_NOTES + '/variables', JSON.stringify(process.env))"]], why: "w" },
  { name: "partial", seconds: 1, when: ["variables/"], run: [["node", "scripts/run-check.mjs"]], why: "w" },
  { name: "judges", last: true, seconds: 0, when: ["last/"], early: (since) => [...fake(since === 0 ? "early" : "early-later"), "--since", String(since)], run: [fake("judges")], why: "w" },
  // Two that want one test file, only in a world with the folder \`twice/\` (T-P6-885): what the fake suite says of its files stands in \`uses-drt-suite\`.
  ...(existsSync("twice") ? [
    { name: "script-tests", seconds: 9, when: ["twice/", "tests/known-failures.json"], reads: CODE, run: [[...fake("script-tests"), "twice/x", "--tests-only", "packages/drt/test/a.test.ts", "packages/drt/test/b.test.ts", "tests/c.test.ts"]], why: "w" },
    { name: "drt-suite", seconds: 120, when: ["twice/", "tests/known-failures.json"], reads: CODE, run: [[...fake("drt-suite"), "vitest", "run", "packages/drt"]], why: "w" },
  ] : []),
  { name: "free", seconds: 50, when: ["q/"], run: [fake("free")], why: "w" },
  { name: "made", seconds: 1, when: ["in/", "made/"], run: [["node", "make.mjs", "--check"]], why: "w" },
  { name: "late", stage: 1, seconds: 100, when: ["slow/", "late/"], run: [["node", "late.mjs", "--kept"]], why: "w" },
  { name: "leads", seconds: 40, leads: true, builds: true, when: ["leads/"], reads: CODE, trial: { tests: [], reads: ["shared/"] }, run: [fake("leads")], why: "w" },
  { name: "long", seconds: 120, when: ["leads/"], run: [fake("long")], why: "w" },
  ...[130, 60].map((seconds) => ({ name: "compiles-for-" + seconds, seconds, compiles: true, when: ["leads/compiles/"], run: [fake("compiles-for-" + seconds)], why: "w" })),
  ...[130, 60].map((seconds) => ({ name: "makes-for-" + seconds, seconds, when: ["leads/makes/"], run: [[...fake("makes-for-" + seconds), "--kept"]], why: "w" })),
  { name: "front-suite", stage: 2, seconds: 60, when: ["front/"], run: FRONT_SUITE.whole, why: "w" },
  { name: "front-first", stage: 1, seconds: 30, when: ["front/stages/"], run: FRONT_SUITE.cheap.whole, why: "w" },
  { name: "cli-suite", seconds: 60, when: ["cli/"], reads: CODE, run: [fake("cli-suite")], why: "w" },
]
export const runOnce = (jobs) => real.runOnce(jobs, CHECKS)
const enough = [".plan/", ".tasks/", "spec/", "ran", "cli-suite/", CONFIG_ROWS] // cli-suite/bad turns that suite red and asks for nothing
export const unknownPaths = (paths) => real.unknownPaths(paths, CHECKS, enough)
export const pick = (paths, _checks, _enough, suites) => real.pick(paths, CHECKS, enough, suites)
export const affecting = (check, paths) => real.affecting(check, paths, CHECKS, enough)
export const MAKERS = [{ check: "made", reads: ["in/"], run: ["node", "make.mjs"], writes: [["made/", /^sum /]] }, { check: "late", step: "late", run: ["node", "late.mjs"], writes: [["late/", null]] }]
export const asksFor = (maker, paths) => real.asksFor(maker, paths, CHECKS, enough)
export const GENERATED = [["made/", "made"], ["late/", "late"]]
const generated = [["a/made-by-a", "a"], ["a/made-by-b", "b"], ["a/made-by-none", null]]
export const unjudged = (paths, names) => real.unjudged(paths, names, generated, CHECKS)
`
/** `touches: [a/, b/]` in a task file on main names the only folders that a branch of it may change; a file without the line allows all. */
const CHECK_PLAN = `
import { appendFileSync, existsSync, readdirSync, writeFileSync } from "node:fs"
export function touchesDiff(ids, { git }) {
  const folder = ".plan/phases/P0/tasks/"
  const own = ids.map((id) => /^touches: \\[(.*)\\]$/m.exec(git(["show", "main:" + folder + readdirSync(folder).find((file) => file.startsWith(id + "-"))]))?.[1].split(", "))
  const changed = git(["diff", "--name-only", "--no-renames", "main...HEAD"]).split("\\n")
  const outside = own.includes(undefined) ? [] : changed.filter((file) => !file.startsWith(".plan/") && !own.flat().some((folder) => file.startsWith(folder)))
  return { code: outside.length > 0 ? 1 : 0, outside, message: ids.join(", ") + ": " + outside.length + " path(s) outside its touches on main" }
}
const called = process.argv[1].endsWith("check-plan.mjs")
if (called) appendFileSync(process.env.GATE_NOTES + "/ran.txt", process.argv[2] + (existsSync(".git/tsl-main.lock/owner") ? " locked" : " NOT LOCKED") + "\\n")
if (called && process.argv[2] === "--write") for (const dir of [".plan", ".tasks"]) writeFileSync(dir + "/TRACKER.md", "made again\\n")
`
/** What a command writes: a line for each file of `in/` but `quiet`, and one that every change moves, as the digest of a report has. */
const MAKE = `
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
${PACKAGES}
if (wrongPackages) throw new Error("WRONG PACKAGES")
const names = existsSync("in") ? readdirSync("in").sort() : []
const once = process.env.GATE_NOTES + "/make-fails-once"
if (existsSync(once)) {
  rmSync(once)
  throw new Error("this time only")
}
if (names.includes("breaks")) throw new Error("the generator fails")
const text = names.filter((name) => name !== "quiet").map((name) => name + " " + readFileSync("in/" + name, "utf8") + "\\n").join("") + "sum " + names.length + "\\n"
if (process.argv.includes("--check")) process.exit(readFileSync("made/list", "utf8") === text ? 0 : 1)
mkdirSync("made", { recursive: true })
writeFileSync("made/list", text)
`
/** `pnpm install`: it notes the lock file and whether anything was there before. With the file `no-store` it fails. */
const PNPM = `#!/usr/bin/env node
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs"
const old = ["node_modules", "packages/p/node_modules"].some((folder) => existsSync(folder))
appendFileSync(process.env.GATE_NOTES + "/ran.txt", "install " + (existsSync("pnpm-lock.yaml") ? readFileSync("pnpm-lock.yaml", "utf8").trim() : "none") + (old ? " OVER AN OLD ONE" : "") + " " + process.argv.slice(3).join(" ") + "\\n")
if (existsSync(process.env.GATE_NOTES + "/no-store")) process.exit(1)
for (const folder of ["node_modules/.pnpm", "packages/p/node_modules"]) mkdirSync(folder, { recursive: true })
if (existsSync("pnpm-lock.yaml")) copyFileSync("pnpm-lock.yaml", "node_modules/.pnpm/lock.yaml")
`
/** The answer of scripts/same-installation.mjs, which has a test of its own: the file `others-packages` says that something else was installed. */
const SAME = `
import { existsSync } from "node:fs"
process.exit(process.argv[2] === "--just-installed" && existsSync(process.env.GATE_NOTES + "/others-packages") ? 3 : 0)
`
/** A check that makes its files itself (T-P6-684): a line for each file of `slow/` but those that begin with `quiet`. When the list is old it leaves the new one, and is red. Only the gate gives `--kept`: a run before it is noted as such. */
const LATE = `
import { appendFileSync, existsSync, readdirSync, readFileSync } from "node:fs"
import { clearLeft, leave } from "./scripts/lib/left-files.mjs"
appendFileSync(process.env.GATE_NOTES + "/ran.txt", "start late" + (process.argv.includes("--kept") ? "" : " NOT BY THE GATE") + "\\n")
const names = existsSync("slow") ? readdirSync("slow").sort() : []
const text = names.filter((name) => !name.startsWith("quiet")).map((name) => name + "\\n").join("")
clearLeft(process.cwd(), "late")
if (names.includes("breaks")) process.exit(1)
if (readFileSync("late/list", "utf8") === text) process.exit(0)
leave(process.cwd(), "late", "late/list", text)
process.exit(1)
`
/** Takes the files, as the real script does; its names are those of check-steps only. */
const TAKE = `
import { copyFileSync } from "node:fs"
import path from "node:path"
import { leftFiles, leftFolder } from "./lib/left-files.mjs"
for (const file of leftFiles(process.cwd(), process.argv[2])) copyFileSync(path.join(leftFolder(process.cwd(), process.argv[2]), file), file)
`
/**
 * The preparation of a round: `--long` runs `late.mjs`, takes what it leaves and keeps that the tree is right. With the file `asks-preparation`, `--known` is red while nothing is kept for the tree; without it
 * every tree has been prepared. Both read the folders of `late` alone, as the record of a check-step has its inputs.
 */
const PREPARES = `
import { spawnSync } from "node:child_process"
import { appendFileSync, existsSync, readdirSync, readFileSync } from "node:fs"
const kept = process.env.GATE_NOTES + "/prepared-late"
const tree = () => JSON.stringify([existsSync("slow") ? readdirSync("slow").sort() : [], readFileSync("late/list", "utf8")])
const run = (...args) => spawnSync(process.execPath, args, { stdio: "inherit" }).status
if (process.argv.includes("--known")) {
  const asked = spawnSync("git", ["diff", "--name-only", "main...HEAD", "--", "slow", "late"], { encoding: "utf8" }).stdout !== ""
  const isKnown = !asked || !existsSync(process.env.GATE_NOTES + "/asks-preparation") || (existsSync(kept) && readFileSync(kept, "utf8").split("\\n").includes(tree()))
  if (!isKnown) console.log("no result for this tree of late")
  process.exit(isKnown ? 0 : 1)
}
if (run("late.mjs") !== 0 && (run("scripts/take-made.mjs", "late") || run("late.mjs")) !== 0) process.exit(1)
appendFileSync(kept, tree() + "\\n")
`
const HEAVY = `
import { existsSync } from "node:fs"
process.exit(existsSync(process.env.GATE_NOTES + "/first-is-enough") ? 0 : 3)
`
export const TASK_FILE = ".plan/phases/P0/tasks/T-P0-01-x.md"

export interface World {
  readonly dir: string
  readonly primary: string
  readonly work: string
  readonly gate: (...args: string[]) => { status: number | null; out: string }
  readonly start: (...args: string[]) => ChildProcess
  /** Resolves when a gate of `start` has said `text`. */
  readonly said: (text: string) => Promise<void>
  /** `name` does not end before each of these files has its text; without a file it is the list of what ran. */
  readonly after: (name: string, ...wanted: readonly (string | readonly [file: string, text: string])[]) => void
  /** For `after`: the gate has kept the green result of this check. A check writes its line `end <name>` before that, while its process still runs. */
  readonly kept: (name: string) => readonly [file: string, text: string]
  /** What ran since the last call. */
  readonly ran: () => string[]
  /** The lines so far, and none is taken away: `ran` reads and then removes the file, so a line that a check writes in between is lost. For whoever asks while checks run. */
  readonly soFar: () => string[]
  readonly commit: (cwd: string, files: Record<string, string>) => string
}

export function world(files: Record<string, string> = { "a/x": "1" }): World {
  const dir = mkdtempSync(path.join(os.tmpdir(), "gate-"))
  dirs.push(dir)
  const primary = path.join(dir, "main")
  const work = path.join(dir, "work")
  mkdirSync(primary)
  git(primary, "init", "-q", "-b", "main")
  git(primary, "config", "user.name", "t")
  git(primary, "config", "user.email", "t@example.invalid")
  put(primary, "fake.mjs", FAKE)
  for (const file of ["scripts/gate.mjs", "scripts/gate-together.mjs", "scripts/lib/check-slots.mjs", "scripts/lib/file-time.mjs", "scripts/lib/gate-paths.mjs", "scripts/lib/gate-places.mjs", "scripts/lib/red-before.mjs", "scripts/lib/no-key.mjs", "scripts/lib/gate-rebase.mjs", "scripts/lib/left-files.mjs", "scripts/lib/package-store.mjs", "scripts/lib/main-lock.mjs", "scripts/lib/required-tools.mjs", "scripts/lib/stress-lane.mjs", "scripts/spec-changes.mjs", "scripts/lib/spec-changes.mjs"]) {
    put(primary, file, "")
    copyFileSync(path.join(ROOT, file), path.join(primary, file))
  }
  put(primary, "scripts/lib/gate-rules.mjs", RULES)
  put(primary, "scripts/lib/gate-words.mjs", `export * from ${JSON.stringify(path.join(ROOT, "scripts/lib/gate-words.mjs"))}\n`)
  put(primary, "scripts/lib/temporary-room.mjs", ROOM)
  // No answer of a generator is kept: these tests run under the tracer themselves. tests/made-record.test.ts puts the real ones here.
  put(primary, "scripts/lib/made-record.mjs", "export const madeAnswers = () => () => undefined\nexport const recorded = (maker) => maker.run\n")
  put(primary, "scripts/check-plan.mjs", CHECK_PLAN)
  put(primary, "scripts/same-installation.mjs", SAME)
  put(dir, "bin/package.json", '{"type":"module"}')
  put(dir, "bin/pnpm", PNPM)
  chmodSync(path.join(dir, "bin/pnpm"), 0o755)
  put(primary, "packages/p/x", "")
  put(primary, "make.mjs", MAKE)
  put(primary, "made/list", "sum 0\n")
  put(primary, "late.mjs", LATE)
  put(primary, "scripts/take-made.mjs", TAKE)
  put(primary, "late/list", "")
  put(primary, "scripts/heavy.mjs", HEAVY)
  put(primary, "scripts/run-generators.mjs", PREPARES)
  put(primary, "scripts/run-check.mjs", `import "./lib/whole-build.mjs"\nprocess.exit(process.env.TSL_PARTIAL_OK === '1' ? 0 : 3)\n`)
  // The build of Lean in this worktree: `old-build` names what is not made from its source, and `red-whole-build` has Lake fail (T-P6-885).
  put(primary, "scripts/lib/old-compiled.mjs", `import { appendFileSync, existsSync, readFileSync } from "node:fs"\nconst old = process.env.GATE_NOTES + "/old-build"\nappendFileSync(process.env.GATE_NOTES + "/asked-lean", "x")\nif (existsSync(old)) console.log(readFileSync(old, "utf8"))\nprocess.exit(existsSync(old) ? 3 : 0)\n`)
  put(primary, "scripts/lib/whole-build.mjs", `import { existsSync, rmSync } from "node:fs"\nif (process.argv.includes("80-old-compiled-files")) {\n  if (existsSync(process.env.GATE_NOTES + "/red-whole-build")) {\n    console.log("error: lean/A/Base.lean:1:5: Type mismatch")\n    process.exit(1)\n  }\n  rmSync(process.env.GATE_NOTES + "/old-build")\n}\n`)
  put(primary, ".gitignore", ".tmp/\nnode_modules/\n")
  put(primary, "vitest.config.ts", "export const SPAWNING_TESTS = [\n]\nexport default {}\n")
  put(primary, TASK_FILE, "---\nid: T-P0-01\nstatus: review\n---\n")
  put(primary, ".plan/TRACKER.md", "old\n")
  put(primary, ".tasks/TRACKER.md", "old\n")
  const commit = (cwd: string, contents: Record<string, string>): string => {
    for (const [file, text] of Object.entries(contents)) put(cwd, file, text)
    git(cwd, "add", "-A")
    git(cwd, "commit", "-q", "--allow-empty", "-m", "c\n\nCo-Authored-By: A <a@example.invalid>")
    return git(cwd, "rev-parse", "HEAD")
  }
  commit(primary, { "a/x": "0", "b/x": "0", "shared/x": "0", "front/x": "0" })
  git(primary, "worktree", "add", "-q", "-b", "tsl/T-P0-01-x", work)
  commit(work, files)
  const env = { ...process.env, GATE_NOTES: dir, TSL_SLOT_DIR: path.join(dir, "slots") }
  return {
    dir,
    primary,
    work,
    gate: (...args) => {
      const { code, stdout, stderr } = runCommand("node", ["scripts/gate.mjs", ...args], { cwd: work, env })
      return { status: code, out: stdout + stderr }
    },
    start: (...args) => {
      const file = openSync(path.join(dir, "said.txt"), "a")
      const child = spawn("node", ["scripts/gate.mjs", ...args], { cwd: work, stdio: ["ignore", file, file], env })
      closeSync(file)
      children.push(child)
      return child
    },
    said: (text) => until(() => existsSync(path.join(dir, "said.txt")) && readFileSync(path.join(dir, "said.txt"), "utf8").includes(text)),
    after: (name, ...wanted) => writeFileSync(path.join(dir, `after-${name}`), JSON.stringify(wanted.map((each) => (typeof each === "string" ? [path.join(dir, "ran.txt"), `${each}\n`] : each)))),
    kept: (name) => [path.join(git(work, "rev-parse", "--absolute-git-dir"), `tsl-gate/${name}.json`), '"ok":true'],
    soFar: () => (existsSync(path.join(dir, "ran.txt")) ? readFileSync(path.join(dir, "ran.txt"), "utf8").trim().split("\n") : []),
    ran: () => {
      const notes = path.join(dir, "ran.txt")
      if (!existsSync(notes)) return []
      const lines = readFileSync(notes, "utf8").trim().split("\n")
      rmSync(notes)
      return lines
    },
    commit,
  }
}
export const started = (lines: string[]): string[] => lines.filter((line) => line.startsWith("start ")).map((line) => line.slice(6))
export const DONE = { [TASK_FILE]: "---\nid: T-P0-01\nstatus: done\n---\n" }
export const until = async (ready: () => boolean): Promise<void> => {
  const end = Date.now() + 60_000
  while (!ready()) {
    if (Date.now() > end) throw new Error("waited for a minute")
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
}

/** A branch of the shared gate: its task, what its commits hold, and the front matter that is not usual. */
export interface Branch {
  readonly task: string
  readonly commits: readonly Record<string, string>[]
  readonly status?: string
  readonly priority?: string
  readonly depends?: string
  readonly touches?: string
  /** The branch it starts from; `main` when there is none. */
  readonly on?: string
}
export interface Joint extends World {
  /** `scripts/gate-together.mjs` in the worktree of its own. */
  readonly together: (...args: string[]) => { status: number | null; out: string }
  readonly startTogether: (...args: string[]) => ChildProcess
  readonly joint: string
  /** Of main, the oldest first, without the first commits: what each commit says. */
  readonly landed: () => string[]
}
const fileOf = (task: string): string => `.plan/phases/P0/tasks/${task}-x.md`
const frontMatter = ({ task, status = "done", priority = "normal", depends = "", touches }: Branch): string => `---\nid: ${task}\nstatus: ${status}\npriority: ${priority}\ndepends_on: [${depends}]\n${touches === undefined ? "" : `touches: [${touches}]\n`}---\n`
export const branchOf = (task: string): string => `tsl/${task}-x`

/** A world with these branches beside each other, each finished, and a worktree of its own for them together. */
/** `before` changes the repository before the branches are made. */
export function joint(branches: readonly Branch[], before: (made: World) => void = () => undefined): Joint {
  const made = world()
  before(made)
  const { dir, primary, commit } = made
  commit(primary, Object.fromEntries(branches.map((branch) => [fileOf(branch.task), frontMatter({ ...branch, status: "review" })])))
  const start = git(primary, "rev-parse", "main")
  const build = path.join(dir, "build")
  git(primary, "worktree", "add", "-q", "--detach", build)
  const says = (subject: string): string => git(build, "commit", "-q", "--amend", "--allow-empty", "-m", subject, "-m", "Co-Authored-By: A <a@example.invalid>")
  for (const branch of branches) {
    git(build, "switch", "-q", "-c", branchOf(branch.task), branch.on === undefined ? start : branchOf(branch.on))
    branch.commits.forEach((files, at) => {
      commit(build, files)
      says(`${branch.task}: ${at + 1}`)
    })
    commit(build, { [fileOf(branch.task)]: frontMatter(branch) })
    says(`${branch.task}: done`)
  }
  git(primary, "worktree", "remove", "--force", build)
  const own = path.join(dir, "joint")
  git(primary, "worktree", "add", "-q", "-b", "tsl/together", own)
  const env = { ...process.env, GATE_NOTES: dir, TSL_SLOT_DIR: path.join(dir, "slots"), PATH: `${path.join(dir, "bin")}:${process.env.PATH}` }
  const command = (args: string[]): string[] => ["scripts/gate-together.mjs", ...args]
  return {
    ...made,
    joint: own,
    together: (...args) => {
      const { code, stdout, stderr } = runCommand("node", command(args), { cwd: own, env, limitMs: 170_000 })
      return { status: code, out: stdout + stderr }
    },
    startTogether: (...args) => {
      const child = spawn("node", command(args), { cwd: own, stdio: ["ignore", "pipe", "ignore"], env })
      child.stdout.resume() // nobody has to read it
      children.push(child)
      return child
    },
    landed: () => git(primary, "log", "--reverse", "--format=%s", `${start}..main`).split("\n"),
  }
}
