/**
 * Authorization step vocabulary — Use Case C (REQ-EL-003, BDD-S10..S13).
 * The world holds explicit (user, permission) grant pairs — the auth app's
 * own shape. Roles translate to grants at the step boundary (the corpus app
 * is role-free by design: grants are the extracted model's single
 * representation). The E channel is folded at the step site via Effect.exit
 * so a denial asserts on data instead of failing the step. S12's model-oracle
 * steps invoke the real proof gate (`effect-lean check` + the axiom-audited
 * report) — the scenario is a live witness of DoD 8, not a stub.
 */
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { existsSync } from "node:fs"
import { defineSteps } from "@effect-cucumber/vitest"
import { Effect, Exit } from "effect"
import { authorize } from "../../fixtures/apps/authorization-service.ts"
import { patch, readState, World } from "./SharedWorld.ts"

/** Role → permissions the pilot scenarios exercise (BDD-S10 Examples rows). */
const ROLE_PERMISSIONS: Record<string, readonly string[]> = {
  admin: ["refund", "adjust", "export"],
  support: ["refund"],
  viewer: [],
  unassigned: [],
}

const attempt = function*(user: string, permission: string) {
  const s = yield* readState()
  const exit = yield* Effect.exit(authorize(s.grants, user, permission))
  if (Exit.isSuccess(exit)) {
    yield* patch({ authOutcome: "success", authError: undefined, executed: [...s.executed, permission] })
  } else {
    yield* patch({ authOutcome: "denied", authError: "AuthorizationDenied" })
  }
}

export const authorizationSteps = defineSteps<World>(({ Given, When, Then }) => {
  const grantRole = function*(user: string, roleRaw: string) {
    // The {} parameter binds S11's quoted "viewer" verbatim; S10's table cell
    // binds bare. Normalize to the bare role.
    const role = roleRaw.replace(/^"(.*)"$/, "$1")
    const perms = ROLE_PERMISSIONS[role]
    assert.ok(perms !== undefined, `unknown role ${role}`)
    yield* patch((s) => ({
      grants: [...s.grants, ...perms.map((permission) => ({ user, permission }))],
    }))
  }
  // S10 binds the role from a bare Examples-table cell; S11 quotes it inline.
  Given("user {string} holds role {}", grantRole)

  Given("user {string} held permission P and it was revoked", function*(user: string) {
    yield* patch((s) => ({
      grants: s.grants.filter((g) => g.user !== user),
    }))
  })

  When("{string} attempts operation {string}", attempt)

  // "The same operation" — the canonical corpus operation the user previously
  // held; the revoked world has none of the user's grants left.
  When("{string} attempts the same operation again", function*(user: string) {
    yield* attempt(user, "refund")
  })

  Given("the extracted model of roles, permissions, and operations", function*() {
    for (const f of [
      "fixtures/golden/authorization-service.elir.json",
      "fixtures/golden/authorization-service.lean",
      "proof/Proof/AuthorizationSafety.lean",
    ]) {
      assert.ok(existsSync(f), `extracted-model artifact missing: ${f}`)
    }
  })

  When("the implication {string} is checked", function*(implication: string) {
    const run = spawnSync(
      "node",
      ["--experimental-strip-types", "src/cli.ts", "check", "fixtures/apps/authorization-service.ts", "--proof", "proof/Proof/AuthorizationSafety.lean"],
      { encoding: "utf8" },
    )
    assert.equal(run.status, 0, `proof gate failed: ${run.stderr.slice(0, 400)}`)
    const report = JSON.parse(run.stdout) as { gate: string; invariants: Array<{ name: string; status: string; axioms: string[] }> }
    yield* patch({ authReport: { implication, gate: report.gate, invariants: report.invariants } })
  })

  Then("the outcome is {word}", function*(outcome: string) {
    const s = yield* readState()
    assert.equal(s.authOutcome, outcome, `expected outcome ${outcome}, grants=${JSON.stringify(s.grants)}`)
  })

  Then("the failure type is {string}", function*(error: string) {
    const s = yield* readState()
    assert.equal(s.authError, error)
  })

  Then("no side effect of {string} is recorded", function*(permission: string) {
    const s = yield* readState()
    assert.equal(s.executed.includes(permission), false, `executed=${JSON.stringify(s.executed)}`)
  })

  Then("the model records no successful execution", function*() {
    const s = yield* readState()
    assert.equal(s.executed.length, 0, `executed=${JSON.stringify(s.executed)}`)
  })

  Then("the proof obligation is discharged over the complete reachable state space", function*() {
    const s = yield* readState()
    assert.ok(s.authReport !== undefined, "no proof-gate report recorded")
    assert.equal(s.authReport.gate, "pass")
    assert.ok(s.authReport.invariants.length >= 3, `expected the authorization theorems, got ${JSON.stringify(s.authReport.invariants.map((i) => i.name))}`)
    for (const inv of s.authReport.invariants) {
      assert.equal(inv.status, "PROVEN", `invariant ${inv.name}: ${inv.status}`)
      assert.equal(inv.axioms.includes("sorryAx"), false, `invariant ${inv.name} depends on sorryAx`)
    }
  })
})
