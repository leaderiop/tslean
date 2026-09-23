# EL-COMP-003 — EffectLean core library (DP-M05 v0)

> **Document Control**
>
> | Property       | Value |
> | -------------- | ----- |
> | Document ID    | EL-COMP-003 |
> | Revision       | 1.0 |
> | Effective Date | 2026-09-23 |
> | Status         | Planning — non-normative (component record) |
> | Author         | Effect Lean Engineering |
> | Change History | 1.0 (2026-09-23): Initial library — EffectLean.Core (CCR-EL-018). |

## Scope (v0)

`lean/EffectLean/Core.lean` — shared list-measure lemmas over polymorphic
lists with **Bool** predicates (the form the generated models use:
`List.find? (fun a => decide …)`):

| Lemma | Statement |
| --- | --- |
| `countPred` | count of entries satisfying a Bool predicate (spec-side measure) |
| `countPred_append_single` | appending one entry grows the count by its membership |
| `countPred_eq_zero_of_findEq_none` | `find? = none` ⇒ count zero |
| `findEq_some_of_countPred_pos` | positive count ⇒ `find?` finds ( existence form) |
| `countPred_map` | map preserves counts when the mapped predicate agrees pointwise |

All lemmas axiom-audited (`propext`/`Quot.sound`/`none` — zero `sorry`),
gate-enforced (DoD 13 compiles the module every merge).

## Integration mechanism (pre-Lake)

The check units are concatenated (Generated ++ prelude ++ proof). The CLI
accepts repeatable `--prelude <file>` arguments; the ledger-accounting leg
(DoD 9) passes `lean/EffectLean/Core.lean`. The first migrated consumer:
`count_of_find_none` in `proof/Proof/LedgerAccounting.lean` delegates to
`countPred_eq_zero_of_findEq_none` via the `countName_eq_countPred` bridge.

## Migration path (Lake, DP-M10)

When the Lake multi-module layout lands, `lean/EffectLean/Core.lean`
becomes a module of the `EffectLean` library; `--prelude` is retired in
favor of real imports; each proof file's concatenation unit becomes a
module dependency. The lemma names and statements are the stable surface.

## Deliberately out of scope (v0)

The full §77 surface (`EffectLean.{Effect,Context,State,Spec,Tactics}`) —
each module lands when a corpus proof needs it (library-first discipline:
nothing is banked without a consumer or a gate).
