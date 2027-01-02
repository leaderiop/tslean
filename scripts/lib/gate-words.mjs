/**
 * The words and the functions of the gate that need none of its lists (T-P6-815). ./gate-rules.mjs holds the lists and exports all this with them, so who asks about the real
 * gate imports that one. What works on a table gets it as an argument here.
 *
 * IN A FILE OF ITS OWN, because a list gets a new name many times a day and this hardly changes: the tests that run a gate in a small repository bring a table of their own
 * (tests/support/gate-world.ts) and take minutes. They load this file and not the lists, so their results outlive a new name in one. Nothing here may import the lists.
 */
import { readFileSync } from "node:fs"
import { stripVTControlCharacters } from "node:util"
import { FIGURE_DOCUMENTS } from "./qadi-figure.mjs"
import { STRESS_TESTS } from "./stress-lane.mjs"

export const ALWAYS = Symbol("every change")
/** Everything but the documents of the plan. */
export const CODE = Symbol("everything outside the plan")
/** The plan, and the table of the changes, which each landing writes with the trackers (T-P6-453): neither is code that main gained. */
export const isPlan = (file) => /^\.(?:plan|tasks)\//.test(file) || file === "spec/CHANGES.md"

/** `vitest.config.ts` when only rows of its list of test files changed (`waitsForStress` in scripts/lib/stress-lane.mjs): 121 of 184 merges. */
export const CONFIG_ROWS = "vitest.config.ts, rows only"

/**
 * A row of the table: its fields stand at the head of this file.
 * @typedef {{ paths: readonly string[], tasks: readonly string[], everything?: boolean, above?: string }} Asked
 * @typedef {readonly string[]} Command
 * @typedef {{ name: string, seconds: number, why: string, when: typeof ALWAYS | readonly string[], run: readonly Command[] | ((asked: Asked) => readonly Command[]),
 *   first?: boolean, planOnly?: boolean, last?: boolean, stage?: 1 | 2, within?: string, builds?: boolean, compiles?: boolean, leads?: boolean, reads?: typeof CODE | readonly string[],
 *   trial?: { tests: readonly string[], reads: readonly string[] }, early?: (since: number) => Command }} Check
 */

/** A long check of the first stage whose result is one for the whole. The `-first` part of a suite keeps one for each test file, so the next head runs only what its change can affect (T-P6-856).
 * @param {Pick<Check, "name" | "stage" | "leads">} check */
export const givesOneResult = ({ name, stage, leads = false }) => leads || (stage === 1 && !name.endsWith("-first"))

/** The command of `run` without its place in the queue, for a process that holds one. */
export const insideSlot = (run) => (run[1] === "scripts/heavy.mjs" ? run.slice(run.indexOf("--") + 1) : run)

/** `--tests-only` holds the run against the whole list of known failures: without their test files it is never green. */
export const withKnownFailures = (files) => [...new Set([...files, ...knownFailures()])]
const knownFailures = () => JSON.parse(readFileSync("tests/known-failures.json", "utf8")).map(({ id }) => id.split(" > ")[0])

/** Each package by name: a new one has no suite in this table yet, so it asks for everything. */
export const PACKAGES = ["cli", "drt", "front", "smt", "translate", "tsir"]
/**
 * Whose tests use the source of a package, beside its own: from the records of what each test file reads (T-P6-375).
 *
 * THE RULE (the coordinator, 2026-12-31, T-P6-765): a suite of about a minute or less runs in the gate for each package that its own is built on, by its `when`. The suites of
 * drt and cli are left to the sentinel and named here: a change of tsir makes all of drt run again, 1,245 s of test time, and most changes of another package thousands of seconds of
 * cli, since the records reuse little of either. The sentinel runs these files soon after the landing and never pushes a red main; a task that is wide by its nature runs them before it lands.
 * What would change this: one red drt or cli on main that such a change caused. The history of the sentinel shows it.
 * `tests/gate-table.test.ts` is red for a package.json that names a package which neither a `when` nor this list knows. That tests of front load the translator is in no package.json.
 */
const USED_BY = { cli: [], drt: ["cli"], front: ["cli"], smt: ["cli"], translate: ["cli", "drt", "front"], tsir: ["cli", "drt"] }

/**
 * THE KNOWN GAP, for whoever uses the command: `[]`, or one sentence that names the tests that use what the change edits and that the
 * gate leaves to the sentinel. To run them all costs up to 77 minutes of test time a merge.
 */
