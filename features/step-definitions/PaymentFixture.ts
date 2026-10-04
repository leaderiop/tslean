/**
 * The payment fixture and its mutate -> check seam, shared by S04/S05 (PaymentSteps.ts, which re-exports
 * `withMutatedFixture`) and the T-TRK-07 purity pin (tests/test-tree-purity.test.ts). Deliberately free of any
 * child-process API: the pin imports this module, and a test that reaches one must be classified `spawning`
 * (tests/vitest-projects.test.ts rule (d)); the pin only needs the file-system seam.
 */
import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

export const PAYMENT_FIXTURE = "fixtures/apps/payment-service.ts"

export const ORIGINAL_PROCESS_PAYMENT = `  Effect.gen(function* () {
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
