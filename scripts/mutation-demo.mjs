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
 * The mutation is applied to a COPY of the fixture under mkdtemp(tmpdir())
 * (scripts/lib/permission-key-copy.mjs), never to fixtures/apps/permission-key.ts
 * itself (T-TRK-08): the repository file is only read, so no concurrent reader
 * (the differential test, check-source-maps, run-check) can see mutated text and
 * a crash cannot leave the working tree corrupted. `restored` in the JSON means
 * "the repository fixture is byte-identical (sha256) before and after the run".
 * Only the captured evidence in .reports/pilot/ (or $MUTATION_DEMO_OUT) persists.
 *
 * Deterministic, regenerable: node scripts/mutation-demo.mjs
 */
import "./lib/handed-over.mjs"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { PERMISSION_KEY_DIFF_TEST, PERMISSION_KEY_FIXTURE, sha256Of, withMutatedPermissionKey } from "./lib/permission-key-copy.mjs"

const FIXTURE = PERMISSION_KEY_FIXTURE
const DIFF_TEST = PERMISSION_KEY_DIFF_TEST
const PROOF = "proof/Proof/PermissionKey.lean"
const OUT = process.env.MUTATION_DEMO_OUT ?? ".reports/pilot"
const stamp = () => new Date().toISOString()

const run = (cmd, args, cwd) => {
  const r = spawnSync(cmd, args, { encoding: "utf8", cwd })
  return { code: r.status ?? 1, stdout: r.stdout ?? "", stderr: r.stderr ?? "" }
}
const node = (args) => run("node", ["--experimental-strip-types", ...args])

const original = fs.readFileSync(FIXTURE, "utf8")
const shaBefore = sha256Of(FIXTURE)
const ORIGINAL_LINE = 'export const permissionKey = (p: Permission): string => `${p.resource}:${p.action}`'
const MUTATED_LINE =
  'export const permissionKey = (p: Permission): string => `${p.resource}${p.action.length > 6 ? "" : ":"}${p.action}`'
if (!original.includes(ORIGINAL_LINE)) {
  console.error("mutation-demo: fixture line to mutate not found verbatim — aborting")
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

  // ---------- mutate a COPY (never the repository file), then re-run both legs against it ----------
  // The copy lives in a scratch directory under the OS temp root that mirrors the repository, so the UNMODIFIED
  // differential test (relative imports) runs against it; the Lean gate gets the copy's path and the repository cwd.
  await withMutatedPermissionKey(() => mutated, async ({ root, fixturePath }) => {
    const diffAfter = run("npx", ["vitest", "run", DIFF_TEST], root)
    result.afterMutation.differential = {
      ok: diffAfter.code === 0,
      verdict: diffAfter.code === 0 ? "GREEN — ordinary example testing does not catch the mutation" : "unexpectedly failed",
      tail: diffAfter.stdout.split("\n").filter((l) => l.trim() !== "").slice(-12),
    }

    const checkAfter = node(["src/cli.ts", "check", fixturePath, "--proof", PROOF])
    let checkReport = {}
    try { checkReport = JSON.parse(checkAfter.stdout) } catch { /* raw stdout kept below */ }
    const remapped = checkAfter.stderr.replaceAll(fixturePath, FIXTURE).split("\n").filter((l) => l.trim() !== "")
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
      // the report names the scratch copy; record the repository path it stands for (the output stays path-stable)
      rawStdout: checkAfter.code === 0 ? undefined : checkAfter.stdout.replaceAll(fixturePath, FIXTURE),
    }

    // ---------- concrete counterexample: import the mutated module live ----------
    const mod = await import(fixturePath + `?mutation-demo=${Date.now()}`)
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
  })
} finally {
  result.fixtureSha256 = { before: shaBefore, after: sha256Of(FIXTURE) }
  result.restored = result.fixtureSha256.before === result.fixtureSha256.after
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
