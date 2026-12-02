---
id: T-P2-77
title: "A union alias collected before the union that has a nested field's record as a member maps that field to an anonymous record; the checker path later gives the variant record, so a function that narrows the alias gets a second same-shape union"
phase: P2
lane: front
status: done
owner: wf36-impl-T-P2-77
claimed_at: "2026-12-02T16:31:15Z"
size: S
priority: normal
depends_on: [T-P2-62]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/translate/test/alias-variant-order.test.ts"
  - "packages/translate/test/fixtures/alias-variant-order/**"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null
---

# T-P2-77 — a nested field's record does not depend on the declaration order of the unions

> **Status:** `review` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** T-P2-62 (wf30-impl-T-P2-62, 2026-12-01).

## Goal

The record a nested object field maps to is the same whether the union that has that record as a variant is declared before or after the alias that uses the field. Then a function that narrows the alias refs the alias's own union and no second same-shape union is emitted.

## Why (measured on the T-P2-62 branch, typescript@7.0.2)

`objectRecordOf` (T-P2-62: the one identity rule of the checker path and the Schema text path) resolves a field's fields to a collected union's VARIANT record (`variantRecordOf`) when one exists. The alias pass maps aliases in declaration order, so a variant that is collected LATER is not found yet:

```ts
export type WU = { _tag: "W"; inner: { _tag: "B"; m: string }; v: number } | { _tag: "Y"; m: number }
export type BU = { _tag: "B"; m: string } | { _tag: "X"; q: boolean }
export const wuOf = (n: number): WU => (n === 0 ? { _tag: "W", inner: { _tag: "B", m: "hey" }, v: 2 } : { _tag: "Y", m: n })
export const wuVal = (n: number): number => { const w = wuOf(n); return w._tag === "W" ? w.inner.m.length + w.v : w.m }
```

