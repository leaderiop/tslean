/**
 * What a run of .github/workflows/check.yml checks (T-P6-601): `pnpm check` takes about 97 minutes there, and most pushes to `main` change only the plan: task files, or the protocol.
 *
 *   node scripts/ci-scope.mjs   decides from the event of GitHub: `kind=plan` or `kind=whole` into GITHUB_OUTPUT, the reason into the summary
 *
 * `plan` needs a proof: a push to `main` whose every commit changes the plan alone (`PLAN_PATHS` of scripts/lib/gate-rules.mjs). WHATEVER IS NOT CLEAR IS `whole`. The workflow runs the whole check
 * also when this script fails or says nothing.
 *
 * A GREEN PLAN RUN SAYS NOTHING ABOUT THE CODE. It is one push that is judged here, not `main`: the push of code before it can be red, or still running.
 */
import { spawnSync } from "node:child_process"
import { appendFileSync, readFileSync } from "node:fs"
import path from "node:path"
import { isPlanDocument } from "./lib/gate-rules.mjs"

/** A file that is there, as text, or none: a link or a program is no document of the plan. */
const PLAIN = new Set(["100644", "000000"])

const COMMIT = /^[0-9a-f]{40}$/

const gitIn = (root) => (...args) => {
  const { status, stdout, stderr, error } = spawnSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28, timeout: 300_000 })
  if (status !== 0) throw new Error(`git ${args[0]} failed: ${error?.message ?? stderr.trim()}`)
  return stdout
}

/**
 * The commits that `git log` gives for `words`, the newest first, each as `{ commit, changes: [{ file, modes }] }`; a merge once for each parent. No renames: a
 * file that moved is one that went and one that came.
 */
function commitsOf(git, ...words) {
  const parts = git("log", "-m", "--raw", "-z", "--no-renames", "--no-abbrev", "--format=%x01%H %s", ...words).split("\0").filter((part) => part.trim() !== "")
  const commits = []
  for (let at = 0; at < parts.length; at++) {
    if (parts[at].trimStart().startsWith("\u0001")) {
      const [, commit, subject] = /^\s*\u0001([0-9a-f]{9})\S* ([^]*)$/.exec(parts[at]) ?? []
      commits.push({ commit: `${commit} ${subject}`, changes: [] })
      continue
    }
    const [, before, after] = /^\s*:(\d{6}) (\d{6}) /.exec(parts[at]) ?? []
    if (after === undefined || parts[at + 1] === undefined || commits.length === 0) throw new Error("git log gave a line that is not understood")
    commits.at(-1).changes.push({ file: parts[++at], modes: [before, after] })
  }
  return commits
}

/** The first change that is not of a document of the plan, as text. */
const otherOf = (changes) => changes.find(({ file, modes }) => !isPlanDocument(file) || modes.some((mode) => !PLAIN.has(mode)))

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
    const changes = commitsOf(git, `${before}..${after}`).flatMap((one) => one.changes)
    if (changes.length === 0) return whole("the push changes no file")
    const other = otherOf(changes)
    if (other !== undefined) return whole(`a commit of the push changes ${JSON.stringify(other.file)}`)
    return { kind: "plan", why: `every commit of ${before.slice(0, 9)}..${after.slice(0, 9)} changes the plan alone` }
  } catch (error) {
    return whole(`the push cannot be read: ${error.message}`)
  }
}

/** The newest commit that changes anything else than the plan, by the same rule, as `<commit> <subject>`; null when it is not among the last `among`. */
export const lastCode = (root, among = 2000) => commitsOf(gitIn(root), "-n", String(among), "HEAD").find(({ changes }) => otherOf(changes) !== undefined)?.commit ?? null

export function summaryOf({ kind, why }, code) {
  if (kind === "whole") return `## The whole check\n\n\`pnpm check\` runs: ${why}.\n`
  const last = code === null ? "The last commit with code is older than the last 2,000 commits." : `The last commit with code is \`${code.replaceAll("`", "'")}\`.`
  return `## Plan checks only: the code was NOT checked\n\n${why}, so only the checks of the plan run.\n\n**This run says nothing about the code, green or not**, and GitHub's badge of it is a success all the same. ${last} The run of the push that brought it can be red, or still going: look there, at the job \`check\`.\n`
}

if (import.meta.main) {
  const root = path.resolve(import.meta.dirname, "..")
  const env = process.env
  const scope = scopeOf(env.GITHUB_EVENT_NAME, env.GITHUB_EVENT_PATH ? JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, "utf8")) : undefined, root)
  const summary = summaryOf(scope, scope.kind === "plan" ? lastCode(root) : "")
  console.log(summary)
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, summary)
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `kind=${scope.kind}\n`)
}
