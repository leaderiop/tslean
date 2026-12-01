# TsLean PS — claim levels: Z3 is untrusted, reports say what kind of evidence they hold

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-BEH-003 |
> | Revision | 1.1 |
> | Effective Date | 2026-11-30 |
> | Status | Effective — normative behavior specification |
> | Author | Effect Lean Engineering |
> | Change History | 1.1 (2026-12-01): CCR-EL-257 — T-PS-24: BEH-EL-011 and the `ts-lean analyze`/`report` half of BEH-EL-010 gain their acceptance scenarios, REQ-EL-013 `features/ts_lean_analyze.feature` (BDD-F14, BDD-S46..S51), executed against the real CLI on `fixtures/analyze-claims/`; the T-PS-24 pointers are replaced by the scenario ids.<br>1.0 (2026-11-30): CCR-EL-255 — T-PS-09: BEH-EL-010..012 give ADR-EL-015 its normative statements (the five claim levels and their one judge, the untrusted solver whose counterexamples count only after replay, PROVEN only from the Lean kernel), with INV-EL-011/012 and their enforcing gates; the analyze/report scenarios are filed as T-PS-24. |

The SMT lane (`@ts-lean/smt`, `ts-lean analyze`), the DRT lane
(`ts-lean drt`), the Lean pipeline (`ts-lean verify`) and the assumption
register each produce evidence of a different strength. These behaviors are
the precondition for accepting ADR-EL-015 at the PS exit (harness CC-P3,
template T-5): each names its invariant, its enforcing gate, and its
acceptance scenario where one exists. The component detail lives in
[EL-COMP-010](../components/010-smt-analyzer.md) (§6 what BOUNDED means, §7
replay) and [EL-COMP-013](../components/013-tsl-report.md) (§3 theorems and
claim levels, §7 the combined claims report).

## BEH-EL-010: Reports use exactly five claim levels, judged in one place

