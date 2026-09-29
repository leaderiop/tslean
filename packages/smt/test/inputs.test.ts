import { describe, expect, it } from "vitest"
import { enumerateInputs, type InputChannel, type InputSpec } from "../src/inputs.ts"

/** The EV-16 shape: `transfer(accounts, from, to, amount)` with the tight
 * precondition "amount > 1000, the source account exists and holds at
 * least `amount`, and the account names are pairwise distinct". The
 * channels are the flattened scalars — three one-letter account names, two
 * selector letters, three balances and the amount — so the model readback
 * and the blocking clauses stay exact-Int. */
interface TransferInput {
  readonly accounts: readonly { readonly account: string; readonly balance: number }[]
  readonly from: string
  readonly to: string
  readonly amount: number
}

/** T-M0-21: the enumerator stops at `count`, at unsat, or when the
 * wall-clock `timeMs` budget (default 2000 ms, also Z3's `:timeout`) is
 * spent. Under CPU contention the budget can bind before `count` inputs
 * exist, which made "5 inputs" flake as 4. Every count-based test therefore
 * passes a budget that never binds; `count` (deterministic) is the only
 * bound, so the result no longer depends on machine speed. */
const NEVER_BINDS_MS = 600_000

const NAME_MIN = 97 // "a"
const NAME_MAX = 102 // "f" — a 6-letter alphabet so collisions are likely
const BALANCE_MAX = 2000
const AMOUNT_MAX = 1500

const letter = (name: string): InputChannel => ({ name, min: NAME_MIN, max: NAME_MAX })

const transferSpec: InputSpec<TransferInput> = {
  channels: [
    letter("n0"), letter("n1"), letter("n2"), // account name codes
    letter("fromN"),
    letter("toN"),
    { name: "b0", min: 0, max: BALANCE_MAX },
    { name: "b1", min: 0, max: BALANCE_MAX },
    { name: "b2", min: 0, max: BALANCE_MAX },
    { name: "amount", min: 1, max: AMOUNT_MAX },
  ],
  constraints: [
    // The account names are pairwise distinct, and the selector letters
    // name accounts: the source-or clause pins fromN to an account, and
    // from and to differ.
    "(assert (distinct n0 n1 n2))",
    "(assert (not (= fromN toN)))",
    // The source account exists and covers the amount.
    // The target account exists too.
    "(assert (or (= toN n0) (= toN n1) (= toN n2)))",
    // The source account exists and covers the amount.
    "(assert (or (and (= fromN n0) (>= b0 amount)) (and (= fromN n1) (>= b1 amount)) (and (= fromN n2) (>= b2 amount))))",
    "(assert (> amount 1000))",
  ],
  reify: (v) => ({
    accounts: [
      { account: String.fromCharCode(v.get("n0")!), balance: v.get("b0")! },
      { account: String.fromCharCode(v.get("n1")!), balance: v.get("b1")! },
      { account: String.fromCharCode(v.get("n2")!), balance: v.get("b2")! },
    ],
    from: String.fromCharCode(v.get("fromN")!),
    to: String.fromCharCode(v.get("toN")!),
    amount: v.get("amount")!,
  }),
}

/** The domain-level precondition, checked in TypeScript — the mirror of
 * the SMT constraints, used to validate every enumerated input. */
function satisfiesPrecondition(input: TransferInput): boolean {
  if (input.amount <= 1000) return false
  const names = new Set(input.accounts.map((a) => a.account))
  if (names.size !== input.accounts.length) return false
  if (names.has(input.from) === false || names.has(input.to) === false) return false
  if (input.from === input.to) return false
  const source = input.accounts.find((a) => a.account === input.from)
  return source !== undefined && source.balance >= input.amount
}

