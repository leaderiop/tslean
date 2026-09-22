/**
 * Reference implementation — Use Case B: financial transfer invariants (PRD §12).
 *
 * Typed errors as values (never thrown): `InvalidAmount` for non-positive
 * amounts, `InsufficientFunds` when the source balance is short. A failed
 * transfer leaves every balance untouched — the no-state-change-on-failure
 * invariant the BDD scenarios assert.
 *
 * Provenance: fixtures/README.md — owning scenarios BDD-S06, BDD-S08
 * (REQ-EL-002); born planned.
 */
import { Effect } from "effect"

export type TransferError = {
  readonly _tag: "InvalidAmount"
} | {
  readonly _tag: "InsufficientFunds"
}

export type TransferOutcome =
  | { readonly _tag: "Transferred"; readonly accounts: ReadonlyMap<string, number> }
  | { readonly _tag: "Failed"; readonly error: TransferError }

export const transfer = (
  accounts: ReadonlyMap<string, number>,
  from: string,
  to: string,
  amount: number,
): Effect.Effect<TransferOutcome> =>
  Effect.sync(() => {
    if (!Number.isInteger(amount) || amount <= 0) {
      return { _tag: "Failed", error: { _tag: "InvalidAmount" } } as const
    }
    const source = accounts.get(from)
    if (source === undefined || source < amount) {
      return { _tag: "Failed", error: { _tag: "InsufficientFunds" } } as const
    }
    const next = new Map(accounts)
    next.set(from, source - amount)
    next.set(to, (next.get(to) ?? 0) + amount)
    return { _tag: "Transferred", accounts: next } as const
  })