export function leftToTheSentinel(paths, jobs) {
  const picked = new Set(jobs.map(({ name }) => name))
  const changed = PACKAGES.filter((name) => paths.some((file) => file.startsWith(`packages/${name}/src/`)))
  const folders = [...new Set(changed.flatMap((name) => USED_BY[name]))].filter((name) => !picked.has(`${name}-suite`))
  if (folders.length === 0) return []
  const tests = folders.sort().map((name) => `packages/${name}`).join(", ")
  return [`NOT RUN HERE: the tests of ${tests} that use ${changed.map((name) => `packages/${name}/src`).join(", ")}, but for those a check above names. The sentinel runs every test after the merge; what turns red there is a red main (PROTOCOL §9.2 rule 5). When you expect the change to reach them, name their suites with --suite.`]
}

/** Files with one generated sentence between marks: the rest is written by people, and a guard of every gate holds the sentence against its file. */
export const SHARED = new Set(FIGURE_DOCUMENTS)

/**
 * Do these changed paths ask for `maker`?
 * @param {{ check: string, reads?: readonly string[], writes: readonly (readonly unknown[])[] }} maker
 * @param {readonly string[]} paths
 */
export function asksFor({ check, reads, writes }, paths, checks, enough) {
  const own = writes.map(([pattern]) => pattern).filter((pattern) => !SHARED.has(pattern))
  if (reads !== undefined) return paths.some((file) => matchesAny([...reads, ...own], file))
  const { when } = checks.find(({ name }) => name === check)
  return unknownPaths(paths, checks, enough).length > 0 || paths.some((file) => matchesAny([...when, ...own], file))
}

/** Of the paths that both sides changed, the generated ones that none of the checks `names` makes again. */
export function unjudged(paths, names, generated, checks) {
  const runs = (name) => names.includes(name) || names.includes(checks.find((check) => check.name === name)?.within)
  return paths.filter((file) => {
    const row = generated.find(([pattern]) => matches(pattern, file))
    return row !== undefined && !(row[1] !== null && runs(row[1]))
  })
}

const compiled = new Map()
function matches(pattern, file) {
  if (!compiled.has(pattern)) {
    const body = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replaceAll("*", "[^/]*")
    compiled.set(pattern, new RegExp(`^${body}${pattern.endsWith("/") ? "" : "$"}`))
  }
  return compiled.get(pattern).test(file)
}
export const matchesAny = (patterns, file) => patterns.some((pattern) => matches(pattern, file))

/**
 * The changed paths no row knows. One of them asks for every check.
 * @param {readonly string[]} paths
 * @returns {string[]}
 */
export const unknownPaths = (paths, checks, enough) =>
  paths.filter((file) => !matchesAny(enough, file) && !checks.some(({ when }) => when !== ALWAYS && matchesAny(when, file)))

/** The suites that a person can ask for by name, beside what the paths ask for (`--suite`, T-P6-789): each is the row `<name>-suite`. */
export const SUITES = ["front", "translate", "cli", "drt"]

/** What is wrong with these names of suites, or null. */
export function notASuite(names) {
  const unknown = names.filter((name) => !SUITES.includes(name))
  return unknown.length === 0 ? null : `--suite takes ${SUITES.join(", ")}, not ${unknown.join(", ")}`
}

/**
 * The checks a change asks for: `[{ check, paths, everything }]` in the order of the table, `paths` being those that ask for it (none: it always runs, or a
 * path no row knows asked for `everything`, or it is one of `suites`). `suites` only adds: a check that runs within one of them runs there.
 * @param {readonly string[]} paths
 * @param {readonly string[]} suites of `SUITES`
 * @returns {{ check: Check, paths: string[], everything: boolean }[]} */
export function pick(paths, checks, enough, suites = []) {
  const everything = unknownPaths(paths, checks, enough).length > 0
  const asked = checks.map((check) => ({ check, paths: check.when === ALWAYS ? [] : paths.filter((file) => matchesAny(check.when, file)) }))
  const wanted = asked.filter(({ check, paths: own }) => everything || check.when === ALWAYS || own.length > 0 || suites.some((name) => [`${name}-suite`, `${name}-first`].includes(check.name)))
  const names = new Set(wanted.map(({ check }) => check.name))
  if (wanted.some(({ check }) => check.builds)) names.add("lean-build")
  return asked.filter(({ check }) => names.has(check.name) && !names.has(check.within)).map((entry) => ({ ...entry, everything }))
}

/** These run single test files because a file changed that the tests read. */
const READERS = ["data-readers", "document-readers", "support-readers"]

/** Does `command` run a test file with all its rows, and does the gate wait for it? A run where the tests share nothing (`TSL_TEST_FRESH`) is about something else. */
export function runsWhole(command) {
  const names = command.includes("--tests-only") ? command.slice(command.indexOf("--tests-only") + 1) : command.includes("vitest") || command.includes("scripts/test-record.mjs") ? command.slice(command.indexOf("run") + 1) : []
  if (command.includes("-t") || command.includes("env") || /--(?:part stress|stage first)/.test(command.join(" "))) return () => false
  const folders = names.filter((name) => /^(?:packages\/[^/.]+|features|tests)\/?$/.test(name)).map((name) => (name.endsWith("/") ? name : `${name}/`))
  const isFirst = command.includes("--part")
  return (file) => !(isFirst && STRESS_TESTS.includes(file)) && (names.includes(file) || folders.some((folder) => file.startsWith(folder)))
}

