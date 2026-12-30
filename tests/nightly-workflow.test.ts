/**
 * T-P4-08: the scheduled workflow `.github/workflows/nightly.yml` (DRT nightly profile, the TypeScript and Lean
 * canaries, the mutation-runner liveness check, a per-night record row).
 *
 * The workflow cannot run here (only GitHub schedules it, H-10), so this file checks what can be checked offline:
 *   - the YAML parses and has the shape the record page (.reports/tsl/nightly/README.md) relies on;
 *   - the mutation job is a liveness check of the T-P2-101 runner ONLY (D-15, re-scope of 2026-12-02): it fetches the
 *     `mutation-ledger` branch and never runs Stryker or step 65's `TSL_MUTATION` modes;
 *   - the liveness step's own script, extracted from the YAML and run as bash against fixture ledgers, fails on a
 *     ledger whose newest attestation of tsir, translate or front-core (the scoped front attestation, D-16; a front
 *     manifest without that scope is not one) is past the staleness bound (STALE_DAYS of
 *     scripts/mutation-runner.mjs until T-P2-108 binds one) unless a heartbeat of the runner within the bound confirms
 *     that attestation's input hash (T-P4-16), on a package with no attestation (a heartbeat alone is never liveness),
 *     on an unreadable date and on a missing ledger branch, and passes on a fresh ledger. Those rows run it with
 *     MUTATION_DEFERRED at false; with the constant as it is, it is green with a notice while D-21 holds (T-P6-501);
 *   - the record step's own script, run as bash with each job result, prints a **green** row only when all five jobs
 *     succeed (the rule the 7-consecutive-green-nights record counts).
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import yaml from "js-yaml"
import { afterEach, describe, expect, it } from "vitest"
import { HEARTBEAT_FORMAT, STALE_DAYS } from "../scripts/mutation-runner.mjs"
import { outputOf, runCommand } from "./support/run-command.mjs"
import { present } from "./support/present.ts"

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const WORKFLOW = path.join(REPO, ".github/workflows/nightly.yml")

type Step = { id?: string; name?: string; run?: string; uses?: string; with?: Record<string, unknown>; env?: Record<string, string>; if?: string }
type Job = { "runs-on": string; needs?: string[]; if?: string; "timeout-minutes"?: number; steps: Step[]; outputs?: Record<string, string> }
type Workflow = { name: string; on: Record<string, unknown>; permissions?: Record<string, string>; jobs: Record<string, Job> }

const workflow = (): Workflow => yaml.load(readFileSync(WORKFLOW, "utf8")) as Workflow
const runText = (job: Job): string => job.steps.map((step) => `${step.run ?? ""}\n${step.uses ?? ""}\n${JSON.stringify(step.with ?? {})}\n${JSON.stringify(step.env ?? {})}`).join("\n")

describe("nightly.yml: shape", () => {
  it("parses, runs on a schedule and on demand, with read-only permissions", () => {
    const wf = workflow()
    expect(wf.name).toBe("nightly")
    expect(Object.keys(wf.on).sort()).toEqual(["schedule", "workflow_dispatch"])
    const schedule = wf.on.schedule as Array<{ cron: string }>
    expect(schedule).toHaveLength(1)
    expect(present(schedule[0]).cron.split(" ")).toHaveLength(5)
    expect(wf.permissions).toEqual({ contents: "read" })
    expect(Object.keys(wf.jobs).sort()).toEqual(["compiled-programs", "drt", "lean-canary", "mutation-liveness", "record", "ts-canary"])
    for (const [name, job] of Object.entries(wf.jobs)) expect(job["timeout-minutes"], `${name} has no timeout`).toBeTypeOf("number")
  })

  it("the DRT job runs the nightly profile (>= 10^6 cases, TSL-S3) with a recorded seed and uploads its report", () => {
    const job = present(workflow().jobs.drt)
    const text = runText(job)
    expect(text).toMatch(/pnpm ts-lean drt --profile nightly\b/)
    expect(text).toMatch(/--seed "?\$SEED"?/)
    expect(text).toMatch(/actions\/upload-artifact@/)
    expect(text).not.toMatch(/--cases|--only/)
  })

  it("one job lets Lean compile every program that we call translated (T-P6-722)", () => {
    const job = present(workflow().jobs["compiled-programs"])
    expect(job.steps.at(-1)?.run).toMatch(/^node scripts\/lean-of-recordings\.mjs --jobs \d+$/)
    expect(runText(job)).toMatch(/elan-init\.sh/)
  })

  it("each canary job runs its script and fails on a `skipped` result (network is expected in CI)", () => {
    const jobs = workflow().jobs
    expect(runText(present(jobs["ts-canary"]))).toMatch(/sh scripts\/ts-canary\.sh\b/)
    expect(runText(present(jobs["lean-canary"]))).toMatch(/sh scripts\/lean-canary\.sh\b/)
    for (const name of ["ts-canary", "lean-canary"]) expect(runText(present(jobs[name])), name).toMatch(/grep -qF ": skipped \(" [a-z-]+\.log/)
  })

  it("each canary step, run with a stub canary, fails on a skip or a break and passes a measured result", () => {
    // The stub `sh` prints $CANARY_LINE and exits with $CANARY_EXIT, in place of the real canary script.
    const bin = mkdtempSync(path.join(process.env.TMPDIR ?? tmpdir(), "tsl-nightly-canary-"))
    temps.push(bin)
    writeFileSync(path.join(bin, "sh"), '#!/bin/bash\nprintf "%s\\n" "$CANARY_LINE"\nexit "$CANARY_EXIT"\n', { mode: 0o755 })
    const cases: Array<[string, number, number]> = [
      ["canary: build pass", 0, 0],
      ["ts-canary: typescript@7.0.3 is clean against the pin 7.0.2 (exit 0)", 0, 0],
      ["canary: install skipped (already installed)", 0, 0],
      ["canary: skipped (offline) — cannot resolve the latest candidate toolchain", 0, 1],
      ["canary: skipped (no elan) — cannot evaluate leanprover/lean4:v4.35.0-rc1", 0, 1],
      ["ts-canary: skipped (offline) — could not query npm for the latest 7.x", 0, 1],
      ["canary: build fail", 1, 1],
    ]
    for (const name of ["ts-canary", "lean-canary"]) {
      const step = present(workflow().jobs[name]).steps.find((candidate) => candidate.run?.includes(`scripts/${name}.sh`))
      if (step?.run === undefined) throw new Error(`no ${name} step`)
      for (const [line, exit, expected] of cases) {
        const result = runCommand("bash", ["-e", "-c", step.run], { cwd: bin, env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, CANARY_LINE: line, CANARY_EXIT: String(exit) } })
        expect(result.code, `${name}: "${line}" (canary exit ${exit})`).toBe(expected)
      }
    }
  })

  it.each([["ts-canary", "TypeScript canary", "TS_CANARY_NOTE"], ["lean-canary", "Lean canary", "LEAN_CANARY_NOTE"]] as const)("the known failure of %s is a notice, and a note for the row of the night", (name, title, variable) => {
    const bin = mkdtempSync(path.join(process.env.TMPDIR ?? tmpdir(), "tsl-nightly-known-"))
    temps.push(bin)
    writeFileSync(path.join(bin, "sh"), '#!/bin/bash\nprintf "%s\\n" "$CANARY_LINE"\n', { mode: 0o755 })
    const run = present(workflow().jobs[name]).steps.find((step) => step.id === "canary")?.run ?? ""
    const step = (line: string) => {
      writeFileSync(path.join(bin, "outputs"), "")
      const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, CANARY_LINE: line, GITHUB_OUTPUT: path.join(bin, "outputs") }
      const { code, stdout } = runCommand("bash", ["-e", "-c", run], { cwd: bin, env })
      return { code, notice: stdout.includes(`\n::notice title=${title}::known failure, T-P6-7: `), note: readFileSync(path.join(bin, "outputs"), "utf8") }
    }
    expect(step(`${name}: known failure, T-P6-7: exactly what scripts/${name}-known.txt names`)).toEqual({ code: 0, notice: true, note: "note=known failure, T-P6-7\n" })
    expect(step(`${name}: it passes`)).toEqual({ code: 0, notice: false, note: "" })
    const row = record({ ...allSuccess, [variable]: "known failure, T-P6-7" }).out
    expect(row).toContain(name === "ts-canary" ? "| success (known failure, T-P6-7) | success | success | success | **green** |" : "| success | success (known failure, T-P6-7) | success | success | **green** |")
  })

  it("the record job runs after every other job, also when one failed", () => {
    const job = present(workflow().jobs.record)
    expect([...(job.needs ?? [])].sort()).toEqual(["compiled-programs", "drt", "lean-canary", "mutation-liveness", "ts-canary"])
    expect(job.if).toBe("${{ always() }}")
  })
})

describe("nightly.yml: the mutation job is a runner liveness check only (D-15)", () => {
  it("fetches mutation-ledger and never runs Stryker or step 65's TSL_MUTATION modes", () => {
    const job = present(workflow().jobs["mutation-liveness"])
    const text = runText(job)
    expect(text).toMatch(/git fetch --no-tags origin \+refs\/heads\/mutation-ledger:refs\/heads\/mutation-ledger/)
    // No Stryker entry point: the CLI, the core API, the ledger's run/attest functions, the runner's run command,
    // step 65's modes or the check runner.
    expect(text).not.toMatch(/stryker run|npx stryker|@stryker-mutator|coldRun|attest\b|mutation-runner\.mjs run|enumerate|TSL_MUTATION|65-mutation|run-check/i)
    expect(job.steps.filter((step) => step.id === "liveness")).toHaveLength(1)
  })

  it("the liveness script imports only the runner's read-only liveness check (scripts/mutation-runner.mjs)", () => {
    const run = present(workflow().jobs["mutation-liveness"]).steps.find((step) => step.id === "liveness")?.run ?? ""
    const imported = [...run.matchAll(/^\s*import \{([^}]*)\} from "([^"]+)"/gm)].flatMap(([, names, from]) => present(names).split(",").map((name) => `${from}#${name.trim()}`)).sort()
    expect(imported).toEqual(["./scripts/lib/check-profile.mjs#MUTATION_DEFERRED", "./scripts/mutation-runner.mjs#liveness", "node:fs#appendFileSync"].sort())
    expect(run).not.toMatch(/execFileSync|spawn/)
  })
})

/** A UTC date `days` before today, as the runner's manifests spell it (YYYY-MM-DD). */
const daysAgo = (days: number): string => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10)

