/**
 * §93.9 pilot — mutation-adequacy demonstration: "at least one meaningful
 * invariant demonstrated to be stronger than ordinary example testing."
 *
 * Mutates fixtures/apps/permission-key.ts in place with a real bug shape
 * (a length-conditional separator drop — the kind of legacy fixed-width/
 * truncation bug that produces silent key collisions), then, against the
 * SAME mutated file:
 *
 *   1. re-runs the differential test (tests/differential/permission-key.
 *      differential.test.ts) — its fixed 3x3 grid never exercises a segment
 *      long enough to trip the mutation, so it stays GREEN.
 *   2. re-runs the Lean gate (`effect-lean check` against
 *      proof/Proof/PermissionKey.lean) — permission_key_injective is a
 *      universally-quantified claim over EVERY colon-free segment, so it
 *      goes UNPROVEN/block without any test row needing to exist for it.
 *   3. computes a concrete counterexample pair by importing the mutated
 *      module directly — a witness that the grid's finite sampling cannot
 *      see but the proof's universal claim is answerable for.
 *
 * The fixture is always restored (try/finally) — this script leaves no
 * mutation behind; only the captured evidence in .reports/pilot/ persists.
 *
 * Deterministic, regenerable: node scripts/mutation-demo.mjs
 */
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"

const FIXTURE = "fixtures/apps/permission-key.ts"
const DIFF_TEST = "tests/differential/permission-key.differential.test.ts"
const PROOF = "proof/Proof/PermissionKey.lean"
const OUT = ".reports/pilot"
const stamp = () => new Date().toISOString()

const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { encoding: "utf8" })
  return { code: r.status ?? 1, stdout: r.stdout ?? "", stderr: r.stderr ?? "" }
}
const node = (args) => run("node", ["--experimental-strip-types", ...args])

const original = fs.readFileSync(FIXTURE, "utf8")
const ORIGINAL_LINE = 'export const permissionKey = (p: Permission): string => `${p.resource}:${p.action}`'
const MUTATED_LINE =
  'export const permissionKey = (p: Permission): string => `${p.resource}${p.action.length > 6 ? "" : ":"}${p.action}`'
if (!original.includes(ORIGINAL_LINE)) {
  console.error("mutation-demo: fixture line to mutate not found verbatim — aborting without touching the file")
  process.exit(1)
}
const mutated = original.replace(ORIGINAL_LINE, MUTATED_LINE)

const result = { generatedAt: stamp(), fixture: FIXTURE, proof: PROOF, mutation: {}, baseline: {}, afterMutation: {}, witness: {}, restored: false }
result.mutation = {
  description:
    "Length-conditional separator drop: the ':' separator is omitted whenever the action segment exceeds 6 characters — a legacy fixed-width/truncation-style bug shape. The differential grid's actions (read/write/delete, 4-6 chars) never trip the threshold, so the mutated function is byte-identical to the original on every grid row.",
  originalLine: ORIGINAL_LINE,
  mutatedLine: MUTATED_LINE,
}

try {
  // ---------- baseline: unmutated fixture, both legs green ----------
  const baseDiff = run("npx", ["vitest", "run", DIFF_TEST])
  const baseCheck = node(["src/cli.ts", "check", FIXTURE, "--proof", PROOF])
  let baseReport = {}
  try { baseReport = JSON.parse(baseCheck.stdout) } catch { /* captured raw below */ }
  result.baseline = {
    differential: { ok: baseDiff.code === 0, tail: baseDiff.stdout.split("\n").filter((l) => l.trim() !== "").slice(-8) },
    check: { ok: baseCheck.code === 0, gate: baseReport.gate ?? "error", status: baseReport.status ?? "error" },
  }

  // ---------- mutate, then re-run both legs ----------
  fs.writeFileSync(FIXTURE, mutated)

  const diffAfter = run("npx", ["vitest", "run", DIFF_TEST])
  result.afterMutation.differential = {
    ok: diffAfter.code === 0,
    verdict: diffAfter.code === 0 ? "GREEN — ordinary example testing does not catch the mutation" : "unexpectedly failed",
    tail: diffAfter.stdout.split("\n").filter((l) => l.trim() !== "").slice(-12),
  }

  const checkAfter = node(["src/cli.ts", "check", FIXTURE, "--proof", PROOF])
  let checkReport = {}
  try { checkReport = JSON.parse(checkAfter.stdout) } catch { /* raw stdout kept below */ }
  const remapped = checkAfter.stderr.split("\n").filter((l) => l.trim() !== "")
  result.afterMutation.check = {
    exitCode: checkAfter.code,
    gate: checkReport.gate ?? "error",
    status: checkReport.status ?? "error",
    invariants: checkReport.invariants ?? [],
    verdict:
      checkReport.gate === "block"
        ? "RED — the Lean gate catches the mutation with no dedicated test row"
        : "unexpectedly passed",
    remappedDiagnostics: remapped.slice(0, 20),
    rawStdout: checkAfter.code === 0 ? undefined : checkAfter.stdout,
  }

  // ---------- concrete counterexample: import the mutated module live ----------
  const mod = await import(path.resolve(FIXTURE) + `?mutation-demo=${Date.now()}`)
  const RESOURCES = ["doc", "user", "audit-log"]
  const ACTIONS = ["read", "write", "delete"]
  const gridPreserved = RESOURCES.every((r) =>
    ACTIONS.every((a) => mod.permissionKey({ resource: r, action: a }) === `${r}:${a}`),
  )
  const p1 = { resource: "docs", action: "deletion" }
  const p2 = { resource: "doc", action: "sdeletion" }
  const k1 = mod.permissionKey(p1)
  const k2 = mod.permissionKey(p2)
  result.witness = {
    gridPreserved,
    gridNote: "every (resource, action) pair from the differential grid still maps to the unmutated ':'-joined key",
    p1,
    p2,
    key1: k1,
    key2: k2,
    distinctInputs: JSON.stringify(p1) !== JSON.stringify(p2),
    collidingKeys: k1 === k2,
    verdict:
      k1 === k2 && JSON.stringify(p1) !== JSON.stringify(p2)
        ? "COLLISION: two distinct colon-free permissions produce the same lookup key — exactly what permission_key_injective claims cannot happen"
        : "no collision found (unexpected)",
  }
} finally {
  fs.writeFileSync(FIXTURE, original)
  result.restored = fs.readFileSync(FIXTURE, "utf8") === original
}

fs.mkdirSync(OUT, { recursive: true })
fs.writeFileSync(path.join(OUT, "mutation-demo.json"), JSON.stringify(result, null, 2) + "\n")

const ok =
  result.restored &&
  result.baseline.differential.ok &&
  result.baseline.check.ok &&
  result.afterMutation.differential.ok &&
  result.afterMutation.check.gate === "block" &&
  result.witness.collidingKeys

console.log(
  `mutation-demo: restored=${result.restored} | baseline green | after-mutation differential=${result.afterMutation.differential.ok ? "GREEN" : "RED"} check-gate=${result.afterMutation.check.gate} | witness collision=${result.witness.collidingKeys} | ${ok ? "§93.9 DEMONSTRATED" : "DEMONSTRATION INCOMPLETE — see mutation-demo.json"}`,
)
if (!ok) process.exit(1)
