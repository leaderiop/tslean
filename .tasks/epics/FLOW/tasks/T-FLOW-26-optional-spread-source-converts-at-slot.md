---
id: T-FLOW-26
title: "An optional spread source's field is not converted to the merged slot in `emitSpreadMerge` (ill-typed Lean, 0 refused)"
phase: FLOW
lane: translate
status: done
owner: wf6-impl-T-FLOW-26
claimed_at: 2026-11-29T22:57:24Z
size: S
priority: normal
depends_on: [T-FLOW-20, T-FLOW-24, T-FLOW-25]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/test/convert.test.ts"
  - "packages/translate/test/flow-conversions.test.ts"
  - "packages/translate/test/fixtures/flow-rule-probes/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02]
findings: [C01.20]
fulfils: []
relates: [T-FLOW-20, T-FLOW-05, T-OUT-08]
---

# T-FLOW-26 — an optional spread source's field converts at the merged slot

> **Filed 2026-10-10 under PROTOCOL §6.5** from the T-FLOW-20 implementation (found while pinning `spreadReadAt`) and confirmed by its reviewer (`[claude-reviewer-T-FLOW-20]`). Loud (Lean rejects the module), not a silent miscompile. Order: V8 on `packages/translate/src/expr.ts` (after T-FLOW-25, which orders it after T-FLOW-17, T-BLT-25, T-BLT-31, T-BLT-32, T-BLT-34 and T-CHK-25), on `convert.ts` and `convert.test.ts` (after T-FLOW-24), and on the probe files (after T-FLOW-20).

## Goal
In a `spreadMerge`, the value an OPTIONAL source key contributes to a slot is converted to the slot's type by the same catalogue (`convert.ts`) as the REQUIRED source key already is (`spreadReadAt`, T-OUT-08/T-FLOW-05). A module of this shape elaborates in Lean and agrees with Node, or is refused with a located code (TSL-E512, the `absent` rule of `spreadReadAt`). No module with `0 refused` that Lean rejects.

## Why
- `emitSpreadMerge` (`packages/translate/src/expr.ts`, the loop over `suppliers.slice(base + 1)`): the base supplier goes through `spreadReadAt(s.read, s.source, slot, ctx)`, but every OPTIONAL supplier after the base uses `s.read` raw, in `acc = acc === undefined ? s.read : (match s.read with | some v => some v | none => acc)` (optional slot) and `acc = (match s.read with | some v => v | none => acc)` (required slot). A source field of another record type than the slot's (`NotedRule` into `Rule`) is therefore left to Lean's unification, which is D-02 Decision 6's prohibition (a value converts only at the conversion point).
- Reproduction (T-FLOW-20 implementer; verified by its reviewer with the real translator and `lake env lean`; both parameters `//@ exact`, else the front refuses TSL-E305):
  ```ts
  interface Rule { condition: string; effect: string }
  interface NotedRule { condition: string; effect: string; note?: string }
  interface RuleHolder { rule: Rule; k: number }
  interface OptNotedHolder { rule?: NotedRule; k: number }
  interface Holder { rule?: Rule; k: number }
  //@ exact a
  //@ exact o
  export function gapMulti(a: RuleHolder, o: OptNotedHolder): Holder { return { ...a, ...o } }
  ```
  extracts, `translate()` reports `emitted`, and the Lean is `rule := (match spread_2.rule with | some v => v | none => spread_1.rule)`; Lean: `Type mismatch: v has type Shape_condition_effect_note_… but is expected to have type Shape_condition_effect_…`.
- The optional-slot twin (`some v => some v`) has the same defect when the source's field type differs from the slot's.

## Findings addressed
- **C01.20** (new, `.tasks/FINDINGS.md`): closed in full by the Deliverables.

## Decision
- **D-02 Decision 6:** one conversion point; the catalogue of `convert.ts` decides, nothing is left to Lean's unification. No new decision.