const git = (cwd: string, args: string[]): string =>
  outputOf("git", ["-c", "user.name=fixture", "-c", "user.email=fixture@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd })

const temps: string[] = []
afterEach(() => {
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true })
})

/**
 * A fixture repository whose `mutation-ledger` branch holds one commit per attestation, in the given order (the last is
 * the newest), each adding attestations/<pkg>/<commit>/<hash>/manifest.json with the given date (the i-th attestation,
 * from 0, has the input hash hashOf(i)), then one commit with the given heartbeats (heartbeat/<pkg>.json: a value is
 * written as the runner's heartbeat of that package, a string as the file's raw text). `ledger: false` makes a
 * repository with no ledger branch.
 */
const hashOf = (index: number): string => (index + 1).toString(16).padStart(64, "b")
type Heartbeat = { format?: string; package?: string; date?: string; inputHash?: string; commit?: string; attestation?: string }
function fixtureLedger(attestations: Array<{ pkg: string; date: string; scope?: unknown }>, { ledger = true, heartbeats = {} as Record<string, Heartbeat | string> } = {}): string {
  const dir = mkdtempSync(path.join(process.env.TMPDIR ?? tmpdir(), "tsl-nightly-ledger-"))
  temps.push(dir)
  git(dir, ["init", "-q", "-b", ledger ? "mutation-ledger" : "main"])
  writeFileSync(path.join(dir, "README"), "fixture\n")
  git(dir, ["add", "README"])
  git(dir, ["commit", "-q", "-m", "created"])
  // A front attestation is a front-core one (D-16) unless the entry says otherwise (`scope: null`: a whole-front one).
  attestations.forEach(({ pkg, date, scope = pkg === "front" ? { name: "front-core", files: ["packages/front/src/a.ts"] } : null }, index) => {
    const commit = (index + 1).toString(16).padStart(40, "a")
    const hash = (index + 1).toString(16).padStart(64, "b")
    const at = path.join(dir, "attestations", pkg, commit, hash)
    mkdirSync(at, { recursive: true })
    writeFileSync(path.join(at, "manifest.json"), `${JSON.stringify({ format: "tsl-mutation-attestation/1", package: pkg, commit, date, inputHash: hash, profile: "audit", ...(scope === null ? {} : { scope }) }, null, 2)}\n`)
    git(dir, ["add", "attestations"])
    git(dir, ["commit", "-q", "-m", `attest ${pkg}`])
  })
  if (Object.keys(heartbeats).length > 0) {
    mkdirSync(path.join(dir, "heartbeat"), { recursive: true })
    for (const [pkg, heartbeat] of Object.entries(heartbeats)) {
      const value = typeof heartbeat === "string" ? heartbeat : `${JSON.stringify({ format: HEARTBEAT_FORMAT, package: pkg, commit: "c".repeat(40), attestation: `attestations/${pkg}/x/${heartbeat.inputHash}`, ...heartbeat })}\n`
      writeFileSync(path.join(dir, "heartbeat", `${pkg}.json`), value)
    }
    git(dir, ["add", "heartbeat"])
    git(dir, ["commit", "-q", "-m", "heartbeat"])
  }
  return dir
}

