# ADR-EL-001: The extractor grows by language constructs, never by project-specific idioms; idiom rounds are frozen
> **Status:** Accepted — process decision; enforced by the idiom-freeze ratchet (T-M0-15, check-step 13)
> **Accepted:** 2026-09-27 (M0 exit, CCR-EL-115) — approved by the human owner at H-2 from commit `abe2d6f`; enforcement evidence: `scripts/idiom-freeze-baseline.json` (SUB-R rules, `extract.ts` lines, legacy E-codes pinned at the freeze point; adjustments ledger records only sanctioned soundness growth) and `scripts/check-steps/13-idiom-freeze.mjs`, green in every `pnpm check` since T-M0-15.
> **Date:** 2026-09-26
> **Extracted-from:** [Research review P-3 and EV-03](../../.research/08-review.md#2-findings-on-the-current-product-effect-lean--head)
> **Change:** CCR-EL-092

## Context

The legacy extractor grew by recognizing exact source shapes from one project and resynthesizing each into a different functional program. The qadi census measured 226 of 554 declarations extracted (40.8 percent), only 8 of 42 modules free of refusals, and six additional declarations across the last eight census commits: about 0.75 declarations per idiom round ([EV-03](../../.research/evidence/EVIDENCE-LOG.md#ev-03-real-world-extraction-rate-qadi-and-its-trend)). Roughly 950 lines of the extractor implement project-specific loop and collection resynthesis. Continuing that pattern would take hundreds of narrow rounds while leaving the supported language hard to state and hard to validate.

The migration needs a rule that distinguishes general TypeScript support from a recognizer written for one repository's spelling. Without that rule, work can appear to improve corpus coverage while adding no reusable language semantics.

## Decision

The extractor grows only by implementing a TypeScript language construct, checker type shape, or declared library-model operation with semantics independent of a specific project. Each addition must have a general acceptance/refusal rule and positive and negative regression coverage. A construct may be motivated by a corpus example, but its implementation must not match that project's names, statement sequence, or bespoke algorithm.

New project-specific idiom recognizers and resynthesizers are frozen. During the strangler migration, the legacy pipeline may receive soundness fixes and gate maintenance, but no new idiom round. General loop lowering, typed symbol resolution, and library adapters replace the existing recognizer families.

## Alternatives considered

- **Continue ranked idiom rounds from the qadi refusal census.** This lost because EV-03 shows sharply diminishing returns, while each narrow recognizer adds another semantics-preserving argument and another source shape that can drift.
- **Freeze every change to the legacy pipeline.** This lost because soundness defects, deterministic-output failures, and merge-gate breakage still need repair until the P7 cutover.
- **Accept reusable-looking heuristics without a construct-level contract.** This lost because a heuristic cannot be reviewed as language semantics and can silently match a near-miss program with different behavior.

## Consequences

**Positive**: effort moves from one-project pattern matching to reusable TypeScript semantics; construct coverage and refusal reasons become measurable; the legacy scope stops expanding during replacement.

**Negative**: some attractive short-term corpus gains remain refused until their underlying construct is implemented generally.

**Trade-off accepted**: near-term extraction percentage may grow more slowly in exchange for a front-end whose behavior can be specified, tested, and applied beyond qadi.
