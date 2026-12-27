/**
 * Step vocabulary for the differential random testing gate of `ts-lean drt`
 * (REQ-EL-014, BDD-S62..S65; BEH-EL-021..024, ADR-EL-014). Steps invoke the
 * real CLI as a child process on one declaration of the committed corpus and
 * assert on the exit code, stdout and the two documents it writes
 * (`<out>/pr.json`, `tsl-drt-report/2`, and `<out>/divergences.json`).
 * Nothing here compares a value or picks a bucket: every count asserted is the
 * one the CLI wrote.
 *
 * "That oracle" is an executable in front of the corpus `tsl-oracle` that
 * passes every request through and changes only the answers to the scenario's
 * declaration (the integer result plus one, a model failure, a line that is not
 * JSON). The corpus oracle is built before the first scenario ({@link buildCorpusOracle}).
 *
 * Every output goes to a fresh temp directory per scenario (removed by the next
 * Given, and by `removeDrtScratch` after the last one): the corpus is only read.
 */
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { defineSteps } from "@effect-cucumber/vitest"
import { World } from "./SharedWorld.ts"

const REPO_ROOT = decodeURIComponent(new URL("../..", import.meta.url).pathname.replace(/\/$/, ""))
const ORACLE = path.join(REPO_ROOT, ".lake/build/bin/tsl-oracle")

/** The proxy: argv = the real oracle, the mutation, the declaration whose answers it changes. Requests are answered
 * in order, one line each (EL-COMP-009 §7), so the answers to the target are those of the requests naming it. */
const PROXY = `
import { spawn } from "node:child_process"
const [real, mutation, target] = process.argv.slice(2)
const child = spawn(real, [], { stdio: ["pipe", "pipe", "inherit"] })
const pending = []
let inBuf = "", outBuf = ""
process.stdin.setEncoding("utf8")
process.stdin.on("data", (chunk) => {
  inBuf += chunk
  let nl
  while ((nl = inBuf.indexOf("\\n")) >= 0) {
    const line = inBuf.slice(0, nl)
    inBuf = inBuf.slice(nl + 1)
    pending.push(JSON.parse(line).fn === target)
    child.stdin.write(line + "\\n")
  }
})
process.stdin.on("end", () => child.stdin.end())
function mutate(line) {
  if (mutation === "plus-one") return line.startsWith('{"ok"') ? line.replace(/\\{"int":"(-?\\d+)"\\}/, (_m, d) => '{"int":"' + (BigInt(d) + 1n) + '"}') : line
  if (mutation === "fail") return '{"fail":"unsupported"}'
  if (mutation === "garbled") return "not json"
  return line
}
child.stdout.setEncoding("utf8")
child.stdout.on("data", (chunk) => {
  outBuf += chunk
  let nl
  while ((nl = outBuf.indexOf("\\n")) >= 0) {
    const line = outBuf.slice(0, nl)
    outBuf = outBuf.slice(nl + 1)
    process.stdout.write((pending.shift() ? mutate(line) : line) + "\\n")
  }
})
child.on("exit", (code) => process.exit(code ?? 1))
`

interface FunctionRow {
  readonly key: string
  readonly cases: number
  readonly ok: number
  readonly throw: number
  readonly outOfModel: number
  readonly outside: Readonly<Record<string, number>>
  readonly divergences: number
  readonly harness: number
}
interface DivergenceRow {
  readonly key: string
  readonly kind: string
  readonly status: string
  readonly minimal: { readonly input: readonly unknown[]; readonly node: string; readonly lean: string } | null
  readonly replay: string
}
interface DrtReport {
  readonly format: string
  readonly modules: readonly { readonly path: string; readonly tsirHash: string }[]
  readonly seed: number
  readonly casesPerFunction: number
  readonly verdict: string
  readonly totals: { readonly cases: number; readonly agree: number; readonly outOfModel: number; readonly divergences: number; readonly flaky: number; readonly harness: number }
  readonly functions: readonly FunctionRow[]
  readonly warnings: readonly string[]
  readonly blindSpots: readonly string[]
  readonly divergences: readonly DivergenceRow[]
  readonly harness: readonly { readonly key: string }[]
}
interface Run {
  readonly status: number
  readonly stdout: string
  readonly stderr: string
  readonly out: string
  readonly report: DrtReport | null
  readonly bytes: string | null
}