/**
 * Runs the liveness step's own `run` script (extracted from the YAML) as GitHub would, against `ledgerRoot`, with a module in the place of
 * scripts/lib/check-profile.mjs that says whether mutation testing is deferred. By default it is not: the state after D-21.
 */
function liveness(ledgerRoot: string, { deferred = false } = {}): { status: number | null; out: string; note: string } {
  const step = present(workflow().jobs["mutation-liveness"]).steps.find((candidate) => candidate.id === "liveness")
  if (step?.run === undefined) throw new Error("no liveness step")
  const dir = mkdtempSync(path.join(process.env.TMPDIR ?? tmpdir(), "tsl-nightly-profile-"))
  temps.push(dir)
  const profile = path.join(dir, "check-profile.mjs")
  writeFileSync(profile, `export const MUTATION_DEFERRED = ${deferred}\n`)
  const outputs = path.join(dir, "outputs")
  writeFileSync(outputs, "")
  const run = step.run.replace('"./scripts/lib/check-profile.mjs"', JSON.stringify(profile))
  if (run === step.run) throw new Error("the step does not read scripts/lib/check-profile.mjs")
  const env: NodeJS.ProcessEnv = { ...process.env, TSL_LEDGER_ROOT: ledgerRoot, GITHUB_OUTPUT: outputs, ...step.env }
  delete env.GITHUB_STEP_SUMMARY
  const result = runCommand("bash", ["-e", "-c", run], { cwd: REPO, env })
  return { status: result.code, out: `${result.stdout}${result.stderr}`, note: readFileSync(outputs, "utf8") }
}