> **Invariant:** [INV-EL-011](../invariants.md#inv-el-011-every-recorded-claim-level-is-re-derivable-from-its-evidence)
> **See:** [ADR-EL-015](../decisions/015-claim-levels-and-untrusted-z3.md)
> **DoD:** [Merge gate](../process/definitions-of-done.md#merge-gate)

```text
REQUIREMENT: A report SHALL claim a property only at one of the levels
  PROVEN, BOUNDED(N), TESTED(K, seed), REFUTED and ASSUMED, each carrying its
  parameters and evidence (the depth N; the agreeing case count K, the seed
  and the profile; the replay-confirmed witness; the assumption register id
  and kind).
REQUIREMENT: Every other outcome (UNPROVEN, unconfirmed, unknown, untested,
  stale) SHALL be reported with its reason and SHALL never be counted as a
  claim.
REQUIREMENT: The level of every claim SHALL be decided only by the judges of
  `packages/cli/src/claims.ts` from the producers' raw evidence; a producer
  (the Lean pipeline, smt, drt, the assumption register) SHALL NOT name a
  level itself.
REQUIREMENT: A command that writes an evidence document (`ts-lean verify`,
  `ts-lean analyze`, `ts-lean report`) SHALL refuse to write a document whose
  recorded levels the judges do not re-derive from the evidence it records.
RECOMMENDED: Independent evidence for one property is headlined by the
  strongest sound level (REFUTED > PROVEN > BOUNDED > TESTED); ASSUMED is
  what a property rests on, never a headline, and a REFUTED beside a PROVEN
  or a BOUNDED is reported as a contradiction, never resolved.
```

The user-visible contract of the `ts-lean analyze` and `ts-lean report` half of
this behavior is REQ-EL-013 (`features/ts_lean_analyze.feature`, BDD-F14): the
levels `ts-lean analyze` writes are the judges' (BDD-S46..S50, under BEH-EL-011),
and `ts-lean report` fails an `smt-analyze/4` whose summary records a level its
replay records do not support, keeping the re-derived level (BDD-S51). The
`ts-lean verify` half is REQ-EL-012 (BDD-S41, S43, S45, under BEH-EL-012).

## BEH-EL-011: Z3 is an untrusted analyzer

> **Invariant:** [INV-EL-012](../invariants.md#inv-el-012-a-solver-answer-is-never-stronger-than-its-replay-and-its-bound)
> **See:** [ADR-EL-015](../decisions/015-claim-levels-and-untrusted-z3.md)
> **DoD:** [Merge gate](../process/definitions-of-done.md#merge-gate)

```text
REQUIREMENT: A solver counterexample SHALL be REFUTED only after its decoded
  inputs, satisfying every requires, have been replayed on the real
  TypeScript and the replay confirmed it (the TS side returned or threw); an
  unconfirmed counterexample SHALL be reported `unconfirmed` with its reason,
  never REFUTED and never BOUNDED.
REQUIREMENT: Every replay attempt SHALL also ask the Lean oracle about the
  same input. The oracle's answer SHALL NOT change the solver query's level;
  a TS/Lean disagreement SHALL make the declaration's fidelity REFUTED
  (witness source `smt-replay-oracle`, `judgeFidelity`), and an oracle
  harness failure leaves the fidelity `untested` with its reason.
REQUIREMENT: An `unsat` answer of a bounded query SHALL produce only
  BOUNDED(N) at the query's depth; a function is BOUNDED only when every
  query planned for it is bounded, at the smallest depth.
REQUIREMENT: A solver timeout, an `unknown` answer, an unsupported form or a
  bound the encoder cannot honour SHALL remain `unknown` with its reason.
RECOMMENDED: The bench of seeded bugs (`ts-lean analyze --bench`) shows the
  analyzer refuting each catalogued bug through replay, so a regression of the
  confirmation path is visible as a lost refutation.
```

The user-visible contract of this behavior is REQ-EL-013
(`features/ts_lean_analyze.feature`, BDD-F14), run against the real
`ts-lean analyze` on `fixtures/analyze-claims/`: a counterexample the replay on
the real TypeScript confirms is REFUTED with its witness (BDD-S46); a havoc
counterexample the real TypeScript does not reproduce is `unconfirmed` with its
reason, never REFUTED and never BOUNDED (BDD-S47); a function whose every planned
query is `unsat` is BOUNDED at the analysis depth (BDD-S48: each query's row;
BDD-S51: the judged BOUNDED(3) headline in `ts-lean report`); a solver timeout is
`unknown`, never BOUNDED, for a function that is BOUNDED without it (BDD-S49);
a reachable model escape is `unknown` (BDD-S50). The Lean-oracle requirement
has no scenario (the scenarios run with `--lean-replay off`); the tests
INV-EL-012 names enforce it.

## BEH-EL-012: PROVEN comes only from the Lean kernel

> **Invariant:** [INV-EL-011](../invariants.md#inv-el-011-every-recorded-claim-level-is-re-derivable-from-its-evidence)
> **See:** [ADR-EL-015](../decisions/015-claim-levels-and-untrusted-z3.md)
> **DoD:** [Merge gate](../process/definitions-of-done.md#merge-gate)

```text
REQUIREMENT: A theorem SHALL be PROVEN only when the kernel replay checked it
  and every axiom it rests on is within {propext, Classical.choice,
  Quot.sound}; otherwise it is UNPROVEN with the reason ("depends on …" or
  "the kernel replay did not check it").
REQUIREMENT: A report SHALL never print PROVEN for a result produced only by
  Z3, by DRT, or by an assumption. SMT MAY contribute to PROVEN only through a
  Lean-side integration whose reconstructed proof the kernel checks; none
  exists today, so no SMT result is PROVEN.
REQUIREMENT: A PROVEN theorem about a declaration whose fidelity is REFUTED
  (itself or a declaration it reaches) SHALL keep PROVEN, gain the
  `fidelity-refuted` boundary, and fail the combined verdict.
```

The user-visible contract of this behavior is REQ-EL-012: a kernel-checked
theorem is PROVEN (BDD-S41), a proof relying on `sorry` is reported UNPROVEN
(BDD-S43), and a project without proofs claims no theorem (BDD-S45).
The user-visible contract of BEH-EL-011 is REQ-EL-013 BDD-S46..S50 (above).
The `ts-lean report` half of BEH-EL-010 is REQ-EL-013 BDD-S51: an
`smt-analyze/4` whose summary counts an unconfirmed function as REFUTED fails
the combined verdict (exit 1) with the re-judged count named
(`smt input: summary.refuted: recorded 2, re-judged 1`), and the combined
document keeps the level the judges derive from the replay records
(`unconfirmed`), never the forged one. A command's refusal to write its own
document when `claimInvariants` rejects it is an internal-error path no CLI
input reaches; `packages/cli/test/report.test.ts` and `verify.test.ts` reach it
through their seams.
