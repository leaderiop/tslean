/**
 * Payment step vocabulary — Use Case A (REQ-EL-001, BDD-S01/S02).
 * Cucumber-expression grammar per @effect-cucumber: bare integers are
 * {int} (typed number), quoted tokens are {string}; the S02 event rows are
 * unquoted multi-word text, so they register as literal patterns.
 */
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { defineSteps } from "@effect-cucumber/vitest"
import * as Effect from "effect/Effect"
import { processPayment, withStoredReceipt } from "../../fixtures/apps/payment-service.ts"
import { World, patch, readState } from "./SharedWorld.ts"

const PAYMENT_FIXTURE = "fixtures/apps/payment-service.ts"
const PAYMENT_PROOF = "proof/Proof/PaymentIdempotency.lean"

const checkPayment = (fixture: string = PAYMENT_FIXTURE): { gate: string; invariants: Array<{ name: string; status: string; axioms: string[] }> } => {
  const run = spawnSync(
    "node",
    ["--experimental-strip-types", "src/cli.ts", "check", fixture, "--proof", PAYMENT_PROOF],
    { encoding: "utf8" },
  )
  return JSON.parse(run.stdout) as { gate: string; invariants: Array<{ name: string; status: string; axioms: string[] }> }
}

/** S04's mutation: the charge (`nextState`, `receipt`) is built BEFORE the
 * lookup (`findReceipt`) runs, and every branch reports `chargesIssued: 1`
 * — "gateway.charge issued before db.findPayment," breaking
 * `no_additional_charge_on_stored_key`'s `chargesIssued = 0` requirement
 * whenever a receipt already existed. */
const ORIGINAL_PROCESS_PAYMENT = `  Effect.gen(function* () {
    const existing = findReceipt(state, paymentId)
    if (existing !== undefined) {
      return { _tag: "Stored", state, receipt: existing, chargesIssued: 0 }
    }
    const receipt = makeReceipt(state.charges.length + 1)
    const nextState: PaymentState = {
      charges: [...state.charges, { paymentId, receipt }],
      payments: [...state.payments, { paymentId, receipt }],
    }
    return { _tag: "Charged", state: nextState, receipt, chargesIssued: 1 }
  })`
const CHARGE_BEFORE_LOOKUP = `  Effect.gen(function* () {
    const receipt = makeReceipt(state.charges.length + 1)
    const nextState: PaymentState = {
      charges: [...state.charges, { paymentId, receipt }],
      payments: [...state.payments, { paymentId, receipt }],
    }
    const existing = findReceipt(state, paymentId)
    if (existing !== undefined) {
      return { _tag: "Stored", state: nextState, receipt: existing, chargesIssued: 1 }
    }
    return { _tag: "Charged", state: nextState, receipt, chargesIssued: 1 }
  })`

/** S05's mutation: a purely mechanical rename, `existing` → `existingReceipt`
 * — semantics-preserving, no proof-visible change. */
const RENAMED_LOCAL = ORIGINAL_PROCESS_PAYMENT.replaceAll("existing", "existingReceipt")

/** Runs `run` against a COPY of the payment fixture rewritten by `mutate`, in a fresh scratch directory under
 * the OS temp root that is removed afterwards, whether `run` returns or throws (S04/S05's shared mutate ->
 * check shape; the live-witness counterpart of scripts/mutation-demo.mjs). The repository fixture is only
 * ever read: `packages/translate/test/sourcemap.test.ts` reads the same file as its TypeScript source, so an
 * in-place rewrite (even restored in `finally`) is a race with every concurrent reader, and a crash between
 * mutate and restore would leave the working tree corrupted (T-TRK-07).
 *
 * `mutatedPath` is outside the repository. The CLI's `check` extracts a single file (it resolves the `effect`
 * package from the working directory, not from the file), so the copy alone suffices for it; the scratch
 * directory also carries a `node_modules` symlink to the repository's, so a module that imports the copy
 * (S04's witness script) resolves `effect` exactly as the original does. */