const fresh = (days = 0) => [
  { pkg: "tsir", date: daysAgo(days) },
  { pkg: "front", date: daysAgo(days) },
  { pkg: "translate", date: daysAgo(days) },
]

describe("nightly.yml: the liveness step against fixture ledgers", () => {
  it("passes when the newest attestation of tsir, translate and front-core is within the bound", () => {
    const { status, out } = liveness(fixtureLedger(fresh()))
    expect(out).toMatch(/liveness: PASS/)
    expect(out).toMatch(/front-core: ok/)
    expect(out).not.toMatch(/front-rest/)
    expect(status).toBe(0)
  })

  it("fails when front's newest attestation is a whole-front one, not front-core (D-16)", () => {
    const { status, out } = liveness(fixtureLedger([...fresh().filter((entry) => entry.pkg !== "front"), { pkg: "front", date: daysAgo(0), scope: null }]))
    expect(status).toBe(1)
    expect(out).toMatch(/front-core: UNSCOPED: the newest front attestation [0-9a-f]{12} records no scope, not front-core \(D-16\)/)
  })

  it("fails on a ledger whose newest attestation of one package is past the bound, and names it", () => {
    const { status, out } = liveness(fixtureLedger([...fresh().slice(0, 2), { pkg: "translate", date: daysAgo(STALE_DAYS + 30) }]))
    expect(status).toBe(1)
    expect(out).toMatch(new RegExp(`translate: STALE: newest attestation [0-9a-f]{12} of ${daysAgo(STALE_DAYS + 30)} is ${STALE_DAYS + 30} days old \\(> ${STALE_DAYS}\\)`))
    expect(out).toMatch(/tsir: ok/)
    expect(out).toMatch(/liveness: FAIL/)
  })

  it("the bound is inclusive: STALE_DAYS old passes, STALE_DAYS + 1 fails (the runner's staleRequest rule)", () => {
    expect(liveness(fixtureLedger(fresh(STALE_DAYS))).status).toBe(0)
    expect(liveness(fixtureLedger(fresh(STALE_DAYS + 1))).status).toBe(1)
  })

  it("reads the NEWEST attestation of a package: a stale one followed by a fresh one passes, the reverse fails", () => {
    const old = { pkg: "front", date: daysAgo(STALE_DAYS + 10) }
    expect(liveness(fixtureLedger([old, ...fresh()])).status).toBe(0)
    const { status, out } = liveness(fixtureLedger([...fresh(), old]))
    expect(status).toBe(1)
    expect(out).toMatch(/front-core: STALE/)
  })

  it("fails on a package that has no attestation at all", () => {
    const { status, out } = liveness(fixtureLedger(fresh().slice(0, 2)))
    expect(status).toBe(1)
    expect(out).toMatch(/translate: MISSING: no attestation on mutation-ledger/)
  })

  it("fails when the ledger branch does not exist (the runner has posted nothing)", () => {
    const { status, out } = liveness(fixtureLedger([], { ledger: false }))
    expect(status).toBe(1)
    expect(out).toMatch(/no mutation-ledger branch/)
  })

  it("fails on a manifest whose date is not YYYY-MM-DD", () => {
    const { status, out } = liveness(fixtureLedger([...fresh().slice(0, 2), { pkg: "translate", date: "yesterday" }]))
    expect(status).toBe(1)
    expect(out).toMatch(/translate: UNREADABLE/)
  })

  it("fails on a day the month does not have (2026-02-30), never rolling it over to March", () => {
    const { status, out } = liveness(fixtureLedger([...fresh().slice(0, 2), { pkg: "translate", date: "2026-02-30" }]))
    expect(out).toMatch(/translate: UNREADABLE/)
    expect(status).toBe(1)
  })

  it("reads the ledger only: every ref is unchanged after a run", () => {
    const dir = fixtureLedger([...fresh().slice(0, 2), { pkg: "translate", date: daysAgo(STALE_DAYS + 3) }], { heartbeats: { translate: { date: daysAgo(0), inputHash: hashOf(2) } } })
    const refs = git(dir, ["for-each-ref", "--format=%(refname) %(objectname)"])
    expect(liveness(dir).status).toBe(0)
    expect(git(dir, ["for-each-ref", "--format=%(refname) %(objectname)"])).toBe(refs)
    expect(git(dir, ["status", "--porcelain"])).toBe("")
  })

  it("fails on a well-formed but impossible date (2026-13-45), never reading it as NaN days old", () => {
    const { status, out } = liveness(fixtureLedger([...fresh().slice(0, 2), { pkg: "translate", date: "2026-13-45" }]))
    expect(out).toMatch(/translate: UNREADABLE: the manifest of [0-9a-f]{12} has no YYYY-MM-DD date/)
    expect(out).not.toMatch(/NaN/)
    expect(out).toMatch(/liveness: FAIL/)
    expect(status).toBe(1)
  })
})