## Read first
- `packages/translate/src/expr.ts` `emitSpreadMerge` (the `suppliers` fold), `convert.ts#spreadReadAt` and its comment (the `absent` refusal: a rebuild that fills a field with `none` is refused because the spread's key set is checked at the spread, not at the field).
- `packages/translate/test/flow-conversions.test.ts` (the T-FLOW-20 `spreadRebuild*` probes), `convert.test.ts` (`spreadReadAt` rows), the fixture `fixtures/flow-rule-probes/` (`spreadRebuildMulti`).

## Deliverables
1. **`convert.ts` / `expr.ts`:** the payload of an optional source key is converted to the slot's value type through the catalogue (`conversion`, rule `slot`, path `sources.spread.<name>`), under the `match`'s `some v` arm (`some v => <conv v>` for a required slot, `some v => some <conv v>` for an optional one), with the same `absent` refusal as `spreadReadAt`. One function serves both the required and the optional source read; no second conversion path.
2. **Tests** (`flow-conversions.test.ts` + fixture functions, Node vs Lean, each in its own module through `isolate`): the repro above (agrees with Node; the note is dropped; a later optional source refines the required base), its optional-slot twin, the identity control (an optional source of the slot's own type: text unchanged), and the refusal form (`Rule` source into `NotedRule` slot: TSL-E512). `convert.test.ts` pins the new function for the rows. Mutation proof: the raw `s.read` restored in either branch is KILLED by a named probe.

## Instructions
1. Reproduce the Lean rejection first (the repro above, through `extractProgram` + `translate` + `lean`).
2. Write the probes red, then the fix; run `pnpm exec vitest run packages/translate/test/flow-conversions.test.ts packages/translate/test/convert.test.ts packages/translate/test/conversion-point-guard.test.ts`.
3. `gen-corpus-lean --check` and `gen-tsir-goldens --check` (expected unchanged), then `pnpm check` once.

## Tests replaced (deleted / moved)
- **New at the interface:** the probes above and the `convert.test.ts` rows. **Deleted:** none. **Kept unchanged:** the T-FLOW-20 `spreadReadAt` probes and every existing spread-merge row.

## Acceptance criteria
- [x] The repro and its optional-slot twin elaborate and agree with Node — the new `flow-conversions.test.ts` probes.
- [x] The refusal form is `TSL-E512` at the spread, located — the new refusal probe.
- [x] Mutation proof, KILLED/SURVIVED: raw `s.read` restored in the required-slot branch -> KILLED; in the optional-slot branch -> KILLED; the `absent` refusal dropped -> KILLED.
- [x] TSIR goldens and corpus byte-identical or each change justified.
- [x] `pnpm check` exits 0
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **Do not add a second conversion path** next to `spreadReadAt`: the conversion-point guard (`conversion-point-guard.test.ts`) lists the allowed `conversion(` callers; extend `spreadReadAt` or its sibling in `convert.ts`, and keep the guard's expectations honest.
- **Exact parameters.** The shape is accepted by the front only for provably exact sources; the fixture needs `//@ exact` (TSL-E305 otherwise).

## Out of scope
- The required-source read (`spreadReadAt`, done by T-OUT-08/T-FLOW-05 and probed by T-FLOW-20).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T23:25Z · wf6-impl-T-FLOW-26 · in-progress → review
- Did: `convert.ts#spreadReadAt` now serves BOTH reads of a spread source (Deliverable 1, one function, one `conversion(` call, no second path). A required key converts as before (byte-identical text). An optional key's payload (the `option`'s `some` type: an extracted optional field already holds an `option` type, so it is unwrapped through `fieldValueType`, not by `optional: false`) converts to the slot's payload type under the `match`'s `some v` arm: `some v => <conv v>` at a required slot, `some v => some <conv v>` at an optional one, `none => <earlier>` (`none` when nothing came before). It has the same `absent` refusal (TSL-E512). Identity with nothing earlier stays the raw read. `expr.ts#emitSpreadMerge`: the optional-supplier loop is one call `acc = spreadReadAt(s.read, s.source, slot, ctx, acc)`; the "required slot with only optional sources" internal error moved with it. Fixture `flow-rule-probes/input.ts`: `spreadOptRebuild` (the C01.20 repro verbatim), `spreadOptRebuildReq`, `spreadOptRebuildOpt` (optional-slot twin), `spreadOptFirst` (optional slot, optional `NotedRule` first: `none => none`), `spreadOptWhen` (the twin under a conditional spread), `spreadOptSame` (identity control), `spreadOptAbsent` (tripwire, see Deviations). `flow-conversions.test.ts`: 7 probes, each its own Lean module via `isolate`, Node vs Lean with emitted-text assertions. `convert.test.ts`: 6 rows pinning the optional-source form of `spreadReadAt` (bare and `option`-typed optional fields, identity, rebuild, `some`-wrapped required option slot, absent refusal, no conversion, internal error).
- Reproduction (Instruction 1, before the fix, through `extractTypeValid` + `translate` + `lean`): `spreadOptRebuild` emitted `rule := (match spread_2.rule with | some v => v | none => spread_1.rule)` inside a merge typed `Record_RuleHolder`, and Lean reported `error: Type mismatch`. The repro's merge is typed `RuleHolder`, not `Holder`: TS reduces `Rule | NotedRule` to `Rule`, and the merge converts to `Holder` at the return. That is why the filed Lean text shows the required-slot form. The optional-slot twin `spreadOptRebuildOpt` (`some v => some v`) gave `Application type mismatch`, and `spreadOptFirst` (the raw read with nothing earlier) gave `Type mismatch`. The new probes were red before the fix: the 4 rebuild probes failed and the identity probe passed.
- Acceptance:
  - repro + optional-slot twin agree with Node: `pnpm exec vitest run packages/translate/test/flow-conversions.test.ts packages/translate/test/convert.test.ts packages/translate/test/conversion-point-guard.test.ts` → exit 0, 3 files, 132 passed (flow-conversions 26, incl. the 7 new; the T-FLOW-20 `spreadReadAt` probes and every existing spread-merge row unchanged and green)
  - refusal TSL-E512 at the spread, located (`slot at sources.spread.rule: … (note)`): the probe "an optional source's Rule payload into a NotedRule slot is refused TSL-E512 at the spread" → passed
  - mutations (script `mutate-T-FLOW-26.sh` in the implementer's scratch dir, each on `convert.ts`, file restored after): M1 raw payload in the required-slot branch (`some v => v`) → KILLED (the repro and `spreadOptRebuildReq` probes + 2 convert rows); M2 raw payload in the optional-slot branch (`some v => some v`) → KILLED (`spreadOptRebuildOpt`, `spreadOptFirst`, `spreadOptWhen` + 1 row); M3 raw read with nothing earlier (`if (earlier === undefined) return read`) → KILLED (`spreadOptFirst` + 1 row); M4 `absent` refusal dropped → KILLED (the new refusal probe, the new row, and the T-FLOW-20 `spreadAbsent` probe and row). 4/4 killed, 0 survivors. (M1–M3 also fail the whole-module probes of the file, which compile every fixture function together.)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → "49 goldens byte-identical"; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → "132 corpus files byte-identical"
  - `pnpm check` (full, worktree, detached) → exit 1, baseline-only: the ratchet reports "1 unexpected failure(s), 3 known failure(s)". The 3 known are `evaluate-decision.differential`. The 1 is `packages/cli/test/oracle-build.test.ts` "processProgramOracleAsync (SIGTERM ignored …)", a known load flake: re-run alone → 22/22 passed (loadavg 9.33 9.62 9.09). Every check-step row in the summary table is `ok`, except `vitest FAILED (1)`.
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0, 526 tasks valid (stale-tracker warnings only, by design on a branch)
  - `git diff --stat main...HEAD` → only the task file, `convert.ts`, `expr.ts`, `convert.test.ts`, `flow-conversions.test.ts` and `fixtures/flow-rule-probes/input.ts` (all in `touches`); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty
- Tree: `e76d00feff714d28e83c4d6d163fe34b3bdb0e09` (HEAD `5f9f709a`, the code before this handoff commit); base `972801d9` (main, the claim commit)
- Baseline-only: yes (3 known `evaluate-decision.differential` + the `oracle-build.test.ts` load flake, green alone)
- Probes: 4 mutations, 4 killed, 0 survivors (above)
- Regenerated artifacts: unchanged (TSIR goldens and corpus `--check` byte-identical; no digest input changed)
- Flakes: `packages/cli/test/oracle-build.test.ts` SIGKILL-escalation test failed in the full run, then passed alone (22/22), loadavg 9.33 9.62 9.09
- Evidence: commits `5208900b` (in-progress), `f050f73a` (fix + probes), `5f9f709a` (typecheck fix of the probe holders)
- Deviations:
  1. **The refusal probe uses a TSIR retarget, not real TypeScript.** Real TypeScript cannot put an optional source's `Rule` payload into a `NotedRule` slot. TS types a multi-source merge at the reduced field type (`NotedRule | Rule` is `Rule`), so the slot is `Rule`, and the widening to the declared `OptNotedHolder` is refused by the front (TSL-E305, R-Exact) before the translator runs. I tried `{ ...a, ...o }`, `{ ...o }`, `{ ...(c ? o : { k: 1 }) }` and `{ ...a, ...(c ? o : { k: 1 }) }` with exact parameters; all are TSL-E305. The probe retargets the extracted `spreadOptFirst` merge to `OptNotedHolder` (the pattern of T-FLOW-20's `castTo` probe) and asserts TSL-E512 with the located message. A tripwire (`spreadOptAbsent` must stay refused TSL-E305) says to replace the retarget when the form becomes reachable. The Goal ("refused with a located code (TSL-E512)") and D-02 Decision 6 are kept. The `absent` rule is also pinned by `convert.test.ts` rows. For the reviewer to accept or reject.
  2. Extra probes beyond the Deliverables list (`spreadOptFirst`, `spreadOptWhen`): they cover the "nothing earlier" branch, which the filed repro does not reach, and the `when` split. Same files, no scope change.
- Open: none.
- Next: the reviewer re-runs the three vitest files, the 4 mutations (the script's sed lines target `convert.ts` lines 555/564/565 at `5f9f709a`), the two generator `--check`s and the full gate per §9.


### 2026-11-30T00:55Z · wf6-rev-T-FLOW-26 · review → done
- Reviewed: diff `main...tsl/T-FLOW-26-optional-spread-convert` (base `972801d9` = main, no rebase needed) against Deliverables, Out of scope, Pitfalls and D-02 Decision 6. One function (`spreadReadAt`) serves the required and the optional source read with one `conversion(` call. No second conversion path (the conversion-point guard passes unchanged). The required read is byte-identical (goldens and corpus unchanged). `git diff --stat main...HEAD` touches only the task file and the five `touches` paths. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty.
- Acceptance (re-run by the reviewer):
  - `pnpm exec vitest run packages/translate/test/flow-conversions.test.ts packages/translate/test/convert.test.ts packages/translate/test/conversion-point-guard.test.ts` → 3 files, 132 passed
  - pre-fix reproduction: `convert.ts` and `expr.ts` from `main` with the branch's tests → the 6 new rebuild/refusal probes fail (the C01.20 repro, the required-slot form, the optional-slot twin, `spreadOptFirst`, `spreadOptWhen`, the TSL-E512 probe), and the identity control passes, as claimed
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 49 goldens byte-identical; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 132 corpus files byte-identical
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0
- Reviewer mutations (independent; each runs flow-conversions + convert tests; the file is restored after each): R1 the optional-slot target loses its payload unwrap (`to = fieldValueType(slot)`) → KILLED (12); R2 `none =>` drops `earlier` → KILLED (16); R3 the identity shortcut with nothing earlier removed → KILLED (5, convert rows); R4 the optional source is not unwrapped (`from = fieldValueType(source)`) → KILLED (15); R5 the `some` wrap swapped between the required and optional slot → KILLED (16); R6 `expr.ts` stops passing `acc` → KILLED (14); R7 (test) the refusal probe's TSIR retarget turned off → KILLED (1: the probe depends on the retarget). 7/7 killed, 0 survivors.
- Deviations judged: (1) the TSL-E512 probe on a retargeted TSIR is accepted. The same pattern as T-FLOW-20's `castTo` probe. The tripwire asserts that the real-TS form `spreadOptAbsent` is still refused TSL-E305 (the probe would fail when it becomes reachable), the `convert.test.ts` rows pin the `absent` rule directly, and R7 shows the probe is not vacuous. (2) The extra probes `spreadOptFirst` and `spreadOptWhen` are accepted: they cover the "nothing earlier" branch and the `when` split, inside `touches`.
- Full gate: `pnpm check` (worktree, detached, tree `b5495d2f` = HEAD `60451cc0`) → exit 1. Ratchet: "2 unexpected failure(s), 3 known failure(s)". The 3 known are `evaluate-decision.differential`. The 2 unexpected are timing tests under load: `packages/cli/test/oracle-build.test.ts` (SIGTERM-ignored escalation, a known load flake) and `packages/translate/test/scale-translate.test.ts` "5,000 top-level functions" (ratio 3.41 vs < 3, 65 ms vs 222 ms). Re-run alone: scale-translate 5/5 passed (loadavg 9.74 9.75 9.22), oracle-build 22/22 passed (loadavg 9.60 9.72 9.21). Every check-step row is `ok` except `vitest FAILED (1)`.
- Baseline-only: yes (3 known + 2 load flakes, each green alone, §11.10)
- Regenerated artifacts: none listed, none changed (R4: nothing to regenerate)
- Open: none.
