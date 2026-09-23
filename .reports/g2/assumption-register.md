# Assumption Register v0 — Limitations and Trust Boundary (DP-F11, §57/§58/§91.8)

Status at DP-G1. This register is the honest boundary of what the toolchain
verifies, what it assumes, and what it excludes. Every conservation/authorization
theorem states its assumptions as Lean hypotheses — the register restates them
in engineering language.

## Proven (inside the verified envelope)

18 theorems across 4 check units (`el-check-*.json`), all axiom-audited
(`sorryAx`-free, gate-enforced):

- Payment idempotency (REQ-EL-001): a stored key can never produce a second
  charge; rejections leave state untouched.
- Transfer safety + conservation (REQ-EL-002): rejection preserves state
  structurally; the two-account and general n-account totals are conserved
  (`transfer_conserves_general` — hypotheses below); sequence conservation
  (S09).
- Authorization (REQ-EL-003): success implies a held grant (universal);
  revocation denies; the only error is the typed `AuthorizationDenied`.

## Assumed (hypotheses made explicit, not hidden)

| # | Assumption | Where it lives | Why it is honest |
| --- | --- | --- | --- |
| A1 | Account names are unique per ledger (≤1 entry per name) | `transfer_conserves_general` `huniq_*`; corpus world never creates duplicates | Without it the corpus semantics genuinely does not conserve (two `to`-entries double-credit) — the theorem states the real precondition instead of hiding it |
| A2 | Every `from`-entry holds ≥ the transfer amount | `hsuff` hypothesis; the corpus guard for the unique hit | Generalized per-entry form of the runtime guard |
| A3 | Effect v4 `Effect.gen` with immediate yields ≈ the pure model body (no suspension/fibers in the extracted subset) | MOD-EL-001, `elir.ts` header note | The extracted subset makes no effectful promises the model would break; fibers/services are v1 (documented exclusion) |
| A4 | The pinned TS 7 Go parser AST is stable at the clone commit | `tools/tsgoparse` bridge | The bridge, not the extractor, owns parser coupling; CCR-EL-004 records the migration |
| A5 | The corpus fixtures are faithful to the business risks they claim | `fixtures/README.md` provenance table | Fixtures are born planned with their scenarios (fixture-birth discipline) |

## Trust boundary (TCB, PRD §57)

What the assurance claim DEPENDS ON:

1. The Lean 4.34.0 kernel (`lean-toolchain` pin) — soundness of proof checking.
2. Lean's core prelude definitions used by the emitted models (List, String,
   Option, Except, Nat) — no Mathlib.
3. This repository's hand-authored Lean proof files (18 theorems).
4. The Go toolchain + pinned TypeScript parser clone (parse fidelity).
5. The Node runtime executing the deterministic CLI pipeline.

NOT in the TCB: the BDD suite (it tests the corpus apps, not the proofs),
the doc/registry gates, the council artifacts, or the harness scripts.

## Excluded from the v0 dialect (fail-closed at extraction)

Exceptions and throws · Map/Set · while loops · async suspension, fibers,
services, layers · I/O and any side effect · non-Nat arithmetic (Int/Float) ·
classes with mutable state · pattern matching beyond ternaries/guards.

Every exclusion is a typed source-level diagnostic (E011–E044 + E035,
`src/extract.ts`) — unsupported semantics REJECT with a position, never
silently approximate. The systematic negative-fixture suite that turns this
property into executed regression rows is Phase-1 (§92 "negative test suite").

## Open items handed to Phase-1

1. Per-proof effort ledger (§91.12 partial) — instrument from the first MVP proof.
2. Negative-fixture suite as executed tests.
3. Mathlib migration decision (DP-F5 stub stays Mathlib-free until the DP-M05
   review) — record: `Except`/`List` sufficed for all Phase-0 proofs.