describe("nightly.yml: the liveness step while mutation testing is deferred (D-21, T-P6-501)", () => {
  it.each([
    ["a stale ledger", () => fixtureLedger(fresh(STALE_DAYS + 1)), /tsir: STALE/],
    ["a package without an attestation", () => fixtureLedger(fresh().slice(0, 2)), /translate: MISSING/],
    ["no ledger at all", () => fixtureLedger([], { ledger: false }), /no mutation-ledger branch/],
  ] as const)("%s is green with a notice, still says what it found, and is red once the deferral ends", (_, ledger, found) => {
    const root = ledger()
    const now = liveness(root, { deferred: true })
    expect(now.out).toMatch(/^::notice title=Mutation runner::deferred by D-21: /m)
    expect(now.out).toMatch(found)
    expect(now.note).toBe("note=deferred by D-21\n")
    expect(now.status).toBe(0)
    const later = liveness(root, { deferred: false })
    expect(later.out).not.toMatch(/deferred/)
    expect(later.note).toBe("")
    expect(later.status).toBe(1)
  })
})

describe("nightly.yml: the liveness step accepts the runner's heartbeat (T-P4-16)", () => {
  // translate's newest attestation (the third, input hash hashOf(2)) is past the bound: only a heartbeat can save it.
  const stale = (days = STALE_DAYS + 20) => [...fresh().slice(0, 2), { pkg: "translate", date: daysAgo(days) }]

  it("passes when a fresh heartbeat confirms the stale newest attestation's input hash, and says so", () => {
    const { status, out } = liveness(fixtureLedger(stale(), { heartbeats: { translate: { date: daysAgo(1), inputHash: hashOf(2) } } }))
    expect(out).toMatch(new RegExp(`translate: ok: newest attestation [0-9a-f]{12} of ${daysAgo(STALE_DAYS + 20)} is ${STALE_DAYS + 20} days old \\(> ${STALE_DAYS}\\), confirmed by the heartbeat of ${daysAgo(1)} \\(1 days old, <= ${STALE_DAYS}\\)`))
    expect(out).toMatch(/liveness: PASS/)
    expect(status).toBe(0)
  })

  it("fails when the heartbeat confirms a different input hash (an older attestation's), and names both hashes", () => {
    const old = { pkg: "translate", date: daysAgo(STALE_DAYS + 40) }
    const { status, out } = liveness(fixtureLedger([old, ...stale()], { heartbeats: { translate: { date: daysAgo(0), inputHash: hashOf(0) } } }))
    expect(out).toMatch(new RegExp(`translate: STALE: .*; the heartbeat confirms input hash ${hashOf(0).slice(0, 12)}, not ${hashOf(3).slice(0, 12)}`))
    expect(out).toMatch(/liveness: FAIL/)
    expect(status).toBe(1)
  })

  it("the heartbeat's bound is inclusive too: STALE_DAYS old confirms, STALE_DAYS + 1 does not", () => {
    expect(liveness(fixtureLedger(stale(), { heartbeats: { translate: { date: daysAgo(STALE_DAYS), inputHash: hashOf(2) } } })).status).toBe(0)
    const { status, out } = liveness(fixtureLedger(stale(), { heartbeats: { translate: { date: daysAgo(STALE_DAYS + 1), inputHash: hashOf(2) } } }))
    expect(out).toMatch(new RegExp(`translate: STALE: .*; the heartbeat of ${daysAgo(STALE_DAYS + 1)} is ${STALE_DAYS + 1} days old`))
    expect(status).toBe(1)
  })

  it("a stale attestation with no heartbeat still fails, and says there is none", () => {
    const { status, out } = liveness(fixtureLedger(stale(), { heartbeats: { front: { date: daysAgo(0), inputHash: hashOf(1) } } }))
    expect(out).toMatch(/translate: STALE: .*; no heartbeat$/m)
    expect(status).toBe(1)
  })

  it("a heartbeat alone is never liveness: a package with no attestation fails", () => {
    const { status, out } = liveness(fixtureLedger(fresh().slice(0, 2), { heartbeats: { translate: { date: daysAgo(0), inputHash: hashOf(2) } } }))
    expect(out).toMatch(/translate: MISSING/)
    expect(status).toBe(1)
  })

  it("a fresh heartbeat does not rescue an attestation whose date is unreadable", () => {
    const { status, out } = liveness(fixtureLedger([...fresh().slice(0, 2), { pkg: "translate", date: "yesterday" }], { heartbeats: { translate: { date: daysAgo(0), inputHash: hashOf(2) } } }))
    expect(out).toMatch(/translate: UNREADABLE/)
    expect(status).toBe(1)
  })

  it("refuses a heartbeat with no readable date, of another package or format, or that is not JSON", () => {
    const cases: Array<[Heartbeat | string, RegExp]> = [
      [{ date: "2026-13-45", inputHash: hashOf(2) }, /the heartbeat has no YYYY-MM-DD date/],
      [{ inputHash: hashOf(2) }, /the heartbeat has no YYYY-MM-DD date/],
      [{ date: daysAgo(0), inputHash: hashOf(2), package: "front" }, /is not a tsl-mutation-heartbeat\/1 heartbeat of translate/],
      [{ date: daysAgo(0), inputHash: hashOf(2), format: "tsl-mutation-heartbeat/0" }, /is not a tsl-mutation-heartbeat\/1 heartbeat of translate/],
      ["{ not json", /the heartbeat is not JSON/],
    ]
    for (const [heartbeat, why] of cases) {
      const { status, out } = liveness(fixtureLedger(stale(), { heartbeats: { translate: heartbeat } }))
      expect(out, JSON.stringify(heartbeat)).toMatch(why)
      expect(status, JSON.stringify(heartbeat)).toBe(1)
    }
  })
})

