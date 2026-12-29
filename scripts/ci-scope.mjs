/**
 * What a run of .github/workflows/check.yml checks (T-P6-601): `pnpm check` takes about 97 minutes there, and most pushes to `main` change only task files.
 *
 *   node scripts/ci-scope.mjs                 decides from the event of GitHub: `kind=plan` or `kind=whole` into GITHUB_OUTPUT, the reason into the summary
 *   node scripts/ci-scope.mjs --plan-checks   runs the checks of the plan, all of them, and ends with 1 when one is red
 *
 * `plan` needs a proof: a push to `main` whose every commit changes task files alone. WHATEVER IS NOT CLEAR IS `whole`. The workflow runs the whole check
 * also when this script fails or says nothing.
 *
 * A GREEN PLAN RUN SAYS NOTHING ABOUT THE CODE. It is one push that is judged here, not `main`: the push of code before it can be red, or still running.
 */
import { spawnSync } from "node:child_process"
import { appendFileSync, readFileSync } from "node:fs"
import path from "node:path"
import { CHECKS } from "./lib/gate-rules.mjs"

/** The paths that the sentinel (PROTOCOL §9.2) takes for the plan too. Not all of .plan/: tests and tools read other files there, PROTOCOL.md and the JSON files. */
export const PLAN_PATHS = [".plan/phases/", ".plan/TRACKER.md", ".plan/OBJECTIVES.md", ".tasks/epics/", ".tasks/TRACKER.md"]
const isPlanPath = (file) => PLAN_PATHS.some((known) => (known.endsWith("/") ? file.startsWith(known) && file.endsWith(".md") : file === known))
/** A file that is there, as text, or none: a link or a program is no task file. */
const PLAIN = new Set(["100644", "000000"])

const COMMIT = /^[0-9a-f]{40}$/

const gitIn = (root) => (...args) => {
  const { status, stdout, stderr, error } = spawnSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28, timeout: 300_000 })
  if (status !== 0) throw new Error(`git ${args[0]} failed: ${error?.message ?? stderr.trim()}`)
  return stdout
}

/** What the commits of `range` change: `{ file, modes }`, for a merge against each parent. No renames: a file that moved is one that went and one that came. */
function changesOf(git, range) {
  const words = git("log", "-m", "--raw", "-z", "--no-renames", "--no-abbrev", "--format=", range).split("\0").filter((word) => word !== "")
  const changes = []
  for (let at = 0; at < words.length; at += 2) {
    const [, before, after] = /^\s*:(\d{6}) (\d{6}) /.exec(words[at]) ?? []
    if (after === undefined || words[at + 1] === undefined) throw new Error("git log gave a line that is not understood")
    changes.push({ file: words[at + 1], modes: [before, after] })
  }
  return changes
}

/** `{ kind, why }` for the event `name` with its `payload`, in the checkout `root`. */
export function scopeOf(name, payload, root) {
  const whole = (why) => ({ kind: "whole", why })
  if (name !== "push") return whole(`it is no push (${name || "no event"})`)
  const { ref, before, after, created, deleted, forced } = payload ?? {}
  if (ref !== "refs/heads/main") return whole(`it is a push to ${ref ?? "an unknown branch"}`)
  if (created !== false || deleted !== false) return whole("the branch is new, or gone")
  if (forced !== false) return whole("the push was forced")
  if (!COMMIT.test(before ?? "") || /^0+$/.test(before) || !COMMIT.test(after ?? "")) return whole("the event does not say from where to where the push went")
  try {
    const git = gitIn(root)
    if (git("rev-parse", "HEAD").trim() !== after) return whole("the checkout is not at the commit that was pushed")
    git("merge-base", "--is-ancestor", before, after) // also an error when `before` is not here
    const changes = changesOf(git, `${before}..${after}`)
    if (changes.length === 0) return whole("the push changes no file")
    const other = changes.find(({ file, modes }) => !isPlanPath(file) || modes.some((mode) => !PLAIN.has(mode)))
    if (other !== undefined) return whole(`a commit of the push changes ${JSON.stringify(other.file)}`)
    return { kind: "plan", why: `every commit of ${before.slice(0, 9)}..${after.slice(0, 9)} changes task files alone` }
  } catch (error) {
    return whole(`the push cannot be read: ${error.message}`)
  }
}

/** The newest commit that changes anything else than the plan, as `<commit> <subject>`. */
export const lastCode = (root) => gitIn(root)("log", "-1", "--format=%h %s", "HEAD", "--", ".", ...PLAN_PATHS.map((known) => `:(exclude,top)${known}`)).trim()

export function summaryOf({ kind, why }, code) {
  if (kind === "whole") return `## The whole check\n\n\`pnpm check\` runs: ${why}.\n`
  return `## Plan checks only: the code was NOT checked\n\n${why}, so only the checks of the plan run.\n\n**This run says nothing about the code, green or not.** The last commit with code is \`${code.replaceAll("`", "'")}\`. Its own run can be red, or still going: look there.\n`
}

const vitest = (...words) => ["npx", "vitest", "run", ...words]
/** The checks of the plan: the one of the sentinel first; then the registers and links, and the tests that read the task files as they are (by the records of what each test reads). */
export const PLAN_CHECKS = [
  ["node", "scripts/check-plan.mjs", "--check-trackers"],
  ...CHECKS.find(({ name }) => name === "documents").run,
  vitest("tests/unsound-programs-open-tasks.test.ts", "tests/check-plan.test.ts", "tests/check-step-10-adapter.test.ts", "tests/check-step-10-plan-lint.test.ts"),
]

/** Runs all `checks`, also after a red one, says which are red, and returns the exit code. */
export function runChecks(checks, root) {
  const red = checks.filter(([command, ...words]) => {
    console.log(`\nci-scope: ${[command, ...words].join(" ")}`)
    return spawnSync(command, words, { cwd: root, stdio: "inherit" }).status !== 0
  })
  console.log(red.length === 0 ? "\nci-scope: the checks of the plan are green. THE CODE WAS NOT CHECKED." : `\nci-scope: RED: ${red.map((words) => words.join(" ")).join("; ")}`)
  return red.length === 0 ? 0 : 1
}

if (import.meta.main) {
  const root = path.resolve(import.meta.dirname, "..")
  const env = process.env
  if (process.argv[2] === "--plan-checks") {
    process.exitCode = runChecks(PLAN_CHECKS, root)
  } else {
    const scope = scopeOf(env.GITHUB_EVENT_NAME, env.GITHUB_EVENT_PATH ? JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, "utf8")) : undefined, root)
    const summary = summaryOf(scope, scope.kind === "plan" ? lastCode(root) : "")
    console.log(summary)
    if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, summary)
    if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `kind=${scope.kind}\n`)
  }
}