export function withMutatedFixture<A>(mutate: (original: string) => string, run: (mutatedPath: string) => A): A {
  const original = readFileSync(PAYMENT_FIXTURE, "utf8")
  assert.ok(original.includes(ORIGINAL_PROCESS_PAYMENT), "processPayment's known-good text was not found verbatim — aborting without touching the file")
  const scratch = mkdtempSync(path.join(tmpdir(), "tsl-bdd-payment-"))
  try {
    symlinkSync(path.resolve("node_modules"), path.join(scratch, "node_modules"), "dir")
    const mutatedPath = path.join(scratch, path.basename(PAYMENT_FIXTURE))
    writeFileSync(mutatedPath, mutate(original))
    return run(mutatedPath)
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}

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

  // S03 — model-oracle: the real proof gate, not a stub (DoD 8).
  Given("the extracted Lean model of the payment workflow", function*() {
    for (const f of ["fixtures/golden/payment-service.elir.json", "fixtures/golden/payment-service.lean", PAYMENT_PROOF]) {
      assert.ok(existsSync(f), `extracted-model artifact missing: ${f}`)
    }
  })

  When("the invariant {string} is checked", function*(implication: string) {
    const report = checkPayment()
    yield* patch({ paymentReport: { implication, gate: report.gate, invariants: report.invariants } })
  })

  Then("the proof obligation is discharged for every execution path", function*() {
    const s = yield* readState()
    assert.ok(s.paymentReport !== undefined, "no proof-gate report recorded")
    assert.equal(s.paymentReport.gate, "pass")
  })

  Then("the verification report records PaymentIdempotency as PROVEN", function*() {
    const s = yield* readState()
    assert.ok(s.paymentReport !== undefined, "no proof-gate report recorded")
    assert.ok(s.paymentReport.invariants.length >= 1, "expected at least one payment-idempotency theorem")
    for (const inv of s.paymentReport.invariants) {
      assert.equal(inv.status, "PROVEN", `invariant ${inv.name}: ${inv.status}`)
      assert.equal(inv.axioms.includes("sorryAx"), false, `invariant ${inv.name} depends on sorryAx`)
    }
  })

  // S04 — mutation-adequacy demonstration: this is the same class of claim
  // scripts/mutation-demo.mjs makes for permission_key_injective, here as a
  // live scenario for PaymentIdempotency's own theorem.
  Given("the payment workflow with {string} issued before {string}", function*(chargeCall: string, lookupCall: string) {
    yield* patch({
      paymentMutation: {
        description: `${chargeCall} issued before ${lookupCall}`,
        baselineGate: "",
        afterGate: "",
        counterexample: { paymentId: "", chargesForId: 0 },
      },
    })
  })

  When("the verifier checks the idempotency invariant", function*() {
    const baseline = checkPayment()
    const paymentId = "P-witness"
    const { afterGate, chargesForId } = withMutatedFixture(
      (original) => original.replace(ORIGINAL_PROCESS_PAYMENT, CHARGE_BEFORE_LOOKUP),
      (mutatedPath) => {
        const after = checkPayment(mutatedPath)
        const witnessScript = [
          `import { processPayment, initialPaymentState } from ${JSON.stringify(mutatedPath)}`,
          `import { Effect } from "effect"`,
          `const id = ${JSON.stringify(paymentId)}`,
          `const r1 = Effect.runSync(processPayment(initialPaymentState, id))`,
          `const r2 = Effect.runSync(processPayment(r1.state, id))`,
          `console.log(JSON.stringify({ chargesForId: r2.state.charges.filter((c) => c.paymentId === id).length }))`,
        ].join("\n")
        const witnessRun = spawnSync("node", ["--experimental-strip-types", "-e", witnessScript], { encoding: "utf8" })
        assert.equal(witnessRun.status, 0, `witness script failed: ${witnessRun.stderr.slice(0, 400)}`)
        const witness = JSON.parse(witnessRun.stdout) as { chargesForId: number }
        return { afterGate: after.gate, chargesForId: witness.chargesForId }
      },
    )
    yield* patch((s) => ({
      paymentMutation: {
        description: s.paymentMutation?.description ?? "",
        baselineGate: baseline.gate,
        afterGate,
        counterexample: { paymentId, chargesForId },
      },
    }))
  })

  Then("the verdict is UNPROVEN with a counterexample showing two successful charges", function*() {
    const s = yield* readState()
    assert.ok(s.paymentMutation !== undefined, "no mutation report recorded")
    assert.equal(s.paymentMutation.afterGate, "block", `expected the mutated model to block, got ${s.paymentMutation.afterGate}`)
    assert.equal(s.paymentMutation.counterexample.chargesForId, 2, `expected 2 charges for the same payment ID, got ${JSON.stringify(s.paymentMutation.counterexample)}`)
  })

  Then("the proof status of PaymentIdempotency changes from PROVEN to UNPROVEN", function*() {
    const s = yield* readState()
    assert.ok(s.paymentMutation !== undefined, "no mutation report recorded")
    assert.equal(s.paymentMutation.baselineGate, "pass", "baseline (unmutated) fixture was expected to verify PROVEN")
    assert.equal(s.paymentMutation.afterGate, "block", "mutated fixture was expected to verify UNPROVEN")
  })

  // S05 — a harmless refactor keeps the same theorem provable without
  // touching the proof file: the regenerated model changes, the proof does not.
  Given("a proven payment workflow", function*() {
    const report = checkPayment()
    assert.equal(report.gate, "pass", "baseline payment workflow was expected to verify PROVEN before the refactor")
  })

  When("a developer renames a local variable and re-extracts", function*() {
    const after = withMutatedFixture(
      (original) => original.replace(ORIGINAL_PROCESS_PAYMENT, RENAMED_LOCAL),
      (mutatedPath) => checkPayment(mutatedPath),
    )
    yield* patch({ paymentRefactor: { beforeGate: "pass", afterGate: after.gate, invariants: after.invariants.map((i) => ({ name: i.name, status: i.status })) } })
  })

  Then("the regenerated model verifies without proof edits", function*() {
    const s = yield* readState()
    assert.ok(s.paymentRefactor !== undefined, "no refactor report recorded")
    assert.equal(s.paymentRefactor.afterGate, "pass", "the renamed fixture was expected to verify against the SAME, unedited proof file")
  })

  Then("PaymentIdempotency remains PROVEN", function*() {
    const s = yield* readState()
    assert.ok(s.paymentRefactor !== undefined, "no refactor report recorded")
    assert.ok(s.paymentRefactor.invariants.length >= 1, "expected at least one payment-idempotency theorem")
    for (const inv of s.paymentRefactor.invariants) {
      assert.equal(inv.status, "PROVEN", `invariant ${inv.name}: ${inv.status}`)
    }
  })
})
