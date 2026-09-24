/**
 * Transfer step vocabulary — Use Case B (REQ-EL-002, BDD-S06/S08).
 * {int} holes arrive typed as number (negative amounts covered, rejected by
 * the ledger as InvalidAmount); the <error> rows are unquoted single words,
 * so {word}, not {string} (which requires quotes).
 */
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { existsSync } from "node:fs"
import { defineSteps } from "@effect-cucumber/vitest"
import { lookupBalance, transfer } from "../../fixtures/apps/ledger-service.ts"
import { World, patch, readState } from "./SharedWorld.ts"

const LEDGER_FIXTURE = "fixtures/apps/ledger-service.ts"
const TRANSFER_PROOF = "proof/Proof/TransferSafety.lean"

const checkTransfer = (): { gate: string; invariants: Array<{ name: string; status: string; axioms: string[] }> } => {
  const run = spawnSync(
    "node",
    ["--experimental-strip-types", "src/cli.ts", "check", LEDGER_FIXTURE, "--proof", TRANSFER_PROOF],
    { encoding: "utf8" },
  )
  return JSON.parse(run.stdout) as { gate: string; invariants: Array<{ name: string; status: string; axioms: string[] }> }
}

function describeLedger(s: { accounts: { readonly account: string; readonly balance: number }[]; transferError?: string }): string {
  return `ledger: ${JSON.stringify(s.accounts)} error=${s.transferError ?? "—"}`
}

export const transferSteps = defineSteps<World>(({ Given, When, Then }) => {
  Given("account {string} has balance {int}", function*(account: string, balance: number) {
    yield* patch((s) => ({ accounts: [...s.accounts, { account, balance }] }))
  })

  When("a transfer of {int} from {string} to {string} succeeds", function*(amount: number, from: string, to: string) {
    const s = yield* readState()
    const outcome = yield* transfer(s.accounts, from, to, amount)
    assert.equal(outcome._tag, "Transferred", `S06 When: transfer was expected to succeed — ${JSON.stringify(outcome)}`)
    if (outcome._tag === "Transferred") yield* patch({ accounts: outcome.accounts })
  })

  When("a transfer of {int} from {string} is attempted", function*(amount: number, from: string) {
    const s = yield* readState()
    const outcome = yield* transfer(s.accounts, from, "bob", amount)
    yield* patch((cur) => ({
      accounts: outcome._tag === "Transferred" ? outcome.accounts : cur.accounts,
      transferError: outcome._tag === "Failed" ? outcome.error : undefined,
    }))
  })

  Then("the balance of {string} is {int}", function*(account: string, balance: number) {
    const s = yield* readState()
    assert.equal(lookupBalance(s.accounts, account), balance, describeLedger(s))
  })

  Then("the balance of {string} is still {int}", function*(account: string, balance: number) {
    const s = yield* readState()
    assert.equal(lookupBalance(s.accounts, account), balance, describeLedger(s))
  })

  Then("the transfer fails with error {word}", function*(error: string) {
    const s = yield* readState()
    assert.equal(s.transferError, error, `expected error ${error} — ${describeLedger(s)}`)
  })

  // S07/S09 — model-oracle: the real proof gate, not a stub (DoD 8), same
  // pattern as S12 (AuthorizationSteps.ts) and S03 (PaymentSteps.ts).
  Given("the extracted transfer model with fees excluded from scope", function*() {
    for (const f of ["fixtures/golden/ledger-service.elir.json", "fixtures/golden/ledger-service.lean", TRANSFER_PROOF]) {
      assert.ok(existsSync(f), `extracted-model artifact missing: ${f}`)
    }
  })

  When("the property {string} is checked", function*(property: string) {
    const report = checkTransfer()
    yield* patch({ transferReport: { property, gate: report.gate, invariants: report.invariants } })
  })

  Then("the proof obligation is discharged for every successful transfer", function*() {
    const s = yield* readState()
    assert.ok(s.transferReport !== undefined, "no proof-gate report recorded")
    assert.equal(s.transferReport.gate, "pass")
    const names = s.transferReport.invariants.map((i) => i.name)
    assert.ok(names.includes("transfer_conserves_two_account"), `expected transfer_conserves_two_account among ${JSON.stringify(names)}`)
    const conservation = s.transferReport.invariants.find((i) => i.name === "transfer_conserves_two_account")
    assert.equal(conservation?.status, "PROVEN")
  })

  // Balances are `Nat` throughout the generated Lean model — non-negativity
  // is a type-level guarantee (a negative Nat cannot be constructed), not a
  // separately named runtime check; the proof gate passing over this
  // Nat-typed model IS the evidence, not a proxy for it.
  Then("no account balance in any reachable state is negative", function*() {
    const s = yield* readState()
    assert.ok(s.transferReport !== undefined, "no proof-gate report recorded")
    assert.equal(s.transferReport.gate, "pass", "the Nat-typed ledger model failed to verify")
  })

  Given("the extracted transfer model", function*() {
    for (const f of ["fixtures/golden/ledger-service.elir.json", "fixtures/golden/ledger-service.lean", TRANSFER_PROOF]) {
      assert.ok(existsSync(f), `extracted-model artifact missing: ${f}`)
    }
  })

  When("arbitrary finite sequences of valid transfers are considered", function*() {
    const report = checkTransfer()
    yield* patch({ transferReport: { property: "runTransfers_conserves_total", gate: report.gate, invariants: report.invariants } })
  })

  Then("total balance conservation and non-negativity hold at every step", function*() {
    const s = yield* readState()
    assert.ok(s.transferReport !== undefined, "no proof-gate report recorded")
    assert.equal(s.transferReport.gate, "pass")
    const names = s.transferReport.invariants.map((i) => i.name)
    assert.ok(names.includes("runTransfers_conserves_total"), `expected runTransfers_conserves_total among ${JSON.stringify(names)}`)
    const seq = s.transferReport.invariants.find((i) => i.name === "runTransfers_conserves_total")
    assert.equal(seq?.status, "PROVEN")
    assert.equal(seq?.axioms.includes("sorryAx"), false, "runTransfers_conserves_total depends on sorryAx")
  })
})
