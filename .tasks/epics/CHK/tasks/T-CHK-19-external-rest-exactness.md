---
id: T-CHK-19
title: "Record external rest parameters exactly or refuse by kind: tuple-intersection, readonly and branded rests; a discriminating union-of-tuples case; one answer for an id listed with different params"
phase: CHK
lane: front
status: done
owner: impl-T-CHK-19
claimed_at: 2026-10-05T12:17Z
size: M
priority: critical-path
depends_on: [T-CHK-18, T-P0-67, T-CHK-06]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/externals-params.test.ts"
  - "packages/front/test/fixtures/externals-params/**"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.16, C09.17]
fulfils: []
relates: [T-CHK-18, T-CHK-17, T-CHK-08, T-CHK-13]
---

# T-CHK-19 — Record external rest parameters exactly or refuse by kind

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-CHK-18 handoff and review gaps (1), (2), (3).

## Goal
`externalParameters` (`packages/front/src/lower/module.ts`) never records a parameter list narrower than the real call: every rest shape is either recorded exactly or refused by kind with a located diagnostic. The union-of-tuples branch is observable by a test, and the one-id-many-param-lists case has a decided, tested behaviour.

## Why
- **Soundness (C09.16).** A rest typed as a tuple intersected with an object, `...a: [number, string] & {tag: 1}`, is not a tuple type to the adapter (`tupleElements` is `undefined`, `typeFacts` has `intersection`), so it falls to the array fallback and records `[array<num>]`: the second element (a string) is not modelled, so a recorded external is narrower than the call. Probe the neighbours too: `readonly [number, string]` rest, `[number, string] & {}`, a branded tuple (`[number, string] & Brand`), an intersection of two tuples, an alias of each, an array intersected with an object, and a generic `T extends [number, string]` rest instantiated at a call.
- **Test evidence (C09.17a).** In T-CHK-18 the mutations `every` -> `some`, `parts.length > 1` -> `> 0` and "branch removed" on the union-of-tuples rest all survive because the array fallback yields the same `array<opaque>` on the fixture. A fixture where the fallback differs is needed (for example a union whose members are both tuples but where the fallback would record the first member's element type, or one member is an array and the other a tuple).
- **Duplicates (C09.17b).** `seen` in `lowerTopLevel`'s walk is per declaration, so a module's `externals` can list one id several times with different `params` (a generic rest at different instantiations: `genericRest(1, "x")` in one function, `genericRest(true)` in another). A consumer keyed by id (`translation.ts`, `externals.ts`) gets last-wins.

## Findings addressed
- C09.16: the intersection rest and its neighbours recorded exactly or refused by kind.
- C09.17: the union-of-tuples case pinned; the duplicate-id case determined and fixed or documented and tested.

## Decision
- D-09: the adapter returns decoded values; a shape the adapter cannot decode is refused or recorded exactly, never approximated narrower.

## Read first
- `packages/front/src/lower/module.ts#externalParameters` and the walk that calls it (`seen`, `emitted`, `externals.push`).
- T-CHK-18's handoff (probes, the documented union over-approximation) and `packages/front/test/externals-params.test.ts`.
- Consumers of `TsirModule.externals`: `packages/translate/src/translation.ts:266`, `packages/translate/src/externals.ts`; check whether any reads `params` by id (D-05 id grammar).

## Deliverables
- `module.ts`: for each probed shape above, the recorded list is exact (a tuple intersection is decoded through its tuple member when sound) or the declaration is refused with a located code from the existing set (choose from `spec/components/008-tsl-diagnostics.md`; adding a code is a CCR and is avoided if one fits). The decision per shape is a table in the handoff and in the doc comment of `externalParameters`.
- A fixture where the union-of-tuples branch and its array fallback record different lists; tests assert the exact list.
- Duplicate ids: determine by reading the consumers whether last-wins can change any emitted Lean or report. Either (a) fix: one entry per id (merge by widening params to the shared shape, or keep the first and record that later instantiations are covered because the consumers read only `id`/`origin`), with a test; or (b) document the invariant "consumers read only `id`" in the doc comment and pin it with a test that two instantiations produce byte-identical translation. The choice and the evidence are recorded in the handoff.
- Every new read is `certain`-wrapped and made for any rest type, so the lower-panic sweep reaches it (extend `BARE`/`UNREACHED` only with a stated reason).

## Tests replaced (deleted / moved)
- **New at the interface:** `externals-params.test.ts` cases for each probed shape and the duplicate-id decision.
- **Deleted:** none.
- **Kept unchanged:** T-CHK-17 and T-CHK-18 cases.

## Acceptance criteria
- [x] Every probed intersection, readonly and branded rest is recorded exactly or refused by kind — `pnpm vitest run packages/front/test/externals-params.test.ts` passes
- [x] Mutations `every` -> `some`, `parts.length > 1` -> `> 0` and removing the union branch each fail a test; killed or justified in the handoff
- [x] The duplicate-id behaviour is pinned by a test
- [x] Cheap gate: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, generators `--check`, affected vitest, census `cmp` vs a clean main worktree
- [x] If goldens, corpus or digest change, they are regenerated by their generators in D-11 order and justified

## Pitfalls
- The union-of-tuples over-approximation was chosen in T-CHK-18 as documented; a new fixture that exposes a difference may need that decision revisited, not silently kept.
- The `variadic` element branch stays untestable until spread of tuples lowers (T-CHK-18 gap 4); do not scope it here.

## Out of scope
- `declIdFor` absolute-path fallback (T-CHK-11).
- Lowering spread of tuples.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T14:40Z · impl-T-CHK-19 · claimed → review
- Did: `packages/front/src/lower/module.ts`. (1) `externalParameters` decides every rest shape (table in its doc comment): a tuple behind `readonly`, an alias, an instantiated `T extends [A, B]`, or intersected with an object or a brand (`[A, B] & {tag: 1}`, `[A, B] & Brand`, `[A, B?] & Brand`, `Pair & Brand`, `[] & Brand`) is decoded through its ONE tuple member, exact (was `[array<num>]`, narrower than the call, for the object/brand/alias-brand/optional forms); `[A, B] & {}` and `[A, B] & [A, B]` are reduced by the checker to the tuple; an array behind an object or `readonly` stays the exact element list; an intersection of two tuples (`[number, ...string[]] & [number, string]`) or of a tuple and an array (`[number, string] & readonly string[]`) is REFUSED `TSL-E214` at the call (existing code; no CCR; `externalParameters` and `collectExternals` now return a `Diagnostic`, both call sites refuse the declaration). (2) The union branch now fires for a union with ANY tuple-ish member (`[number, string] | number[]` used to record `array<num>`, hiding the string) and is tested before any decoding. (3) New `oneEntryPerExternal`/`widenExternal`: a module lists an id once; instantiations widen (equal stay, differing positions and results `opaque`, differing arities one `array<opaque>`). Fixtures: `pkg-src/index.d.ts` (+20 declarations), new `pkg-input-rests.ts` (one function per call so a refusal is local). Tests: 5 new `it`s in `externals-params.test.ts`. Regenerated: one golden, one Lean corpus file, the digest.
- Duplicate-id evidence (option a, not b): consumers of `TsirModule.externals`: `translation.ts:266` reads only `id` and writes one `-- extern <id>` line PER ENTRY; `renderExternal`/`renderExternalTemplate` read `params` but only `guard.test.ts` calls them; `externalSignature` keys the Lean `opaque` by call site, not by this record; `check-assumptions.mjs` reads a span that the schema does not have. So last-wins changed no Lean semantics, but a repeated id WAS observable: the committed golden `apps__number-guard-erasure` listed `x:es/NumberConstructor#isInteger` twice and its Lean file carried the duplicate comment line. Chose (a) with widening, not "keep first" (keeping the first would re-introduce a record narrower than the second call).
- Probed shapes (real compiler, throwaway probe deleted): table above. Generic `constrainedRest(1, "x")` records the literal types `lit 1, lit "x"` (the resolved instantiation, as T-CHK-18 documented); the module-level merge widens them.
- Acceptance: `pnpm vitest run packages/front/test/externals-params.test.ts` exit 0 (11 tests). `pnpm typecheck:packages` exit 0. `node scripts/check-front-hygiene.mjs` exit 0. `node scripts/check-plan.mjs` exit 0 (427 tasks). `node scripts/gen-tsir-goldens.mjs --check`, `gen-corpus-lean --check`, `gen-loop-examples --check`, `gen-lean-grids --check`, `gen-lean-tokens --check` all exit 0 (after regeneration; run with `node --experimental-strip-types`). `pnpm vitest run packages/front packages/translate tests/vitest-projects.test.ts tests/test-tree-purity.test.ts` exit 0 (120 files, 4791 tests; includes lower-panic 84 and opaque-call-guard). `pnpm vitest run packages/cli/test/verify.test.ts packages/cli/test/analyze.test.ts` exit 0 (49). Census: `node scripts/tsl-census.mjs` exit 0 on this tree and on a clean detached worktree at the claim-base 664baea1 (removed after); `cmp .reports/tsl/census/qadi.json` identical (exit 0), `qadi-e2e.json` identical. The census wrote 42 files under `../qadi/node_modules/.cache/tsl-census/` (known T-TRK-16) and nothing else under `../qadi`. Full `pnpm check` not run: diff touches no scripts/**, vitest config, package.json, lockfile, lakefile, toolchain or schema.ts.
- Tree: see the commit; base 664baea1 (main with the T-CHK-11 claim).
- Baseline-only: no (cheap gate; reviewer's full run pending).
- Probes: 12 mutations on the final code, all killed by `externals-params.test.ts`: union `some`->`every` (old `every`->`some`, same line), `>1`->`>0` (killed by the tuple-rest and empty-rest tests because the union test now runs before decoding), union branch removed, two-tuple refusal off, tuple+array refusal off, intersection not decoded, no merge, widen keeps first, widen same arity always array, result not widened (first survived: fixture results were all `void`; added `pickRest`, then killed), empty tuple not decoded. Survivors: none. `certain` removal is covered by the lower-panic source scan (the new `typeText` read is made for every rest type so the sweep reaches it; no BARE/UNREACHED entry).
- Regenerated artifacts: changed, justified. TSIR golden `apps__number-guard-erasure` (duplicate external entry removed), Lean `NumberGuardErasure.lean` (duplicate `-- extern` comment line removed), digest: only `report.sha256` changed; claims part (`jq '{verdict, steps, summary, register, theorems}'`) is byte-identical to main (md5 equal). Order: goldens, corpus, digest.
- Flakes: none (load 14 to 17). `.reports/tsl/verify/` is untracked generator output and not committed.
- Evidence: this commit.
- Deviations: (1) `touches` amended per §6.3/R1 with the three regenerated artifacts. (2) The refusal code is `TSL-E214` (the type-mapper-only `TSL-E115` is not constructible from the lowering context, and `types.ts` is outside `touches`); `008-tsl-diagnostics.md` row E214 is generic ("unsupported expression form"), so no spec change. (3) The union rule widened from "every member a tuple" to "any member tuple-ish" because the mixed tuple/array union was itself narrower under the fallback; T-CHK-18's documented decision is revisited, not kept silently.
- Open: (a) a spec doc row naming "external rest parameter intersecting tuples" under E214 would help users; needs a CCR, not filed. (b) the `variadic` element branch remains untestable (T-CHK-18 gap 4). (c) a union of intersections whose tuple member is hidden behind a type parameter is not probed beyond the instantiated case.
- Next: reviewer re-runs the generators in order (goldens, corpus, digest) after rebasing and compares the digest claims part.

### 2026-10-05T15:20Z · reviewer · review → in-progress (changes requested)
- Re-ran at 69d85eab, all unpiped: `pnpm vitest run packages/front/test/externals-params.test.ts` exit 0 (11); `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0; the five `gen-*.mjs --check` 0; `pnpm vitest run packages/front packages/translate tests/vitest-projects.test.ts tests/test-tree-purity.test.ts` 0 (120 files, 4791); `pnpm ts-lean verify --gate ...` 0, digest file unchanged, claims part md5 equal to main. Golden/corpus diff confirmed to be only the dropped duplicate entry / `-- extern` line. Consumers of `module.externals` re-grepped (translation.ts:266 id only; externals.ts renderExternal* test-only; smt/drt/cli read none): the id-only claim holds. Census cmp, mutations and the full gate not repeated because of the finding below.
- Throwaway probes (deleted): tuple behind readonly/brand/`& {tag:1}`/labelled/`[] & Brand`/optional/triple intersection, arrays behind object/readonly, unions mixing tuple/array/optional/rest/readonly/branded/empty, generic `T extends [A]|[B,B]`, overloads (`ov`: void vs number widens to opaque), different arities (array<opaque>), refusals in a const and inside a lambda: all correct. E214 is acceptable (spec 008 row is the generic "unsupported expression form"; no better existing expr-level code).
- FINDING 1 (soundness, blocks): `collectExternals` still keeps FIRST-WINS INSIDE ONE DECLARATION (`emitted.has(id) && !seen.has(id)` then `seen.add(id)`), so `oneEntryPerExternal` never sees the second call and the module record is not the widening of every instantiation, contradicting its doc comment. Reproduced: `function g(x: number, y: string){ s.ident(y); s.ident(x) }` records `ident [str] -> str` (the call `ident(x)` is `[num] -> num`); `function h(x: number, y: string){ s.genArr(x); s.genArr(y, y) }` records `genArr [num]` (arity 1, the second call has 2). Same defect class as C09.16 (record narrower than the call).
- Checklist:
  - [x] `collectExternals`: register EVERY call node of an emitted id (drop the per-declaration `seen` skip, keep the "emitted id with no call node fails loudly" check via a separate set), let `oneEntryPerExternal` widen; examine every call for the E214 refusal.
  - [x] Add a fixture case with two calls of one generic id inside ONE function (both orders; different arity), assert the widened entry (`ident` -> opaque params/result; `genArr` -> `array<opaque>`); ensure the new test fails if the skip is restored.
  - [x] Regenerate goldens, corpus, digest in D-11 order if any changes (more widening may move other goldens); justify in the handoff; re-run census cmp and the mutation set (including a mutation restoring the `seen` skip) on the final tree.
- Gaps to file (not filed): none beyond the implementer's open items; a spec row naming E214 for the external-rest intersection would need a CCR.

### 2026-10-05T15:10Z · impl-T-CHK-19 · in-progress → review (review findings fixed)
- Did: `packages/front/src/lower/module.ts`. `collectExternals` registers EVERY call node of an emitted id (the `!seen.has(id)` skip is gone) and examines each for the E214 refusal; the "emitted id with no call node fails loudly" check stays, through the `seen` set that now only records ids. `oneEntryPerExternal` now groups by id and widens ONCE over all entries (`widenExternals`). The reviewer's pairwise `widenExternal` was found non-associative while writing the module-level test: `[num]`, `[str, str]`, `[num]` folded to `array<opaque>` and then to `[opaque]` (a one-position list for a two-argument call). Folding over the whole group fixes it (equal everywhere stays; same arity widens per position; any arity difference is one `array<opaque>`). Fixtures: `ident`, `genArr`, and overloaded `refusedLater` (second overload refusing) in `pkg-src/index.d.ts`; six functions in `pkg-input-rests.ts` (`sameFnIdent{StrNum,NumStr}`, `sameFnGenArr{ShortLong,LongShort}`, `secondCallRefused`). Tests (3 new `it`s, 14 in the file): module-level widening (`ident` -> `[opaque] -> opaque`, `genArr` -> `[array<opaque>]`, one entry each, four functions interleaving both orders); each of the four bodies alone in a one-function module records an identical entry per order pair; the second call of an id being the refused one refuses the declaration and registers no external. The existing refusal test now expects a third E214 (`secondCallRefused`).
- Acceptance (unpiped): `pnpm vitest run packages/front/test/externals-params.test.ts` exit 0 (14). `pnpm typecheck:packages` 0. `check-front-hygiene` 0. `check-plan` 0. Five `gen-*.mjs --check` (tsir-goldens, corpus-lean, loop-examples, lean-grids, lean-tokens) all 0. `pnpm vitest run packages/front packages/translate tests/vitest-projects.test.ts tests/test-tree-purity.test.ts` 0 (120 files, 4794; includes lower-panic and opaque-call-guard). Census on this tree exit 0 and on a clean detached worktree of main (cd372cc4) exit 0; `cmp qadi.json` 0 and `cmp qadi-e2e.json` 0. The census wrote only under `../qadi/node_modules/.cache/tsl-census/` (known T-TRK-16; 43 files present, overwriting existing cache); nothing else under `../qadi`. Full `pnpm check` not run (diff touches no scripts/**, vitest config, package.json, lockfile, lakefile, toolchain or schema.ts).
- Regenerated artifacts: NONE moved (all generators `--check` exit 0 on the new tree), so no golden, corpus or digest change; the claims-part claim is therefore unchanged by construction.
- Probes (mutations on the final code, `externals-params.test.ts`): restore the `!seen.has(id)` skip KILLED (3 tests); widening dropped (keep the first entry) KILLED (3); refusal skipped on a repeated id KILLED (1). First attempt at the refusal mutation was malformed (survived); redone as "ignore the diagnostic when the id was already seen" and killed. Earlier 12 mutations unaffected (same assertions). Survivors: none.
- Deviations: widening restructured from pairwise to group-wide (above); `touches` unchanged.
- Open: unchanged from the previous entry (E214 spec row needs a CCR; `variadic` branch untestable).
- Next: reviewer re-check.

### 2026-10-05T15:30Z · reviewer-2 · review → done (approved)
- Re-ran at adc25957 (rebased onto main 4264978d; main's new commits are plan-only), all unpiped: `externals-params.test.ts` exit 0 (14); `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0; five `gen-*.mjs --check` 0 (before and after rebase); `pnpm vitest run packages/front packages/translate tests/vitest-projects.test.ts tests/test-tree-purity.test.ts` 0 (120 files, 4794; includes lower-panic and opaque-call-guard); `pnpm ts-lean verify --gate` 0 and its digest byte-equal to the committed one; claims-part jq diff vs main empty (only `report.sha256` differs, justified by the removed duplicate entry). Census on this tree and on a clean main worktree (4264978d): exit 0 both, `cmp qadi.json` 0 and `cmp qadi-e2e.json` 0. Census wrote only 42 files under `../qadi/node_modules/.cache/tsl-census/` (known T-TRK-16). Full `pnpm check` not run (diff touches none of the §7 triggers).
- Independent probes: same id several times in one function, across functions, across modules, in branches/loops, in an arrow-only module (both widen to opaque); exhaustive permutations of 8 call sets (ident x3 types, genArr arity 0/1/2, overload void/num/str result mixes with repeats, all-equal sets stay exact) are order-independent in one function and across functions; single call stays exact; a refusing call first, second, in a branch, in another function of the same module (only the refusing declaration is refused; others keep their entries); spread/ternary/lambda-in-function are refused earlier (E214/E103, pre-existing). Earlier-round shapes intact (tests).
- Mutations (module.ts, run against externals-params): restore `seen` skip KILLED(3), keep first entry KILLED(3), `every`->`some` on arity KILLED(3), result not widened KILLED(3), per-position widen compares only ends KILLED(2), group>2 not widened KILLED(2), drop `seen.add` (loud check fires) KILLED(11). Survivors: the unreachable `throw` itself replaced by a no-op (no test reaches it; pre-existing since T-BUG-06; justified: unreachable by construction).
- Gaps to file (not filed): (1) test for the unreachable internal-error throw of collectExternals; (2) spec 008 row naming E214 for an external rest intersecting tuples (CCR); (3) `variadic` branch still untestable (T-CHK-18 gap 4).
