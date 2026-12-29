# §93 Production Pilot — Real-Qadi Evidence Pack (CCR-EL-048 spiral)

> Generated 2026-09-24T14:42:57.840Z by `scripts/pilot-evidence-pack.mjs` — every
> number harvested live from the repository + qadi checkout + toolchain state;
> regenerable, never hand-copied (ALCOA+ contemporaneous, same discipline as
> `scripts/g2-pack.mjs`).
>
> The script is gone since T-P6-566 (2026-12-29): commit abe2d6ff8 holds it. This file stays as it wrote it.

This is a snapshot of an **open spiral** (Phase 2's Gate G3 closed on a
curated qadi model with "next spiral = remaining qadi register" —
`docs/pilot-charter-qadi.md`, `.reports/g3/`; this is that next spiral, on
real source). It is not a gate closure: no productization decision, no
human-attestation slots.

| Verdict | Criterion | Evidence |
|---|---|---|
| MET | real, non-curated source measured (DP-M03 KPI) | 125/554 declarations extract (22.6%) across 42 modules; 390 refused with a diagnostic code, 39 re-export barrels excluded from that count |
| MET | real invariants proven through the real boundary | 53/53 theorems PROVEN across 9 legs: INV-PILOT-001, INV-PILOT-002, INV-PILOT-003, INV-PILOT-004, INV-PILOT-005, INV-PILOT-006, INV-PILOT-007, INV-PILOT-008, INV-PILOT-009 (axiom detail per leg below) |
| MET | differential fidelity vs REAL qadi (not a curated stand-in) | 36 differential assertions pass against the live qadi checkout |
| MET | §93.9 — proof strength demonstrated over ordinary example testing | mutation on permission_key_injective: differential grid stays GREEN, Lean gate goes block — live counterexample confirmed |
| MET | refusal population classified, next extension evidence-ranked | E043 (146, largest refusal code) sub-classified by source snippet, honestly caveated for parser-position imprecision |
| MET | full regression gate green (no fixture curation shortcuts) | 90 tests passing, 0 skipped, 0 failed |

## Invariants, by leg

| Invariant | Real-qadi target | Theorems | Axiom-free |
|---|---|---|---|
| INV-PILOT-001 | `qadi/packages/core/src/Permission.ts (permissionKey)` | key_list_injective, permission_key_injective | no |
| INV-PILOT-002 | `qadi/packages/core/src/Policy.ts (hasRole/fieldsKey)` | fieldsKey_preserves, hasRole_field_visibility_preserved, hasRole_no_options_means_all_fields | no |
| INV-PILOT-003 | `qadi/packages/core/src/Policy.ts (hasActed/hasNotActed)` | hasActed_omitted_defaults_to_resource, hasActed_scope_field_omitted_defaults_to_resource, hasActed_explicit_scope_preserved, fieldsKey_preserves, hasActed_field_visibility_preserved | no |
| INV-PILOT-004 | `qadi/packages/core/src/SecurityLabel.ts (join/meet dominance lattice)` | mem_dedupStrings, covers_of_subset, labelDominates_of_dominates, join_dominates_left, join_dominates_right, labelDominates_refl | no |
| INV-PILOT-005 | `qadi/packages/core/src/FieldPath.ts (compareShapes containment order)` | compareShapes_refl, samePath_symm, isStrictPrefix_not_both, reachLt_asymm, compareShapes_symm | no |
| INV-PILOT-006 | `qadi/packages/core/src/Matcher.ts (referencesAction/referencesResource, INV-QD-011)` | references_none, references_eq_iff, references_neq_iff, references_dominates_iff, references_other_leaf_false, references_wrap_defers, references_triple_wrap_defers, references_wrap_of_matching_leaf | no |
| INV-PILOT-007 | `qadi/packages/core/src/Matcher.ts (evaluateMatcher SomeMatch/EveryMatch, INV-QD-011/018)` | eval_none, eval_gte_singleton, eval_some_unfolds, eval_every_unfolds, some_gte_flattens, every_gte_same_as_gte, some_gte_three_witness | no |
| INV-PILOT-008 | `qadi/packages/core/src/Role.ts (flattenPermissions/roleNames, unbounded-fan-out recursion)` | flatten_leaf, names_leaf, flatten_own_subset, names_self_mem, flatten_inherits_parent, names_inherits_parent, three_level_witness | no |
| INV-PILOT-009 | `qadi/packages/core/src/Predicate.ts (And/Or/Negate, N-ary generalization of INV-QD-018/021)` | eval_true, eval_false, eval_and_nil, eval_or_nil, eval_and_general, eval_or_general, eval_negate_general, explain_nonempty, explain_and_witness, eval_four_way_and | no |

