# Effect Lean — Specification

> **Document Control**
>
> | Property       | Value |
> | -------------- | ----- |
> | Document ID    | EL-00 |
> | Revision       | 1.1 |
> | Effective Date | 2026-09-22 |
> | Status         | Effective |
> | Revision       | 1.7 |
> | Classification | Functional Specification — Master Index |
> | Change History | 1.7 (2026-09-22): CCR-EL-008 recorded (Use Case C corpus: E-channel lifted — Effect.fail lowers to Except.error; three authorization theorems proven and gated in DoD 8; S12 executed as a live proof-gate witness).<br>1.6 (2026-09-22): CCR-EL-007 recorded (S09 sequences-of-transfers conservation proven; proof gate hardened: CLI-controlled axiom probe, sorryAx rejection, temp-dir cleanup).<br>1.5 (2026-09-22): CCR-EL-006 recorded (S07-class conservation proven for the two-account ledger shape; universal over balances and amount).<br>1.4 (2026-09-22): CCR-EL-005 recorded (transfer-safety proofs + DoD 6/7 proof gates).<br>1.3 (2026-09-22): CCR-EL-004 recorded (TS 7 Go parser bridge replaces the 5.9.3 pin).<br>1.2 (2026-09-22): CCR-EL-003 recorded (Phase-0 first proof; subset v0 frozen).<br>1.1 (2026-09-22): CCR-EL-002 recorded (BDD suite enters the merge gate; toolchain baseline pinned).<br>1.0 (2026-09-22): Initial specification scaffold (DP-0, EL-COUNCIL-07-SPECS §11); CCR-EL-001 recorded. |

---

This specification is **normative**. Code follows it; where they disagree, one of them is a defect.

Every rule that can be checked mechanically is checked by the merge gate `pnpm check` (see [Definitions of Done](./process/definitions-of-done.md)); CI runs that command and nothing else. Gates that do not exist yet are recorded in the DoD's planned-gates table with their trigger — a gate that is described but not executed is worse than no gate, and a gate that is planned is not claimed as running.

## Contents

### Foundations

