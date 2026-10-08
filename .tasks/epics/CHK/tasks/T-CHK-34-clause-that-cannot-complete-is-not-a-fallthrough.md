---
id: T-CHK-34
title: "A switch clause whose every path leaves (a `try` that returns in both arms, a nested `switch` whose clauses all jump) is not refused as a fall-through"
phase: CHK
lane: front
status: in-progress
owner: claude-chk34-implementer
claimed_at: 2026-10-08T13:35:18Z
size: S
priority: normal
depends_on: [T-CHK-33]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/switch-clause-exits.test.ts"
  - "packages/front/test/fixtures/switch-clause-exits/**"
  - "packages/translate/test/switch-default-only.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-226
decision: [D-05]
findings: [C09.34]
fulfils: []
relates: [T-CHK-32, T-CHK-33]
---

# T-CHK-34 — A clause that cannot reach its end is not a fall-through

> **Filed 2026-10-08 under PROTOCOL §6.5** (`[claude-chk32-implementer]`), found while pinning the controls of T-CHK-32. **Checked first:** `rg completesNormally .tasks .plan` hits only FINDINGS and T-CHK-32; no open task refines it. `depends_on` T-CHK-33 orders the edits of `lowerSwitchCases`/`stmt.ts` (V8; T-CHK-33 itself depends on T-CHK-32).

## Goal
`completesNormally` (`packages/front/src/lower/stmt.ts`) answers "can control reach the end of this list" for the three callers that refuse a fall-through with `TSL-E235` (a non-empty case, since T-P0-52; a non-last default, since T-CHK-32). It knows only a trailing jump (`break`/`continue`/`return`/`throw`) and an `if` whose two branches both cannot complete. Every other statement kind is "completes", so a clause that provably cannot reach its end is refused: sound, but a located false positive on ordinary code. Make the answer exact for the statement kinds whose exits are decidable from the lowered list, and never less conservative than JavaScript.

## Why
**Completeness (sound refusal).** Probed 2026-10-08 on main + T-CHK-32 (`extractProgram`, one function each, `default` last so only the clause's own body is judged):

| clause body | outcome |
|---|---|
| `try { return 1 } catch (e) { return 2 }` | refused `TSL-E235` |
| `switch (y) { case 1: return 1; default: return 2 }` (nested, every clause leaves) | refused `TSL-E235` |
| `while (true) { return 1 }` | refused `TSL-E235` |
| `{ return 1 }` (a block) | extracted |

A `try`/`catch` that returns on every path is common in error handling inside a `switch`, and the refusal message ("this case falls through") is false for it. Since T-CHK-32 the same predicate also judges a middle `default`, so the false positive now also blocks a `default: try { … return } catch { … return }` in the middle.

## Findings addressed
- C09.34: closed.

## Decision
- D-05 (a shape the model cannot represent is refused with a located code; a shape it can represent is not). The refinement must stay conservative: when the predicate cannot prove that every path leaves, it answers "completes" (as today).

## Read first
- `packages/front/src/lower/stmt.ts` `completesNormally` and its three callers in `lowerSwitchCases` (the case branch, the `DefaultClause` branch added by T-CHK-32, the `pending` checks).
- ECMAScript completion records: a `try` statement completes abruptly only when its block and its handler both do (or its finalizer does); a `switch` completes abruptly only when it has a default and every clause leaves WITHOUT a `break` that targets that `switch` (a `break` leaves the inner `switch` and continues after it, so it COMPLETES the outer clause); a loop whose condition is not the literal `true`, or that contains a `break` targeting it, completes.

## Deliverables
- `completesNormally`: handle `try` (body, handler and finalizer: the `try` cannot complete when the finalizer cannot, or when the body cannot AND the handler cannot (or there is no handler and the body cannot)), and a nested `switch` that has a default, whose every case body and default cannot complete and contain no `break` of that `switch` (a `break` with `label: null` directly under it); leave loops as "completes" unless `while (true)`/`for (;;)` with no `break` targeting it is straightforward (decide in step 1 and say which).
- `packages/front/test/switch-clause-exits.test.ts` + `fixtures/switch-clause-exits/`: extracted: a case and a middle default ending in `try`/`catch` that both return, a `try`/`finally` whose finalizer returns, a nested switch with default whose clauses all `return`; refused (controls): a `try` whose catch falls out, a `try` without a catch whose body falls out, a nested switch WITHOUT a default, a nested switch with a `break` clause, a nested switch whose last clause falls out. Node-vs-Lean rows for the newly extracted shapes in an existing spawning translate test with a free touches slot (check V8; `loops.test.ts` is owned by T-CHK-32 then T-PIPE-07).
- `spec/components/008-tsl-diagnostics.md`: the `TSL-E235` row names a default clause and "a clause that can reach its end" (it says "a non-empty case body" today and `empty cases may group`; a default above a case is refused although neither wording says so), and the label rule the same code has always refused with (T-CHK-33 narrowed it): a `case` label must be a string, boolean, null or integer literal, an integer possibly with a leading `-`; anything else (`NaN`, `Infinity`, `undefined`, a constant, `+1`, a cast) is refused; mirror the wording of `caseLabel` in `packages/front/src/lower/stmt.ts` in the row and its hint, with a CCR-EL row (reserve the number in the claim commit); `spec/README.md` Change History. The title mirrored in `packages/front/src/diagnostics.ts` is left to the task that next edits that file (T-BUG-05 owns it).

## Acceptance criteria
- [ ] The shapes above extract (or are refused, for the controls) with the stated codes; the Node-vs-Lean rows agree.
- [ ] Mutation: `try` handled as "never completes", a handler ignored, the finalizer ignored, a nested switch without default accepted, a `break` clause of the nested switch ignored: each fails a named test.
- [ ] Corpus, goldens, census unchanged or each change justified (R3); five generators `--check` exit 0; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0; `node scripts/check-plan.mjs` exits 0.

## Out of scope
- Real fall-through support (reordering the arm chain); loops with computed conditions.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
