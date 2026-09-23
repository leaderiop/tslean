/**
 * Reference implementation — Use Case B: financial transfer invariants (PRD §12).
 *
 * Extraction-corpus form (MOD-EL-001 v0): Effect.gen, if/else chains,
 * assoc-array accounts (single representation — the BDD world holds the
 * same shape), record outcomes via Effect.succeed, no Map, no exceptions.
 * A failed transfer carries the UNCHANGED accounts explicitly — the
 * no-state-change-on-failure invariant, represented structurally.
 *
 * Provenance: fixtures/README.md — owning scenarios BDD-S06, BDD-S08
 * (REQ-EL-002); born planned.
 */
import { Effect } from "effect"

export interface Account {
  readonly account: string
  readonly balance: number
}

export type Accounts = ReadonlyArray<Account>

export type TransferError = "InvalidAmount" | "InsufficientFunds"

export interface TransferOutcome {
  readonly _tag: "Transferred" | "Failed"
  /** The resulting state: unchanged on failure, updated on success. */
  readonly accounts: Accounts
  /** Set exactly when _tag is "Failed"; empty string on success. */
  readonly error: string
}

export const lookupBalance = (accounts: Accounts, account: string): number | undefined => {
  const hit = accounts.find((a) => a.account === account)
  if (hit === undefined) {
    return undefined
  }
  return hit.balance
}

export const creditAccount = (accounts: Accounts, account: string, amount: number): Accounts => {
  const hit = accounts.find((a) => a.account === account)
  if (hit === undefined) {
    return [...accounts, { account, balance: amount }]
  }
  return accounts.map((a) => (a.account === account ? { account: a.account, balance: a.balance + amount } : a))
}

export const transfer = (
  accounts: Accounts,
  from: string,
  to: string,
  amount: number,
): Effect.Effect<TransferOutcome> =>
  Effect.gen(function* () {
    if (amount <= 0) {
      return { _tag: "Failed", accounts, error: "InvalidAmount" }
    }
    const source = lookupBalance(accounts, from)
    if (source === undefined) {
      return { _tag: "Failed", accounts, error: "InsufficientFunds" }
    }
    if (source < amount) {
      return { _tag: "Failed", accounts, error: "InsufficientFunds" }
    }
    const debited = accounts.map((a) =>
      a.account === from ? { account: a.account, balance: a.balance - amount } : a,
    )
    const credited = creditAccount(debited, to, amount)
    return { _tag: "Transferred", accounts: credited, error: "" }
  })