| Document | Purpose |
| -------- | ------- |
| [User Requirements](./urs.md) | SCR-formed user requirements, seeded from the assurance case (GXP-URS-01..12) |
| [Invariants](./invariants.md) | Properties that hold for every execution, and the mechanism that enforces each |
| [Traceability](./traceability.md) | The chain: requirement → spec → scenario → KPI → evidence |
| [Glossary](#glossary) | Not yet authored — lands with the first behaviors (DP-1) |

### Process

| Document | Purpose |
| -------- | ------- |
| [Requirement Identifier Scheme](./process/requirement-id-scheme.md) | ID allocation and cross-reference obligations |
| [Definitions of Done](./process/definitions-of-done.md) | The merge gate, the per-change checklist, planned gates |

### Registries

`behaviors/`, `decisions/`, `components/`, `subset/`, `process/` each carry an `index.yaml` — the authoritative list. A file on disk but not in the registry, or the reverse, fails `pnpm check` (DoD 1). All five are empty or seed-only at DP-0; that is the honest state, recorded here rather than padded.

### Design-stage record

Council artifacts (`.reports/council/01..07`), the BDD corpus (`.reports/bdd/features/`, migrated to `../../features/`), the inspection records (`.reports/review/`), and the process playbook (`.harness/`) are the design-stage archive. The living normative documents live here; where this tree and an artifact disagree, this tree wins and the disagreement is a defect to record via a CCR (SPD-A4).

## Reading order

New to the program: [User Requirements](./urs.md) → [Traceability](./traceability.md) → [Definitions of Done](./process/definitions-of-done.md).
Reviewing a change: [Definitions of Done](./process/definitions-of-done.md) per-change checklist → [Traceability](./traceability.md).

## Glossary

Not yet authored (DP-1, with the first behaviors). Terms of art are currently defined where they are introduced; this section is a registered gap, not an oversight.

## Document history

| CCR | Date | Change |
| CCR-EL-006 | 2026-09-22 | **S07-class conservation proven: total balance is conserved across every successful transfer, universal over balances and amount** (two-account ledger shape — exactly the BDD F02 Examples-table shape). Statement: with hypotheses 0 < amount ≤ ba, totalBalance of the transfer outcome's accounts = ba + bb; proof = unfold of the generated model (transfer/lookupBalance/creditAccount) + simp-only list-combinator inlining (find?/map/append cons-lemmas) + by_cases on the two arithmetic guards + omega for the (ba - amount) + (bb + amount) residual. Auto-checked in DoD 7 with the transfer-safety theorems (5 theorems total now gated: 3 payment, 2+1 ledger). Open: conservation over GENERAL n-account ledgers (needs the count-based map lemmas designed this session — total_map_credit/debit with uniqueness hypothesis), and S09 sequences-of-transfers. |
| CCR-EL-007 | 2026-09-22 | **S09 sequences-of-transfers conservation proven; proof gate hardened against silent sorry.** Shape lemmas over twoLedger: transfer_two_rejected (hypothesis x < amount ∨ amount = 0 ⇒ outcome structurally unchanged; axioms propext, Quot.sound) and transfer_two_success (hypotheses 0 < amount ≤ x ⇒ outcome = twoLedger (x - amount) (y + amount); + Classical.choice). runTransfers threads the state list; runTransfers_conserves_total: totalBalance after ANY sequence = starting total, universal over balances and every amount — overdrawn attempts are structural no-ops. Proof by induction on the sequence (generalizing x y), composing rw [shape lemma, ih] + omega. Gate hardening (fault-injected): the CLI now appends its own #print axioms probe per extracted theorem (a proof file could previously omit them), captures Lean stdout (axiom lists were always empty), rejects sorryAx with exit 2 (Lean only warns), and cleans its temp dir (el-check-* leak had committed 31 files). 8 theorems now gated: 3 payment, 5 ledger. Open: general n-account conservation (count-based map lemmas), authorization corpus (Use Case C). |
| CCR-EL-008 | 2026-09-22 | **Use Case C corpus born: the E channel is extracted.** Extractor: `Effect.Effect<A, E>` two-arg annotations keep the error channel (`elir/0` new `result` type); `return yield* Effect.fail(e)` lowers to the new `fail` expr; single string-literal aliases widen to String (AuthorizationError). Emitter: `result` → `Except E A` (Lean core — no Mathlib), success returns wrap `Except.ok`, the undefined-guard idiom generalizes to fail-guards (match renders total, byte-identical on the existing corpus — all four prior goldens verified unchanged). Proofs (proof/Proof/AuthorizationSafety.lean, all [propext]-only): authorize_success_implies_holds (S10/S12 — success implies held, universal over grants/users/permissions), authorize_revoked_denies (S13 — absent grant ⇒ typed denial), authorize_denial_is_typed (S11 — the ONLY error is "AuthorizationDenied"; dialect purity carries the no-side-effect clause). DoD 8 wired (third check leg). BDD: all 7 authorization scenarios pass, S12 as a live witness (steps run the real gate + assert the axiom-audited report). Registry: fixtures/README 1.3 (ledger Lean golden gap closed). Open: general n-account conservation; DP-G1 evidence pack. |
 2026-09-22 | **Second invariant proven; proof gates enter the merge chain (DoD 6–7).** Corpus: TransferOutcome widened to a full record — Failed branches carry the UNCHANGED accounts explicitly, making "no state change on failure" a structural property; creditAccount extracted as a named helper (IIFE removed from the dialect). Emitter: type aliases resolve inline at emission (List Account), killing the universe-metavariable failure of abbrev; variant-record lowering for ledger outcome records now emits compiling Lean. Proofs: reject_invalid_amount_leaves_accounts (zero axioms beyond core simp set), reject_insufficient_funds_on_empty_ledger (propext, Quot.sound, Classical.choice via simp_all/Decidable — recorded axiom base). Both gates live in pnpm check as DoD 6–7 and are fault-proven (a corrupted balance assertion fails 3 scenarios). Conservation-across-sequences (BDD-S09) remains open — requires sum-over-list induction lemmas; tracked as the next Phase-0 proof. |
 2026-09-22 | **Extractor moved fully to TypeScript 7 — the 5.9.3 pin is gone.** Per the same-version directive, parsing now runs through tools/tsgoparse (Go): a small cmd inside a local microsoft/TypeScript checkout (main branch, which carries the Go compiler under tsc/) that calls tsc/internal/parser.ParseSourceFile — the SAME parser the tsc CLI uses — and emits a JSON AST (trivia-stripped pos, semantic per-node text, children). effect-lean keeps the canonical main.go + scripts/build-tsgoparse.sh (requires Go >= 1.27 + the local checkout; binary gitignored). Verified: ELIR regenerated for both corpus apps, BDD suite 10 passed / 5 skipped, payment check PROVEN, re-extraction byte-identical. Rationale (verified against ../tsgo and ../effect sources): the typescript@7 npm surface exposes AST infrastructure (unstable/ast factory/is/scanner/visitor) but NO text parser — the parser is Go-side; Effect's own ecosystem uses an internal effect-tsgo patch or ts-morph (5.x engine). 5.9.3 alias removed from package.json. |
 2026-09-22 | **Phase-0 first end-to-end proof: payment pipeline extracts, lowers, and verifies.** `src/` extractor v0 (TS AST → ELIR elir/0) over the corpus dialect frozen as MOD-EL-001 (spec/subset/001); Lean 4 emitter (core-only, namespace EL.*, deterministic output — re-extraction byte-identical); `effect-lean check` runs extract → emit → `lean check` → report (el-check/0): `no_additional_charge_on_stored` **PROVEN, zero axioms** (kernel-accepted, no sorry). Corpus apps rewritten in the extraction dialect (Effect.gen, assoc arrays, union outcomes) — BDD suite stays green (10 passed, 5 skipped). Ledger ELIR extracted; ledger Lean emission deferred to DP-1 (variant-record lowering, MOD-EL-001 honesty note). Toolchain added: Lean 4.34.0 via elan; extractor parser pinned `typescript-compiler` (TS 5.9.3) — tsgo 7.0 exposes no parse API (standing gap, DoD). Gate change: none (CLI manual until DP-1 wiring). |
| CCR-EL-002 | 2026-09-22 | **BDD suite enters the merge gate (DoD 5); toolchain baseline pinned to latest.** The use-case layer executes as real Gherkin via `@effect-cucumber/vitest` on effect 4.0.0-rc.117: S01, S02 (payment) and S06, S08 (transfer) run against reference fixture apps under `fixtures/apps/` (10 passed; fault-injection-proven — a corrupted balance assertion fails 3 scenarios). S03–S05, S07, S09 carry `@skip` — the lib's designed deferral — until the extractor exists (**divergence #2** from the artifact 04 §4 mirrors, alongside the `@REQ-EL` tags of CCR-EL-001). Grammar facts locked by the run: bare integers are `{int}`, quoted tokens `{string}`, unquoted single words `{word}`, unquoted multi-word rows need literal patterns. Baseline pinned exact per the qadi rc-ABI rationale: effect 4.0.0-rc.117, @effect/vitest + @effect/platform-node 4.0.0-rc.117, vitest 5.0.1, TypeScript 7.0.2 (tsgo — gates drive the `tsc` CLI; the JS API surface is gone). DoD revised to 1.1. |
| CCR-EL-001 | 2026-09-22 | **DP-0 authoring scaffold; three council ratifications applied.** (1) OP-1: artifact 04 BDD-D5 amended — use-case features (F01–F06) execute as real Gherkin via `@effect-cucumber/vitest` with a SharedWorld; toolchain features (F07–F10) keep the deterministic step-map runner; the fixed step-map, exit-code truth, and determinism rules are unchanged (`features/README.md` is the executor record). (2) OP-2: URS namespace stays `GXP-URS-*` — zero migration, artifact 06 §2 citations remain valid; the scheme doc declares it the canonical URS series. (3) OP-3: `PRD.md` §1–§28 hierarchy sketch demoted to an unnumbered outline inside a text fence; body numbering is the only citation target; all 178 numbered headings are now unique. Also: `spec/` tree scaffolded (this document, URS seeded from artifact 06 §2, ID scheme, DoD), four machine gates implemented as `pnpm check` + CI (DoD 1–4), BDD corpus migrated to `features/` with `@REQ-EL-001..010` tags, `fixtures/` layout created. Gates deferred under the anti-scope rule are listed with triggers in the DoD planned-gates table. |