describe("enumerateInputs", () => {
  it("yields distinct inputs that satisfy the precondition", async () => {
    const inputs = await enumerateInputs(transferSpec, { count: 5, timeMs: NEVER_BINDS_MS })
    expect(inputs.length).toBe(5)
    const keys = new Set(inputs.map((i) => JSON.stringify(i)))
    expect(keys.size).toBe(5)
    for (const input of inputs) expect(satisfiesPrecondition(input)).toBe(true)
  }, 30000)

  // Measured 2.9 s wall (two Z3 enumerations) at load ~95; explicit budget.
  it("is deterministic: two runs produce identical inputs", async () => {
    const first = await enumerateInputs(transferSpec, { count: 5, timeMs: NEVER_BINDS_MS })
    const second = await enumerateInputs(transferSpec, { count: 5, timeMs: NEVER_BINDS_MS })
    expect(JSON.stringify(first)).toBe(JSON.stringify(second))
  }, 30000)

  it("stops at unsat: an empty feasible box yields no inputs", async () => {
    const impossible: InputSpec<{ readonly x: number }> = {
      channels: [{ name: "x", min: 0, max: 10 }],
      constraints: ["(assert (> x 100))"],
      reify: (v) => ({ x: v.get("x")! }),
    }
    expect(await enumerateInputs(impossible, { timeMs: NEVER_BINDS_MS })).toEqual([])
  }, 30000)

  it("honors the count cap", async () => {
    const inputs = await enumerateInputs(transferSpec, { count: 12, timeMs: NEVER_BINDS_MS })
    expect(inputs.length).toBe(12)
    const keys = new Set(inputs.map((i) => JSON.stringify(i)))
    expect(keys.size).toBe(12)
  }, 30000)
})

/** A weak deterministic random stream for the transfer shape: the amounts
 * cluster below the precondition bar and the selector letters miss the
 * three generated accounts most of the time — the "random generators are
 * weak on tight preconditions" regime this task exists for. The LCG keeps
 * the stream fixed across runs (deterministic for a given seed). */
function weakRandomInputs(seed: number, count: number): readonly TransferInput[] {
  let state = seed >>> 0
  const next = (): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 0x100000000
  }
  const letter = (): string => "abcdef"[Math.floor(next() * 6)]!
  const accounts = ["a", "b", "c"].map((account) => ({
    account,
    balance: Math.floor(next() * (BALANCE_MAX + 1)),
  }))
  const inputs: TransferInput[] = []
  for (let i = 0; i < count; i++) {
    inputs.push({
      accounts: accounts.map((a) => ({ ...a, balance: Math.floor(next() * (BALANCE_MAX + 1)) })),
      from: letter(),
      to: letter(),
      amount: 1 + Math.floor(next() * 1200),
    })
  }
  return inputs
}

describe("withSmtInputs semantics (the --smt-inputs mix)", () => {
  const SAMPLES = 200
  const SEED = 1234

  const outOfModelRatio = (inputs: readonly TransferInput[]): number =>
    inputs.filter((input) => !satisfiesPrecondition(input)).length / inputs.length

  /** The weighted pick `withSmtInputs` implements: `weight` percent of the
   * stream comes from the SMT inputs (round-robin over a fixed order), the
   * rest from the random side. Mirrored here so the ratio measurement
   * needs no cross-package import; the DRT-side helper is exercised
   * end-to-end in the review evidence run. */
  function mix(random: readonly TransferInput[], smt: readonly TransferInput[], weight: number): TransferInput[] {
    let state = SEED >>> 0
    const flip = (): number => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      return (state >>> 8) % 100
    }
    const stream: TransferInput[] = []
    for (let i = 0; i < SAMPLES; i++) {
      stream.push(flip() < weight ? smt[i % smt.length]! : random[i % random.length]!)
    }
    return stream
  }

  it("drops the out-of-model ratio when SMT inputs are mixed in", async () => {
    const smtInputs = await enumerateInputs(transferSpec, { count: 5, timeMs: NEVER_BINDS_MS })
    expect(smtInputs.length).toBe(5)
    const random = weakRandomInputs(SEED, SAMPLES)
    const before = outOfModelRatio(random)
    const after = outOfModelRatio(mix(random, smtInputs, 50))
    expect(after).toBeLessThan(before)
    // The drop is substantial, not noise: half the stream is guaranteed
    // precondition-satisfying.
    expect(before - after).toBeGreaterThanOrEqual(0.3)
  }, 30000)
})