## What this spiral has NOT done (honest scope)

- **Breadth**: 125/554 real declarations extract (22.6%) — most of the refused
  mass is still qadi's ergonomics/runtime-integration layer (metrics, caches,
  schema validation), not the verification-relevant decision kernel.
  Breadth work this spiral was evidence-directed, not undirected census
  maximization: each dialect extension below was landed because a specific
  real-qadi function needed it, not to move the extraction-rate number for
  its own sake.
- **Client-facing closure**: no walkthrough attestation, no willingness-to-pay
  validation, no productization decision for THIS spiral — those are Gate-G3
  shaped activities this spiral hasn't reached and isn't claiming.

## What landed this spiral (beyond the invariants themselves)

- **SUB-R-127** (trailing object-literal spread), **SUB-R-129**
  (optional-receiver `x?.field` → `Option.bind`/`Option.map`),
  **SUB-R-131** (interface `extends`), and **SUB-R-132** (`x?.field ??
  fallback` → `.getD`) unlock 7 of Policy.ts's 10 `hasX` combinators.
  **SUB-R-134** (bare-return `if`), **SUB-R-135/136** (`new Set(arr)` →
  a real membership-preserving dedup, no `List.dedup` in core Lean, plus
  `.has()`), **SUB-R-137** (`.every`), and **SUB-R-138** (`Math.max`/
  `Math.min`) unlock INV-PILOT-004 on SecurityLabel.ts. **SUB-R-141**
  (a `number` field ever compared against `Number.POSITIVE_INFINITY`
  anywhere in the module lowers to `Option Nat`, since `Nat` has no
  Infinity to be honest about — a whole-file pre-pass, not a name hardcode)
  and **SUB-R-142/143** (`a.length===b.length && a.every((x,i)=>x===b[i])`
  recognized as list equality / strict-prefix, sidestepping general array
  indexing entirely) unlock INV-PILOT-005 on a third real-qadi module
  (FieldPath.ts). Eleven dialect extensions total this spiral, every one
  verified through the real Lean compiler, not just extraction success —
  real extraction breadth rose from 114/554 to
  125/554 purely from these, on unmodified qadi source.
- Several genuine pre-existing (and two self-introduced) extractor bugs
  found and fixed along the way: an interface `field?:` marker silently
  dropped instead of lowering to `Option`; the same gap in parameter
  position; an empty-object literal against a non-defaulted `Option`
  structure field failing to compile; `interface X extends Base` silently
  dropping `Base`'s fields entirely; SUB-R-129's own first landing reading
  a pre-`extends`-merge snapshot for its bind-vs-map decision, caught only
  once `extends` and `?.` were exercised together on real qadi source;
  and the Lean emitter's local-`let`-binding site never escaping a
  keyword-colliding source name (qadi's own `const have = ...`) even
  though reads of that name already did — a binding/read split that would
  have silently miscompiled any local variable named after a Lean keyword.
  Every one of these was a silent-wrong or wrong-Lean-type lowering this
  project's own charter forbids — none were caught by any existing test
  until pushed through the real `lean` compiler.
- INV-PILOT-005's field-type override (SUB-R-141) was scoped down from a
  larger option before implementation: a first pass considered a general
  Nat/Infinity-representable numeric domain, rejected as dishonest (it
  would silently misrepresent ordinary bounded `number` fields elsewhere);
  the landed design fires only on fields the module's own code actually
  compares against `Number.POSITIVE_INFINITY`, structurally, not by
  hardcoding `SpecShape`/`reach` by name.

## Regenerating this pack

With the tree of commit abe2d6ff8, the last one that changed the script:

```
node scripts/pilot-evidence-pack.mjs
```

Runs, in order: the real-qadi census + E043 sub-census, both proof legs
through the real Lean gate, the differential suite against the live qadi
checkout, the §93.9 mutation-adequacy demonstration (mutates, measures,
restores — leaves no mutation behind), and the full `pnpm check` regression
gate. Every number in the table above traces to one of those live runs.