/** Runs the record step's own `run` script (extracted from the YAML) in bash, as GitHub would, with the given job results. */
function record(env: Record<string, string>): { status: number | null; out: string; summary: string } {
  const step = present(workflow().jobs.record).steps.find((candidate) => candidate.run?.includes("verdict="))
  if (step?.run === undefined) throw new Error("no record step")
  const dir = mkdtempSync(path.join(process.env.TMPDIR ?? tmpdir(), "tsl-nightly-record-"))
  temps.push(dir)
  const summaryFile = path.join(dir, "summary.md")
  writeFileSync(summaryFile, "")
  const base = { RUN_URL: "https://example.invalid/runs/42", RUN_ID: "42", SHA: "0123456789abcdef0123456789abcdef01234567", DRT_SUMMARY: "pass: 1000067 cases, 0 divergences, 0 flaky, 0 harness, seed 20261212" }
  const result = runCommand("bash", ["-e", "-c", step.run], { cwd: dir, env: { ...process.env, ...base, ...env, GITHUB_STEP_SUMMARY: summaryFile } })
  return { status: result.code, out: `${result.stdout}${result.stderr}`, summary: readFileSync(summaryFile, "utf8") }
}

const JOB_RESULTS = ["DRT", "TS_CANARY", "LEAN_CANARY", "LIVENESS", "COMPILED"] as const
const allSuccess = Object.fromEntries(JOB_RESULTS.map((name) => [name, "success"])) as Record<string, string>

