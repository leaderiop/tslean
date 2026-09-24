# §93 Production Pilot — Real-Qadi Evidence Pack (CCR-EL-048 spiral)

> Generated 2026-09-24T11:45:37.930Z by `scripts/pilot-evidence-pack.mjs` — every
> number harvested live from the repository + qadi checkout + toolchain state;
> regenerable, never hand-copied (ALCOA+ contemporaneous, same discipline as
> `scripts/g2-pack.mjs`).

This is a snapshot of an **open spiral** (Phase 2's Gate G3 closed on a
curated qadi model with "next spiral = remaining qadi register" —
`docs/pilot-charter-qadi.md`, `.reports/g3/`; this is that next spiral, on
real source). It is not a gate closure: no productization decision, no
human-attestation slots.

| Verdict | Criterion | Evidence |
|---|---|---|
| MET | real, non-curated source measured (DP-M03 KPI) | 114/554 declarations extract (20.6%) across 42 modules; 401 refused with a diagnostic code, 39 re-export barrels excluded from that count |
| MET | real invariants proven through the real boundary | 10/10 theorems PROVEN across 3 legs: INV-PILOT-001, INV-PILOT-002, INV-PILOT-003 (axiom detail per leg below) |
| MET | differential fidelity vs REAL qadi (not a curated stand-in) | 10 differential assertions pass against the live qadi checkout |
| MET | §93.9 — proof strength demonstrated over ordinary example testing | mutation on permission_key_injective: differential grid stays GREEN, Lean gate goes block — live counterexample confirmed |
| MET | refusal population classified, next extension evidence-ranked | E043 (146, largest refusal code) sub-classified by source snippet, honestly caveated for parser-position imprecision |
| MET | full regression gate green (no fixture curation shortcuts) | 59 tests passing, 5 skipped, 0 failed |

## Invariants, by leg

| Invariant | Real-qadi target | Theorems | Axiom-free |
|---|---|---|---|
| INV-PILOT-001 | `qadi/packages/core/src/Permission.ts (permissionKey)` | key_list_injective, permission_key_injective | no |
| INV-PILOT-002 | `qadi/packages/core/src/Policy.ts (hasRole/fieldsKey)` | fieldsKey_preserves, hasRole_field_visibility_preserved, hasRole_no_options_means_all_fields | no |
| INV-PILOT-003 | `qadi/packages/core/src/Policy.ts (hasActed/hasNotActed)` | hasActed_omitted_defaults_to_resource, hasActed_scope_field_omitted_defaults_to_resource, hasActed_explicit_scope_preserved, fieldsKey_preserves, hasActed_field_visibility_preserved | no |

## What this spiral has NOT done (honest scope)

- **Breadth**: 114/554 real declarations extract (20.6%) — the census's own
  ranking (`QADI-CENSUS.md`) says most of the refused mass is qadi's
  ergonomics/runtime-integration layer (metrics, caches, schema validation),
  not the verification-relevant decision kernel; dialect breadth is
  deliberately NOT the next investment per that ranking.
- **Client-facing closure**: no walkthrough attestation, no willingness-to-pay
  validation, no productization decision for THIS spiral — those are Gate-G3
  shaped activities this spiral hasn't reached and isn't claiming.

## What landed this spiral (beyond the invariants themselves)

- **SUB-R-127** (trailing object-literal spread), **SUB-R-129**
  (optional-receiver `x?.field` → `Option.bind`/`Option.map`),
  **SUB-R-131** (interface `extends`), and **SUB-R-132** (`x?.field ??
  fallback` → `.getD`) — four dialect extensions, each verified through
  the real Lean compiler, not just extraction success. INV-PILOT-002 and
  INV-PILOT-003's fixtures are byte-faithful to qadi's actual `hasRole`/
  `hasActed`/`hasNotActed` signatures (`options?: FieldOptions` /
  `HistoryOptions`), no scoped sub-domain. Combined, these unlock 7 of
  Policy.ts's 10 `hasX` combinators on real, unmodified qadi source.
- Several genuine pre-existing (and one self-introduced) extractor bugs
  found and fixed along the way: an interface `field?:` marker silently
  dropped instead of lowering to `Option`; the same gap in parameter
  position; an empty-object literal against a non-defaulted `Option`
  structure field failing to compile; `interface X extends Base` silently
  dropping `Base`'s fields entirely; and SUB-R-129's own first landing
  reading a pre-`extends`-merge snapshot for its bind-vs-map decision,
  caught only once `extends` and `?.` were exercised together on real
  qadi source. Every one of these was a silent-wrong or wrong-Lean-type
  lowering this project's own charter forbids — none were caught by any
  existing test until pushed through the real `lean` compiler.

## Regenerating this pack

```
node scripts/pilot-evidence-pack.mjs
```

Runs, in order: the real-qadi census + E043 sub-census, both proof legs
through the real Lean gate, the differential suite against the live qadi
checkout, the §93.9 mutation-adequacy demonstration (mutates, measures,
restores — leaves no mutation behind), and the full `pnpm check` regression
gate. Every number in the table above traces to one of those live runs.