/** Per-scenario state (vitest runs with isolate:false; every Given resets it). */
let dir: string | undefined
let declaration: string | undefined
let proxy: string | undefined
let runs: Run[] = []

function reset(): void {
  if (dir !== undefined) rmSync(dir, { recursive: true, force: true })
  dir = mkdtempSync(path.join(tmpdir(), "tsl-bdd-drt-"))
  declaration = undefined
  proxy = undefined
  runs = []
}

/** Removes the last scenario's temp directory (the runner calls it after all scenarios). */
export function removeDrtScratch(): void {
  if (dir !== undefined) rmSync(dir, { recursive: true, force: true })
  dir = undefined
}

function scratch(): string {
  assert.ok(dir !== undefined, "no declaration was given")
  return dir
}

function target(): string {
  assert.ok(declaration !== undefined, "no declaration was given")
  return declaration
}

/** `ts-lean drt <args>` from the repository root, into a fresh output directory. */
function drt(args: readonly string[]): Run {
  const out = path.join(scratch(), `out-${runs.length + 1}`)
  const r = spawnSync(process.execPath, ["--experimental-strip-types", path.join(REPO_ROOT, "packages/cli/src/main.ts"), "drt", ...args, "--out", out], {
    encoding: "utf8",
    cwd: REPO_ROOT,
    maxBuffer: 64 * 1024 * 1024,
  })
  const file = path.join(out, "pr.json")
  const bytes = existsSync(file) ? readFileSync(file, "utf8") : null
  const run = { status: r.status ?? 1, stdout: r.stdout ?? "", stderr: r.stderr ?? "", out, report: bytes === null ? null : (JSON.parse(bytes) as DrtReport), bytes }
  runs.push(run)
  return run
}

function last(): Run {
  const run = runs.at(-1)
  assert.ok(run !== undefined, "drt did not run")
  return run
}

function report(): DrtReport {
  const run = last()
  assert.ok(run.report !== null, `no drt report written; stdout: ${run.stdout.slice(0, 2000)} stderr: ${run.stderr.slice(0, 2000)}`)
  return run.report
}

function row(): FunctionRow {
  const fn = report().functions.find((f) => f.key === target())
  assert.ok(fn !== undefined, `no report row for ${target()}`)
  return fn
}

/** Builds the corpus oracle of the present sources, by a run against it: a proxied run passes `--oracle`, which builds nothing.
 * The runner calls it before the first scenario, so no scenario pays for the build and none meets an older oracle (T-P6-422). */
export function buildCorpusOracle(): void {
  const out = mkdtempSync(path.join(tmpdir(), "tsl-bdd-drt-build-"))
  try {
    const built = spawnSync(process.execPath, ["--experimental-strip-types", path.join(REPO_ROOT, "packages/cli/src/main.ts"), "drt", "--cases", "1", "--out", out], {
      encoding: "utf8",
      cwd: REPO_ROOT,
      maxBuffer: 64 * 1024 * 1024,
    })
    assert.equal(built.status, 0, `the corpus oracle did not build: ${built.stderr.slice(0, 2000)}`)
  } finally {
    rmSync(out, { recursive: true, force: true })
  }
}

function withProxy(): string {
  assert.ok(proxy !== undefined, "no oracle in front of the corpus oracle was given")
  return proxy
}

function givenProxy(mutation: string): void {
  const script = path.join(scratch(), "proxy.mjs")
  writeFileSync(script, PROXY)
  const exe = path.join(scratch(), `oracle-${mutation}`)
  // `--oracle` takes one executable path: a shell wrapper hands the proxy its arguments.
  const quote = (s: string): string => `'${s.replaceAll("'", "'\\''")}'`
  writeFileSync(exe, `#!/bin/sh\nexec ${quote(process.execPath)} ${quote(script)} ${quote(ORACLE)} ${quote(mutation)} ${quote(target())}\n`)
  chmodSync(exe, 0o755)
  proxy = exe
}