describe("nightly.yml: the record job's verdict (the green rule the 7-night record counts)", () => {
  it("is green only when all five jobs succeed, and writes the row to stdout and the step summary", () => {
    const { status, out, summary } = record(allSuccess)
    expect(status).toBe(0)
    const row = out.trim().split("\n").at(-1) ?? ""
    expect(row).toMatch(/^\| \d{4}-\d{2}-\d{2} \| \[42\]\(https:\/\/example\.invalid\/runs\/42\) \| `0123456789ab` \| success \(pass: 1000067 cases, 0 divergences, 0 flaky, 0 harness, seed 20261212\) \| success \| success \| success \| success \| \*\*green\*\* \|$/)
    expect(summary).toContain(row)
  })

  it("says in the row that the liveness check was deferred", () => {
    const { out } = record({ ...allSuccess, LIVENESS_NOTE: "deferred by D-21" })
    expect(out.trim()).toMatch(/\| success \| success \| success \(deferred by D-21\) \| success \| \*\*green\*\* \|$/)
  })

  it("is red when any one job failed, was cancelled or was skipped", () => {
    for (const name of JOB_RESULTS) {
      for (const result of ["failure", "cancelled", "skipped"]) {
        const { status, out, summary } = record({ ...allSuccess, [name]: result })
        const label = `${name}=${result}`
        expect(status, label).toBe(0)
        expect(out.trim(), label).toMatch(/\| \*\*red\*\* \|$/)
        expect(out, label).not.toMatch(/\*\*green\*\*/)
        expect(summary, label).toMatch(/\*\*red\*\*/)
      }
    }
  })

  it("prints `no report` when the DRT job produced no summary", () => {
    const { out } = record({ ...allSuccess, DRT: "failure", DRT_SUMMARY: "" })
    expect(out).toMatch(/\| failure \(no report\) \|/)
    expect(out.trim()).toMatch(/\| \*\*red\*\* \|$/)
  })
})
