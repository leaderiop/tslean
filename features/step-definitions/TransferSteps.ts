/**
 * Transfer step vocabulary — Use Case B (REQ-EL-002, BDD-S06/S08).
 * {int} holes arrive typed as number (negative amounts covered, rejected by
 * the ledger as InvalidAmount); the <error> rows are unquoted single words,
 * so {word}, not {string} (which requires quotes).
 */
import assert from "node:assert/strict"
import { defineSteps } from "@effect-cucumber/vitest"
import { lookupBalance, transfer } from "../../fixtures/apps/ledger-service.ts"
import { World, patch, readState } from "./SharedWorld.ts"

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
})