function assertConfirmedDivergence(kind: string): void {
  const r = report()
  assert.equal(r.verdict, "fail")
  assert.equal(r.totals.harness, 0, JSON.stringify(r.harness))
  const ds = r.divergences.filter((d) => d.key === target())
  assert.equal(ds.length, 1, JSON.stringify(r.divergences, null, 2))
  const d = ds[0]!
  assert.equal(d.kind, kind)
  assert.equal(d.status, "confirmed")
  assert.ok(d.minimal !== null, "the divergence was not shrunk")
  assert.notEqual(d.minimal.node, d.minimal.lean, JSON.stringify(d.minimal))
  const divs = JSON.parse(readFileSync(path.join(last().out, "divergences.json"), "utf8")) as { readonly divergences: readonly DivergenceRow[] }
  assert.deepEqual(divs.divergences, r.divergences)
  assert.ok(last().stdout.includes(`drt: DIVERGENCE ${target()} [${kind}] confirmed`), last().stdout)
  assert.ok(last().stdout.includes("drt: FAIL"), last().stdout)
}

export const drtSteps = defineSteps<World>(({ Given, When, Then }) => {
  Given("the corpus declaration {string}", function* (key: string) {
    reset()
    declaration = key
  })

  Given("an oracle that answers the result plus one for it", function* () {
    givenProxy("plus-one")
  })

  Given("an oracle that answers a model failure for it", function* () {
    givenProxy("fail")
  })

  Given("an oracle that answers a line that is not JSON for it", function* () {
    givenProxy("garbled")
  })

  When("drt runs it with {int} cases against the corpus oracle", function* (cases: number) {
    drt(["--only", target(), "--cases", String(cases)])
  })

  When("drt runs it again with {int} cases against the corpus oracle", function* (cases: number) {
    drt(["--only", target(), "--cases", String(cases)])
  })

  When("drt runs it with {int} cases against that oracle", function* (cases: number) {
    drt(["--only", target(), "--cases", String(cases), "--oracle", withProxy()])
  })

  When("drt runs it with {int} cases against that oracle, pinned to the first report", function* (cases: number) {
    const first = runs[0]
    assert.ok(first !== undefined && first.report !== null, "no first report to pin to")
    drt(["--only", target(), "--cases", String(cases), "--oracle", withProxy(), "--pin", path.join(first.out, "pr.json")])
  })

  When("the divergence's replay command runs against that oracle", function* () {
    const d = report().divergences.find((x) => x.key === target())
    assert.ok(d !== undefined, "no divergence to replay")
    const prefix = "pnpm ts-lean drt "
    assert.ok(d.replay.startsWith(prefix), d.replay)
    drt([...d.replay.slice(prefix.length).split(" "), "--oracle", withProxy()])
  })

  Then("the drt exit status is {int}", function* (expected: number) {
    const run = last()
    assert.equal(run.status, expected, `stdout: ${run.stdout.slice(0, 3000)} stderr: ${run.stderr.slice(0, 2000)}`)
  })

  Then("the drt report passes with {int} cases, {int} agreeing, {int} outside, {int} divergences and {int} harness failures", function* (cases: number, agree: number, outside: number, divergences: number, harness: number) {
    const r = report()
    assert.equal(r.verdict, "pass")
    const f = row()
    assert.deepEqual([f.cases, f.ok + f.throw, f.outOfModel, f.divergences, f.harness], [cases, agree, outside, divergences, harness], JSON.stringify(f))
    assert.deepEqual([r.totals.cases, r.totals.agree, r.totals.outOfModel, r.totals.divergences, r.totals.flaky, r.totals.harness], [cases, agree, outside, divergences, 0, harness], JSON.stringify(r.totals))
    assert.ok(last().stdout.includes(`drt: PASS: compared ${r.totals.compared} of ${r.totals.exported} extracted exported function${r.totals.exported === 1 ? "" : "s"} (seed ${r.seed})`), last().stdout)
  })

  Then("stdout says that nothing was compared", function* () {
    assert.equal(report().verdict, "nothing-compared")
    assert.ok(last().stdout.includes("drt: NOTHING COMPARED: 0 of 1 extracted exported function compared with Node"), last().stdout)
    assert.ok(!last().stdout.includes("PASS"), last().stdout)
  })

  Then("the drt report states its seed, {int} cases per function, the TSIR modules it tested and its blind spots", function* (cases: number) {
    const r = report()
    assert.equal(r.format, "tsl-drt-report/2")
    assert.equal(r.casesPerFunction, cases)
    assert.ok(Number.isSafeInteger(r.seed), String(r.seed))
    assert.ok(last().stdout.includes(`drt: profile pr, seed ${r.seed} (0x${r.seed.toString(16)}), ${cases} cases per function`), last().stdout)
    // The scope is the whole corpus, whatever `--only` selects: the module of the declaration is one of them.
    const module = target().slice("v:".length, target().indexOf("#"))
    assert.ok(r.modules.length > 1 && r.modules.some((m) => m.path === module && /^[0-9a-f]{16,}$/.test(m.tsirHash)), JSON.stringify(r.modules.slice(0, 3)))
    assert.ok(r.blindSpots.length > 0, "the report states no blind spot")
  })

  Then("the two drt reports are byte-identical", function* () {
    assert.equal(runs.length, 2)
    assert.ok(runs[0]!.bytes !== null && runs[1]!.bytes !== null, "a run wrote no report")
    assert.equal(runs[1]!.bytes, runs[0]!.bytes)
  })

  Then("the drt report fails with a confirmed {string} divergence of the declaration, with its minimal input and both answers", function* (kind: string) {
    assertConfirmedDivergence(kind)
  })

  Then("the divergence's replay command names the run seed, {int} cases and the declaration", function* (cases: number) {
    const r = report()
    const d = r.divergences.find((x) => x.key === target())!
    assert.equal(d.replay, `pnpm ts-lean drt --profile pr --seed ${r.seed} --cases ${cases} --only ${target()}`)
  })

  Then("the drt report counts {int} cases, {int} agreeing and {int} outside the model as {string}", function* (cases: number, agree: number, outside: number, reason: string) {
    const r = report()
    // Outside the model is never a pass and never a failure by itself: with nothing else, nothing was compared (T-P6-411).
    assert.equal(r.verdict, agree === 0 ? "nothing-compared" : "pass")
    const f = row()
    assert.deepEqual([f.cases, f.ok + f.throw, f.outOfModel, f.divergences, f.harness], [cases, agree, outside, 0, 0], JSON.stringify(f))
    assert.deepEqual(f.outside, { [reason]: outside })
  })

  Then("the drt report warns that the declaration has no agreeing case", function* () {
    // Not the out-of-model ratio warning, which a declaration with some agreeing cases can carry too.
    const w = report().warnings.filter((x) => x.startsWith(`${target()}: no case agreed`))
    assert.equal(w.length, 1, JSON.stringify(report().warnings))
    assert.ok(last().stdout.includes(`drt: warning: ${w[0]}`), last().stdout)
  })

  Then("the drt report warns that {int} % of the declaration's cases are outside the model", function* (percent: number) {
    const w = report().warnings.filter((x) => x.startsWith(`${target()}: ${percent} % of the cases are outside the model`))
    assert.equal(w.length, 1, JSON.stringify(report().warnings))
    assert.ok(last().stdout.includes(`drt: warning: ${w[0]}`), last().stdout)
  })

  Then("stdout names the outside drift of the declaration: {string} pinned {int}, now {int}", function* (reason: string, pinned: number, now: number) {
    const out = last().stdout
    assert.ok(out.includes(`drt: OUTSIDE DRIFT ${target()}: ${reason} pinned ${pinned}, now ${now}`), out)
    assert.ok(out.includes("drt: FAIL"), out)
  })

  Then("the drt report fails with {int} harness failures of the declaration, {int} agreeing and {int} divergences", function* (harness: number, agree: number, divergences: number) {
    const r = report()
    assert.equal(r.verdict, "fail")
    const f = row()
    assert.deepEqual([f.harness, f.ok + f.throw, f.divergences], [harness, agree, divergences], JSON.stringify(f))
    assert.ok(r.harness.some((h) => h.key === target()), JSON.stringify(r.harness))
    assert.ok(last().stdout.includes(`drt: HARNESS ${target()}`), last().stdout)
    assert.ok(last().stdout.includes("drt: FAIL"), last().stdout)
  })
})