TSIR: `WUW.inner` refs the anonymous `Record_tagM-5e9246144bf4`; `wuVal`'s narrowed `w` maps (after every alias is collected) with `inner` → `BUB`, giving a second record `Record_tagInnerV-…`. With `BU` declared first, `WUW.inner` is `BUB` and nothing extra appears. The same holds on the Schema text path (`const WU = Schema.Union([TW, SY])` before `const BU = Schema.Union([SB, SX])`, `TW`'s field `inner: SB`): `WUW.inner` is the anonymous record and `wuVal` gets a synthesized `UnionWY-…`. Pre-existing on main for the TypeScript form; T-P2-62 made the Schema form agree with it, order included. Expected to be LOUD (a Lean type mismatch, as T-P2-62's probe measured), not a wrong value: confirm in real Lean.

## Instructions

1. Reproduce both forms (TypeScript and Schema) in real Lean against Node; red on main.
2. Make the identity order-free, e.g. collect union variants (the names and tag fields of every alias union) before mapping any alias's fields, or resolve a later-declared union on demand, whichever keeps the corpus byte-identical.
3. Corpus byte-identical (`gen-corpus-lean --check`, `gen-tsir-goldens --check`).

## Acceptance criteria

- [x] both orders agree with Node in the real Lean compiler, no synthesized second union — `pnpm vitest run packages/translate/test/alias-variant-order.test.ts`
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`
- [x] `pnpm check` exits 0 (full gate: train wf36-train-3)

## Out of scope

- Synthesized-name collisions (T-P2-51).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · wf30-impl-T-P2-62 · created
- Measured on `tsl/T-P2-62-schema-nested-record-identity` with a TSIR dump of both orders (TypeScript and Schema forms); see Why.

### 2026-12-02T18:20Z · wf36-impl-T-P2-77 · in-progress → review
- Did: `packages/front/src/types.ts` — the alias pass of `collectTypeDecls` registers every union alias (a `UnionType` target, or `typeof X.Type` of a `Schema.Union(` const: `isUnionAliasTarget`) as PENDING (`TypeMapCaches.pendingUnionAliases`, journaled, keyed by decl id, in declaration order). `objectRecordOf` asks `variantRecordOf(...) ?? pendingVariantRecordOf(...)`: an anonymous object with a literal (string/boolean) field that no collected union claims maps each pending union alias on TRIAL (checkpoint, map, `variantRecordOf`, rollback); the first that claims is mapped again for good (its own objects may then ask the aliases still pending, as at its own turn) and leaves the pending set, so its turn is skipped (`!pending.delete(id)`). A trial asks no further alias (`onDemandTrial`): one object costs at most one mapping per pending alias (nested trials are O(2^N), see the many-alias test). A non-claiming alias is rolled back and maps at its own turn exactly as before, so a module without the pattern maps byte-identically (corpus and goldens unchanged). `progress.current` names the alias being mapped and is handed back to the asking alias on return (panic attribution, `collectTypeDecls` set-aside). This is instruction 2's "resolve a later-declared union on demand" option.
- Red on main (instruction 1, real Lean + fresh Node, `alias-variant-order.test.ts` against `git show main:packages/front/src/types.ts`): extra unions `UnionWY-efaf3a532a37` (TypeScript form) and `UnionSWSY-2ac1974b6b16` (Schema form). LOUD, not a wrong value, as predicted: the TypeScript form is refused by the translator (`TSL-E512: function wuOf: result at body[0].value: UnionWY-… → WU has no conversion`, then TSL-E507 for wuVal/wuInnerTag); the Schema form reaches Lean and fails `Application type mismatch: … has type Union_WS but is expected to have type Union_UnionSWSYᵤ002D2ac1974b6b16`.
- Tests (new, `packages/translate/test/alias-variant-order.test.ts`, classified in `SPAWNING_TESTS`, membership-only hunk): (1) both orders × both forms (WU/BU later, KU/JU first, WS/SU Schema later), a 3-union chain AU→CU→EU where CU's OTHER variant has an EU-shaped field, and a later REFUSED union RU (symbol field, TSL-E102) that claims nothing: one union per alias, `WUW.inner`=`BUB`, `JUJ.inner`=`KUK`, `WSSW.inner`=`SUSB`, `AUA.inner`=`CUC`, `CUD.e`=`EUE`, the only anonymous record is `WRWR.inner`; 36 `#guard` rows (9 readers × 4 inputs) agree with Node in real Lean; (2) 20 union aliases with unclaimed tagged object fields: all typeOnly, unions in declaration order, under 60 s; (3) a checker panic (`1e999`) in WP after PU was mapped on demand for it refuses WP (TSL-E218), PU stays typeOnly.
- Acceptance:
  - `pnpm vitest run packages/translate/test/alias-variant-order.test.ts` → exit 0, 3 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → `138 corpus files byte-identical`
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 (a)/(b) path in the diff: `vitest.config.ts` change is a `SPAWNING_TESTS` entry only)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → `620 tasks valid` (1 warning: stale .plan/TRACKER.md, by design on a branch); `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → `51 goldens byte-identical`; gen-corpus-lean `--check` as above; `npx vitest run tests/vitest-projects.test.ts packages/translate/test/alias-variant-order.test.ts` → 9 passed.
- Pre-review gate: `npx vitest run packages/front` → 117 files, 7575 passed; `npx vitest run packages/translate` → 119 files, 2064 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` → exit 0 for each of 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 88-census-generality-fresh (one command each). Load was 20–70 during the runs (shared machine); no flake seen.
- Implementer mutations (each run with `alias-variant-order.test.ts`):
  - drop `?? pendingVariantRecordOf(...)` → test 1 (extra unions)
  - drop the `onDemandTrial` guard → test 2 (timeout, 240 s; exponential)
  - keep the trial mapping instead of rollback + remap → test 1 (`CUD.e` anonymous, extra union)
  - no rollback for a non-claiming trial → tests 1 and 2 (declaration order of unions)
  - `UnionType` not a candidate → test 1; `TypeQuery` not a candidate → test 1; `Schema.Union(` check inverted → test 1
  - drop `progress.current = asking` (hand back to the asking alias) → test 3 (PU refused TSL-E218 too)
  - survivors, equivalent on every reachable input: (a) the `tagged` precheck: without a literal string/boolean field `variantRecordOf` claims nothing, so every trial rolls back (cost only); (b) mapping an alias again at its turn after it was mapped on demand (`!pending.delete(id)` → `pending.delete(id)` without skip): the second mapping finds its union and records registered and writes the same alias entry (cost only); (c) not deleting at the turn (`pending.has` for `pending.delete`): an already-mapped alias left pending never claims on a later trial (its unions are already asked by `variantRecordOf` first) and is rolled back (cost only); (d) the `progress.current` write in the `isUnionAliasTarget` filter: it only reads node text (`schemaConstTextOf`), which no known input makes the checker panic on.
- Deviation (for the reviewer): an earlier draft's `!isDiagnostic(mapped)` guard on the claim was dropped for "whatever the trial registered decides", which is what the checker path sees after collection (a refused alias registers no union: the RU row pins it). A union alias refused only later (positivity, TSL-E109) now claims in both orders alike, so an alias using its variant is refused as a dependent in both orders (before: only when declared after it).
- Out of touches: none (`vitest.config.ts` is the `SPAWNING_TESTS` membership-only hunk, §8). No fixtures/README row: package-test fixtures, as T-P2-62's `schema-nested-record`.
- Open: none.


### 2026-12-02T19:45Z · wf36-rev-T-P2-77 · review → in-progress (changes requested)
- Reviewed `1941832b` (worktree `../tsl-T-P2-77`, not rebased: the verdict is a change request, so §9 step 5 was not run).
- Step 1: the diff is inside touches, plus the `SPAWNING_TESTS` membership-only hunk (§8). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing. The approach matches instruction 2 ("resolve on demand").
- Step 2 (acceptance): `npx vitest run packages/translate/test/alias-variant-order.test.ts` → 3 passed. With `main:packages/front/src/types.ts` swapped in → test 1 red: extra unions `UnionAA2-…`, `UnionCD-…`, `UnionSWSY-…`, `UnionWY-…`. A throwaway real-Lean probe on main shows TSL-E512 (`UnionWY-… → WU has no conversion`) and Lean `Application type mismatch`, so the failure is loud, as claimed. `gen-corpus-lean --check` → 138 byte-identical.
- Step 4 (cheap gates): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 620 tasks valid (stale-tracker warning only); `gen-tsir-goldens --check` → 51 byte-identical; `npx vitest run tests/vitest-projects.test.ts` → 7 passed.
- Step 3, reviewer mutations on `types.ts` (each run against `alias-variant-order.test.ts`):
  - the trial flag is never reset (`finally` body emptied) → killed by test 1
  - the claimant is mapped for good with `onDemandTrial = true` → killed by test 1
  - `return undefined` after the mapping for good → killed by test 1
  - no `pending.delete(id)` before the trial → survives; equivalent (while the flag is set, no ask reads the pending entry, and the rollback restores it)
  - **M15** `if (!claims) continue` → `return undefined` (stop at the first pending alias that does not claim) → **survives, NOT equivalent**
  - **M14** the `tagged` precheck accepts string literals only (drops `boolean`) → **survives, NOT equivalent**
  - **M1** pending aliases tried in reverse order (`[...pending].reverse()`) → **survives, NOT equivalent**
- Step 3, throwaway real-Lean probes (both orders, main vs branch, Lean `#guard` rows against Node):
  - order-free and green on the branch, red on main: an unrelated union `XU` between `WU` and `BU`; a boolean tag (`inner: { ok: true; v: number }`, `OB = { ok: true; … } | { ok: false; … }`); two later claimants `BU` and `CU`.
  - mutation kills: **M15** turns the in-between case red again (`WUW.inner` anonymous, Lean status 1). **M14** turns the boolean case red again. **M1** makes `WUW.inner` = `CUB` with `WU` first but `BUB` with `WU` last, which breaks order-freedom without any loud failure.
  - generic union alias (`BG<T>`, TSL-E122), a mutually recursive `BU ∋ { w: WU }`, and overlapping variants across `XU`/`BU`: the branch gives the same result in both orders; the remaining Lean failures (`buVal`, `xuVal`) also occur on main in the other order (outside this task).
- **Regression (deviation 1 does not hold):** a union refused later by positivity (TSL-E109), with `WU` declared FIRST:
  ```ts
  export type WU = { _tag: "W"; inner: { _tag: "P"; m: string } } | { _tag: "Y"; m: number }
  export type PU = { _tag: "P"; m: string } | { _tag: "N"; f: (x: PU) => number }
  export const wuOf = (n: number): WU => (n === 0 ? { _tag: "W", inner: { _tag: "P", m: "hey" } } : { _tag: "Y", m: n })
  export const wuVal = (n: number): number => { const w = wuOf(n); return w._tag === "W" ? w.inner.m.length : w.m }
  ```
  On main: `WUW.inner` = anonymous `Record_tagM-3d0025df08ce`, no synthesized union, Lean status 0, agrees with Node. On the branch: `WUW.inner` = `PUP`, while the checker path still maps `wuOf`'s object to the anonymous record and synthesizes `UnionWY-95dc7cf02ffd`, which gives `TSL-E512: function wuOf: result … UnionWY-… → WU has no conversion` and `TSL-E507` for `wuVal`. `WU` stays `typeOnly`. It is not "refused as a dependent" as the handoff says. So the checker path does NOT see PU's variant after collection. The branch carries main's broken PU-first behaviour over to the order that worked. Declared PU first, the case is red on main and on the branch alike.
- Findings (to fix before the next review):
  - [ ] **F1 (regression):** a union alias that is refused later by positivity (TSL-E109) must claim nothing in EITHER order, which is what the checker path sees: `WUW.inner` stays the anonymous record and the readers agree with Node in real Lean, in both orders. Add the example above, in both orders, to the fixture and the Lean rows. Fix the deviation-1 text in the handoff: the asking alias is not refused as a dependent. If making the PU-first order (already red on main) green is out of reach in this task, at least do not regress the WU-first order, and file the PU-first order per §6.5.
  - [ ] **F2 (test gap, M15):** add a fixture case with a non-claiming union alias declared between the asking alias and the claimant (for example `WU`, `XU = { _tag: "P"; k: number } | { _tag: "Q"; q: boolean }`, `BU`). Today every claimant is the next pending alias.
  - [ ] **F3 (test gap, M14):** add a boolean-tagged later union (`inner: { ok: true; v: number }` against `OB = { ok: true; v: number } | { ok: false; e: string }`). The handoff argues the `tagged` precheck is equivalent when removed, but narrowing it is not: no test pins boolean tags.
  - [ ] **F4 (test gap, M1):** add two later unions that both claim the field's shape (`BU`, `CU` both with `{ _tag: "B"; m: string }`), with an assertion that `WUW.inner` is the first-declared claimant's record (`BUB`), as in the `WU`-last order.
  - [ ] After the fix, re-run the pre-review gate (front and translate suites, check-steps 71–75) and record each new mutation → killing test.
- baseline-only: n/a (no full run; changes requested before §9 step 5).

### 2026-12-02T20:45Z · wf36-impl-T-P2-77 · in-progress → review
- Did (findings of wf36-rev-T-P2-77):
  - **F1** `packages/front/src/types.ts`: a union whose variant record an object type claimed during collection is recorded (`TypeMapCaches.claimedUnions`, journaled, written by `variantRecordOf`). After a collection pass, `collectTypeDecls` looks for claimed unions the pass refused (gone from `decls`: positivity TSL-E109, a transitive refusal). If it finds any, it rolls the pass back, marks them unclaimable (`unclaimableUnions`, not journaled, skipped by `variantRecordOf`) and runs the pass again (the loop that already sets panicking declarations aside). Each retry adds at least one union, so the loop ends. A union refused later therefore claims nothing in EITHER order, which is what the checker path sees once the refusal has removed it. This also fixes the PU-first order, which was already red on main, so nothing is filed for it. A module with no claim on a later-refused union runs one pass, as before (corpus and goldens byte-identical).
  - **Deviation text corrected** (the handoff log is append-only, so the correction goes here): the deviation in the 18:20Z entry is wrong. A union alias refused only after the alias pass did NOT make the asking alias "refused as a dependent". On `1941832b`, the WU-first order regressed: `WUW.inner` = `PUP`, the checker path synthesized `UnionWY-…`, and the result was TSL-E512/E507 (reviewer's measurement). After the fix, such a union claims nothing in either order: the field is the anonymous record, the asking alias stays `typeOnly`, and its readers agree with Node in real Lean.
  - Fixture rows (`input.ts`, all in Lean `#guard` rows against fresh Node): **F1** `WV` before `PU` and `PV` before `VW` (PU/PV recurse through a function field, TSL-E109): `WVV1.inner` and `VWU1.inner` are anonymous records, `wvOf`/`vwOf`/readers extracted. **F2** `WX`, then the non-claiming `XU` (same tag `XB`, other fields), then the claimant `XC`: `WXX1.inner` = `XCXB`. **F3** boolean tag `WO` / `OB = { ok: true; v } | { ok: false; e }`: `WOO1.inner` = `OBTrue`. **F4** two later claimants `BB1`, `BB2`: `WBB1.inner` = `BB1BB`, the same as `WC` declared after `BC1` and `BC2` (`WCC1.inner` = `BC1BC`). The refused list is now RU E102, PU E109, PV E109. 17 readers × 4 inputs = 68 `#guard` rows.
  - Found while writing F1 and already filed (not fixed here): a tag spelled like a type alias name (`_tag: "PV"` next to `type PV`) refuses the function that builds the object with the alias's refusal. This is T-P2-78 (`propertyNameOf(at)` lookup of a string literal node). The new rows use tags that are not alias names.
- Red before the fix: `alias-variant-order.test.ts` with `main:packages/front/src/types.ts` → test 1 red (31 unions vs 23); with `1941832b:packages/front/src/types.ts` (the reviewed branch) → test 1 red (25 unions: the F1 regression).
- Acceptance:
  - `npx vitest run packages/translate/test/alias-variant-order.test.ts` → exit 0, 3 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → `138 corpus files byte-identical`
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 (a)/(b) path in the diff)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → `620 tasks valid` (1 warning: stale .plan/TRACKER.md, by design on a branch); `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → `51 goldens byte-identical`; gen-corpus-lean `--check` as above.
- Pre-review gate: `npx vitest run packages/front` → 117 files, 7575 passed; `npx vitest run packages/translate` → 119 files, 2065 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` → exit 0, `all steps passed`, for each of 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 88-census-generality-fresh (one command each). Load average was 21–45.
- Mutations (each run against `alias-variant-order.test.ts`; all killed by test 1):
  - reviewer's M1: pending aliases tried in reverse order → field assertion (`WBB1.inner` = `BB2BB`)
  - reviewer's M14: `tagged` precheck narrowed to string literals → union count (24: a second union for `WO`)
  - reviewer's M15: `if (!claims) continue` → `return undefined` → union count (24: a second union for `WX`)
  - N1: drop the `unclaimableUnions.has` skip in `variantRecordOf` → union count (25)
  - N2: drop the `claimedUnions.add` record → union count (25)
  - N3: never retry (`if (refusedClaims.length > 0)` → `if (false)`) → union count (25)
  - N4: retry by `break` without marking unclaimable → union count (15)
  - N5: refused-claim filter inverted (`!decls.has` → `decls.has`) → union count (25)
  - survivor, defensive: the `!unclaimableUnions.has(id)` clause of the refused-claim filter. An unclaimable union is never claimed again, and a pass's claims are rolled back with the pass, so the clause only matters for a refused union claimed before the checkpoint. That cannot happen: after a collection a refused union is out of `unions()`. The clause keeps the loop finite whatever `claimedUnions` holds.
- Out of touches: none (`vitest.config.ts` unchanged since the first review, still the `SPAWNING_TESTS` membership-only hunk).
- Open: none.

### 2026-12-02T21:30Z · wf36-rev-T-P2-77 · review (approved (train))
- Reviewed `2412b27d`/`e9ba2b2e`, rebased onto `main` `feecd8a7` (plan-only commits; clean rebase, new head below). No regenerated artifact is listed in touches, so R4 regenerates nothing; byte-identity is shown by the `--check` gates below.
- Step 1: diff inside touches plus the `SPAWNING_TESTS` membership-only hunk (§8; not a §7 (a)/(b) path, so no solo exception: train). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. All four findings F1–F4 addressed: F1 by a retry of the collection pass with refused-claimed unions unclaimable (reuses the panic set-aside loop; terminates because each retry adds a union); F2/F3/F4 fixture rows present with field assertions. The corrected deviation text is accurate (reproduced below). Deviation "retry rather than a trial-time guard" accepted: it also covers transitive refusals (probe P2 below).
- Step 2 (acceptance, from the branch): `npx vitest run packages/translate/test/alias-variant-order.test.ts` → 3 passed. Red checks: with `main:packages/front/src/types.ts` → test 1 red (31 unions vs 23); with `1941832b:packages/front/src/types.ts` → test 1 red (25 vs 23: the F1 regression). `gen-corpus-lean --check` → 138 corpus files byte-identical. `pnpm check exits 0` → left to the merge train (§9.1).
- Step 3, reviewer mutations on `types.ts` (each against `alias-variant-order.test.ts`):
  - retry check disabled (`refusedClaims.length > 0` → false) → killed, test 1 (25 unions)
  - `progress.current = asking` dropped → killed, test 3 (PU refused)
  - for-good mapping then `return undefined` → killed, test 1 (30 unions)
  - retry without `rollbackTypeMap(ctx, checkpoint)` → survives the test; a TSIR dump of the fixture differs only in the ORDER of record declarations (`Record_tagM-3d0025df08ce` and `PUP` move), no identity or outcome change. Non-blocking: the rollback is the obviously correct form (as the panic path), and order is not asserted.
  - `claimedUnions` not journaled (trial claims leak) → survives; TSIR dump byte-identical. Equivalent: a trial claim is always followed by the for-good mapping, which claims the same union again.
  - mark only the first refused claim unclaimable per retry → survives; TSIR dump byte-identical. Equivalent (one more retry per union, cost only).
  - `!unclaimableUnions.has(id)` clause of the filter dropped → survives; agrees with the implementer's "defensive" justification (an unclaimable union is never claimed again).
- Step 3, throwaway real-Lean probes (both orders, branch vs main; probe files removed): P1 `PU = {P, m} | {N, f: (x: WU) => number}` (claiming it puts WU and PU in one block) and P2 a union `TU = {T, m} | {TN, n: NU}` refused transitively through a positivity-refused `NU`, used as `WT.inner`. Branch: one union per alias, readers `wuVal`/`wtVal` agree with Node (6 `#guard` rows, Lean status 0) in BOTH orders; `WUW1.inner` = `PUP` in both, `WTT1.inner` anonymous in both. On main: a synthesized `UnionW1W2-…` (WU first) or `UnionT1T2-…` (PU/TU first) and Lean status 1 in both orders. So the retry also fixes the transitive case.
- Step 4 / pre-merge gate on the rebased tree: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → `620 tasks valid` (1 warning: stale .plan/TRACKER.md, by design on a branch); `gen-tsir-goldens --check` → 51 goldens byte-identical; `gen-corpus-lean --check` → 138 byte-identical; `npx vitest run tests/vitest-projects.test.ts packages/translate/test/alias-variant-order.test.ts` → 10 passed; `npx vitest run packages/front` → 117 files, 7575 passed; `npx vitest run packages/translate` → 119 files, 2065 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` → `all steps passed` for each of 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 88-census-generality-fresh (one command each). Load average 20–77 during the runs; no failure.
- baseline-only: n/a (no full run here; the train runs the full gate).
- Verdict: approved (train).
train: ready

### 2026-12-02T21:40Z · wf36-train-3 · review → done
- full gate: train wf36-train-3, `pnpm check` on stack top `06675dd3` (= this branch on `main` `feecd8a7`, no rebase needed, no regenerated artifact listed so R4 regenerated nothing) → exit 1, baseline-only: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests, plus 1 load flake: `packages/front/test/scale-sweep.test.ts` > "10,000 interfaces, each with an object literal of its record, are extracted within 20 s" took 20535 ms under load (loadavg 20-25 during the run). Re-run alone (§11 rule 10): passed, 10.6 s (loadavg 22.08 22.75 24.10); two more runs on the branch 10.99 s / 10.48 s, and with `main:packages/front/src/types.ts` 11.11 s / 11.29 s, so the branch does not slow it. Ratchet: 13883 tests, 0 other unexpected failures; vitest was the only failed step.
- Ticks the "`pnpm check` exits 0" acceptance line. Status done; merged by the train (§9.1).
