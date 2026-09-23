# Troubleshooting

## Extraction rejections (`E0xx` with a source position)

The extractor is fail-closed: an `E0xx` diagnostic means the construct is not
in the supported subset — the pipeline refused rather than approximate.
Look up the code in [Unsupported Features](./unsupported-features.md#the-full-diagnostic-catalog),
restructure toward the [Supported Effect API](./supported-effect-api.md), and
re-run. If you believe a rejected construct SHOULD be supported, that is a
subset change: add the rule + corpus sample (MOD-EL-002 R-4) and open a CCR.

## Proof failures (the check leg)

The check command compiles `generated model + prelude + your proof` with Lean.
On failure the diagnostics are **remapped to your proof file** with the
offending line quoted and a hint:

```
proof/Proof/X.lean:42:13: error: Unknown identifier `applyCredit`
  [proof/Proof/X.lean:42 | at: have _h := applyCredit accounts "x" 1
  | hint: a definition may have been renamed — check the source]
```

| Diagnostic | Meaning | What to do |
| --- | --- | --- |
| `Unknown identifier` | the proof names something the generated model does not define — usually a rename | update the name; `effect-lean map` shows the model's definitions |
| `unsolved goals` | the tactic chain closed some goals but not all | if the residual goal is FALSE, the theorem statement is wrong (see the debit_total lesson, CCR-EL-009); if true, strengthen the tactic |
| `sorryAx` in the axiom base | a `sorry` (or an unsolved branch Lean treated as one) is inside the proof | the gate rejects this by design — close the goal or shrink the statement |
| `omega could not prove the goal` | the residual is nonlinear or a sub-term was not unfolded | split multiplications (`Nat.mul_add`), or feed `omega` the needed equations as hypotheses |
| `simp made no progress` | nothing in the goal matched the simp set | the goal shape differs from what you expect — `trace_state` it |
| `unfold failed to unfold X in …` | `unfold A B at h ⊢` fails if a constant is absent from a target | split the unfold per target (this cost two sessions — learn from it) |

## sorryAx — the one that hides

Lean **warns**, not errors, on unsolved goals: a proof with `sorry` exits 0.
Two protections exist:

1. the CLI appends its own `#print axioms` probe per extracted theorem and
   rejects `sorryAx` with exit 2 ("unsolved proof goals are not proofs");
2. `#print axioms` lines in your proof file are informative but NOT trusted —
   the gate does not depend on them.

If you see `sorryAx` in an axiom base, the theorem has an unclosed goal —
Lean's warning in the raw output names the line.

## The gate (`pnpm check`) fails — which leg?

| Leg | What it proves | Fix |
| --- | --- | --- |
| check-registries / check-links | spec-tree integrity | follow the printed path |
| check-subset-rules / check-ir-doc | docs ↔ mechanism bidirectionality | update the doc AND the code together |
| check-ccr | every change is registered AND cited | add the CCR row and the citation |
| check (proof legs) | the theorems still hold | run the failing leg directly for Lean's output |
| check-source-maps | spans match the current source | regenerate the maps (`effect-lean map`) |
| extraction-dashboard | corpus expectations (15/15 positive, 19/19 exact-code rejections) | fix the misfire listed in the output |
| verification-reports | P4 completeness + freshness | regenerate (`--validate` is the leg) |
| check-contracts | cited contracts exist, are reviewed, consumers resolve | see `Contracts/README.md` |

## A proof survives refactors — keep it that way

Three controlled refactors (parser migration, E-channel lift, rename trial)
surfaced zero-to-minutes of breakage because the goldens are byte-compared
and the proofs reference only generated names. When you touch the extractor
or emitter: re-extract, re-emit, and diff the goldens BEFORE running proofs.
A golden diff means either a intended model change (register a CCR) or a bug.
