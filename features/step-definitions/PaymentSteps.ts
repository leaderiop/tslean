/**
 * Payment step vocabulary — Use Case A (REQ-EL-001, BDD-S01/S02).
 * Cucumber-expression grammar per @effect-cucumber: bare integers are
 * {int} (typed number), quoted tokens are {string}; the S02 event rows are
 * unquoted multi-word text, so they register as literal patterns.
 */
import assert from "node:assert/strict"
import { defineSteps } from "@effect-cucumber/vitest"
import * as Effect from "effect/Effect"
import { processPayment, withStoredReceipt } from "../../fixtures/apps/payment-service.ts"
import { World, patch, readState } from "./SharedWorld.ts"

function describePayment(s: {
  paymentId?: string
  receipt?: string
  payment: { charges: ReadonlyArray<{ paymentId: string; receipt: string }>; payments: ReadonlyArray<{ paymentId: string; receipt: string }> }
}): string {
  return `payment state: id=${s.paymentId ?? "—"} receipt=${s.receipt ?? "—"} charges=${JSON.stringify(s.payment.charges)} stored=${JSON.stringify(s.payment.payments)}`
}

const runWorkflow = Effect.fn("features.runWorkflow")(function*() {
  const s = yield* readState()
  assert.ok(s.paymentId !== undefined, "no payment ID was given")
  if (s.paymentId === undefined) return
  const outcome = yield* processPayment(s.payment, s.paymentId)
  yield* patch({ payment: outcome.state, receipt: outcome.receipt })
})

export const paymentSteps = defineSteps<World>(({ Given, When, Then }) => {
  Given("an Effect payment workflow for payment {string}", function*(paymentId: string) {
    yield* patch({ paymentId })
  })

  Given("no stored payment record for {string}", function*(paymentId: string) {
    yield* patch((s) => ({
      payment: { ...s.payment, payments: s.payment.payments.filter((p) => p.paymentId !== paymentId) },
    }))
  })

  Given("payment {string} already has receipt {string} stored", function*(paymentId: string, receipt: string) {
    yield* patch((s) => ({
      paymentId,
      payment: withStoredReceipt(s.payment, paymentId, receipt),
      chargesAtGiven: s.payment.charges.length,
    }))
  })

  When("the payment workflow completes", function*() {
    yield* runWorkflow()
  })

  // S02's event rows substitute unquoted multi-word text, which no cucumber
  // expression hole matches — the rows are fixed by the feature file, so
  // each gets its literal pattern. The invariant under test is that NONE of
  // the three retry shapes charges again.
  When("the payment workflow runs again after a duplicate submission", function*() {
    yield* runWorkflow()
  })

  When("the payment workflow runs again after a process restart", function*() {
    yield* runWorkflow()
  })

  When("the payment workflow runs again after a slow network retry", function*() {
    yield* runWorkflow()
  })

  Then("the gateway issued exactly {int} successful charge for {string}", function*(count: number, paymentId: string) {
    const s = yield* readState()
    const issued = s.payment.charges.filter((c) => c.paymentId === paymentId).length
    assert.equal(issued, count, describePayment(s))
  })

  Then("the gateway issued {int} additional charges for {string}", function*(count: number, _paymentId: string) {
    const s = yield* readState()
    const additional = s.payment.charges.length - s.chargesAtGiven
    assert.equal(additional, count, describePayment(s))
  })

  Then("the stored receipt is the gateway receipt", function*() {
    const s = yield* readState()
    const record = s.paymentId === undefined ? undefined : s.payment.payments.find((p) => p.paymentId === s.paymentId)
    const lastCharge = s.payment.charges.at(-1)
    assert.ok(record !== undefined && lastCharge !== undefined, describePayment(s))
    assert.equal(record.receipt, lastCharge.receipt, describePayment(s))
  })

  Then("the workflow returns receipt {string}", function*(receipt: string) {
    const s = yield* readState()
    assert.equal(s.receipt, receipt, describePayment(s))
  })
})