/** The check that runs single test files because a script changed that they load. Beside them it runs what the suites of the packages do not have. */
const SCRIPTS = "script-tests"

/** The words of `command` that it takes as test files: all of them, or, where the changed paths stand before, those behind `--tests-only`. */
const testWords = (command) => new Set(command.flatMap((word, at) => (word.endsWith(".test.ts") && at > command.indexOf("--tests-only") ? [at] : [])))

/** Without one test file it would run all, or nothing. The one that looks for the readers of changed paths itself goes on without. */
const hasWork = (command) => testWords(command).size > 0 || command.includes("scripts/tests-of-packages.mjs")

/**
 * The jobs of one gate, `{ name, commands }`, so that no two want one test file (T-P6-746): the `READERS` leave out what another check runs whole, and `script-tests` what the suite of
 * a package does (T-P6-885: in one gate 82 files ran in both, side by side, 12,351 s). No reader of a changed file is
 * lost by that: only a check that reads `CODE` takes one, so it is not green from before the change. `spec-readers` runs whole files too, and stays green when a fixture that they
 * read changes. `left` names the files that a job left, by the check that has each: a green gate holds them against its results (`withoutResult`).
 * @template {{ name: string, commands: readonly Command[] }} Job
 * @param {Job[]} jobs
 * @returns {(Job & { left?: Record<string, string[]> })[]}
 */
export function runOnce(jobs, checks) {
  const takes = new Set(checks.filter(({ reads }) => reads === CODE).map(({ name }) => name))
  const whole = (job) => job.commands.map((command) => ({ name: job.name, runs: runsWhole(command) }))
  /** `job` without the test files that one of `others` runs. */
  const without = (job, others) => {
    /** @type {Record<string, string[]>} */
    const left = {}
    const commands = job.commands.flatMap((command) => {
      const tests = testWords(command)
      const isMine = (word, at) => {
        const other = tests.has(at) ? others.find(({ runs }) => runs(word)) : undefined
        if (other !== undefined) (left[other.name] ??= []).push(word)
        return other === undefined
      }
      const mine = command.filter(isMine)
      return mine.length === command.length || hasWork(mine) ? [mine] : []
    })
    return { ...job, commands, left }
  }
  const hasScripts = jobs.some(({ name }) => name === SCRIPTS)
  const suites = hasScripts ? jobs.filter(({ name }) => SUITES.some((suite) => name === `${suite}-suite`) && takes.has(name)).flatMap(whole) : []
  // The files of the known failures stay: a run with `--tests-only` is held against the whole list (`withKnownFailures`).
  const known = suites.length === 0 ? [] : knownFailures()
  const ofSuites = suites.map(({ name, runs }) => ({ name, runs: (file) => !known.includes(file) && runs(file) }))
  const once = jobs.map((job) => (job.name === SCRIPTS ? without(job, ofSuites) : job))
  const others = once.filter(({ name }) => !READERS.includes(name) && takes.has(name)).flatMap(whole)
  return once.map((job) => {
    if (!READERS.includes(job.name)) return job
    const mine = without(job, others)
    others.push(...whole(mine))
    return mine
  })
}

/** A row of a log with the result of one test file: it ran, or a run of it with the same inputs counts. */
const RESULT = /^ *[=✓] +\|[\w-]+\| (\S+\.test\.ts) \(/gm
/** What heavy.mjs says when a whole run with the same key counts: it names no file, and it is about each of the folder. */
const WHOLE_RUN = /^heavy: REUSED /m

/**
 * Those of `files` that the log of a green check has no result of. It is asked for the files that another check left to this one: a file that nobody ran is never taken as green.
 * @param {string | null} log
 * @param {readonly string[]} files
 * @returns {string[]}
 */
export function withoutResult(log, files) {
  if (log === null) return [...files]
  const text = stripVTControlCharacters(log)
  if (WHOLE_RUN.test(text)) return []
  const named = new Set([...text.matchAll(RESULT)].map(([, file]) => file))
  return files.filter((file) => !named.has(file))
}

/**
 * The changed paths that can change the result of `check`.
 * @param {Check} check
 * @param {readonly string[]} paths
 * @returns {string[]}
 */
export function affecting(check, paths, checks, enough) {
  const unknown = new Set(unknownPaths(paths, checks, enough))
  return paths.filter((file) => {
    if (check.reads === CODE) return !isPlan(file)
    if (check.when === ALWAYS) return true
    return unknown.has(file) || matchesAny([...check.when, ...(check.reads ?? [])], file)
  })
}
