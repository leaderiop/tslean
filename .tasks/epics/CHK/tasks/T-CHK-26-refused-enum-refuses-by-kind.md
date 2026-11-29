---
id: T-CHK-26
title: "A refused non-string enum refuses by kind in the type mapper, even when the enum is declared in the project"
phase: CHK
lane: front
status: done
owner: wf-impl-T-CHK-26
claimed_at: 2026-11-29T10:00:51Z
size: S
priority: normal
depends_on: [T-CHK-11, T-CHK-13, T-CHK-24, T-CHK-25]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/types.test.ts"
  - "packages/front/test/types-detached.test.ts"
  - "packages/front/test/fixtures/types/**"
  - "packages/front/test/fixtures/expr/input.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.26]
fulfils: []
relates: [T-CHK-02, T-CHK-11, T-CHK-24]
---

# T-CHK-26 — a refused enum refuses by kind, before the declaration-id lookup

> **Filed 2026-10-05 under PROTOCOL §6.5** (`[filer-constraint]`), from the T-CHK-02 handoff note and a T-FLOW-11 review remark. Pre-existing on `main`; T-CHK-11 and T-CHK-24 touch `types.ts`, so this task follows both (V8).

## Goal
In the checker-type mapping path (`types.ts` `mapCheckerType`, ~line 915) consult `refusedEnums` before `ids`, so a refused non-string enum declared in the project maps to its `TSL-E114` diagnostic at every reference site and never to a `ref` whose declaration is absent.

## Why
`ids.get(typeName)` is read first and returns a `ref`; the `refusedEnums.has(typeName)` branch is only reached when the id is absent. A multi-member numeric enum declared in the project is refused at collection but its name can still be in `ids`, so `mapType` of a field of that type yields a `ref` to an unregistered declaration (the T-CHK-02 handoff records it: only a single-member enum collapses to a literal that re-refuses). No unsound effect was found (the holding record is refused with the enum at collection), but a dangling `ref` is an invariant violation that a later consumer can trip over.

## Findings addressed
- C09.26: closed (refusal by kind, ordering fixed, test added).

## Decision
- D-09 (the type mapper refuses by kind what it cannot model).

## Deliverables
- `types.ts`: move the `refusedEnums` check before the `ids` lookup (or drop the name from `ids` when the enum is refused at collection); keep the located `TSL-E114`.
- Tests (`types.test.ts`, `types-detached.test.ts`, fixture): a multi-member numeric enum, a heterogeneous enum and a `const enum`, each used as a record field, a function parameter and a union member; assert `TSL-E114` at the reference and no `ref` to an absent declaration (every `ref` in the mapped result resolves in `declarations`); a string enum and a single-member enum controls unchanged; the detached mode answers as a fresh context.

## Acceptance criteria
- [x] The new rows fail on main and pass after — `pnpm vitest run packages/front/test/types.test.ts packages/front/test/types-detached.test.ts` → pass
- [x] Mutation: restoring the old order is killed by a named test
- [x] `node scripts/check-plan.mjs` exits 0; cheap gate (typecheck:packages, check-front-hygiene, generators --check, affected vitest)

## Pitfalls
- A TSIR golden or the digest may move if a program's refusal surfaces change; regenerate through the generators in D-11 order and justify.

## Out of scope
- Supporting numeric enums (not planned); alias-ordering of `aliases` (T-CHK-11).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T10:43Z · wf-impl-T-CHK-26 · in-progress → review
- Did: `packages/front/src/types.ts`: collection pass 3 drops a refused non-string enum's name from `ids` (pass 2 had registered every enum name), so `mapType` / `mapAliasTargetNode` / the alias-union lookup can no longer resolve it to a `ref` whose declaration is absent; the name falls through to the existing `refusedEnums` branch and refuses `TSL-E114 enum <Name>`. `mapUnion`: a union part that is a member literal of a refused enum (the checker flattens `Many | undefined` to `Many.A | Many.B | Many.C | undefined`) refuses `TSL-E114 enum member <Many.A>` (was `TSL-E103` "not discriminated"); guarded to literal parts so an interface sharing a member's name still maps. Tests: `types.test.ts` (+5 rows: field, parameter, union member over a multi-member numeric, a heterogeneous and a `const` enum; collection refusal once + holder refused; string-enum and single-member controls, plus a member-name collision control) with a `danglingRefs` walker asserting every reachable `ref` resolves in `declarations`; `types-detached.test.ts` (+2 rows over `fixtures/types`: detached mapping of each refused reference is `undefined`, leaves state unchanged and the context answers as a fresh one; string-enum control). Fixture `fixtures/types/input.ts` appended. `fixtures/expr/input.ts`: `Level` became a string enum (see Deviations).
- Acceptance:
  - new rows fail on main: `git show HEAD:packages/front/src/types.ts > packages/front/src/types.ts; pnpm vitest run packages/front/test/types.test.ts packages/front/test/types-detached.test.ts` → exit 1, 5 failed | 44 passed (field, parameter, union member, collection, detached)
  - after: `pnpm vitest run packages/front/test/types.test.ts packages/front/test/types-detached.test.ts` → exit 0, 49 passed
  - mutation M1 (restore the old order: the refused enum stays in `ids`) → killed by "…TSL-E114 as a record field", "…as a function parameter", "the refused enums are refused once at collection…", "a reference to a refused … enum is no usable detached mapping"
  - `node scripts/check-plan.mjs` → exit 0, 518 tasks valid (2 warnings: both trackers stale on the branch, by design)
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → exit 0, "front hygiene: ok"
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 48 goldens byte-identical
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 129 corpus files byte-identical
  - `pnpm vitest run packages/front/test` → exit 0, 81 files, 5619 passed
- Tree: 2f9313ee44772fc131d65cee4285f27f5968156e (HEAD c4546ca1 before this entry); base 3fd11fc9
- Baseline-only: not run (full `pnpm check` not required: the diff touches none of the §7 paths)
- Probes: M1 ids entry kept → killed (4 tests); M2 union member-literal refusal disabled → killed ("…as a union member", detached row); M3 literal guard removed (any part whose symbol name is a refused-enum member refuses) → killed by the controls row (interface `Y` vs `Konst.Y`). Survivors: none.
- Regenerated artifacts: unchanged (TSIR goldens and Lean corpus byte-identical, so the digest's inputs are unchanged and it was not regenerated).
- Flakes: none. Load average 20-160 during the runs.
- Evidence: commits 2db50ce7, c4546ca1
- Deviations:
  1. Fix shape: Deliverables offer "move the `refusedEnums` check before the `ids` lookup (or drop the name from `ids`)". Took the second: it is the idiom collection already uses for refused declarations (the publish loop at the end of `collectTypeDecls` deletes refused ids), it fixes every `ids` reader at once, and reordering would newly refuse an interface whose name equals a refused enum's *member* (`refusedEnums` holds member names too). The acceptance mutation "restore the old order" is the equivalent "keep the refused name in `ids`" (M1), killed.
  2. Union members: on main a parameter `Many | undefined` was `TSL-E103` (flattened literal union), not a ref; the Goal ("`TSL-E114` at every reference site") needed the small `mapUnion` member-literal check. Inside `touches`.
  3. Scope amendment (§6.3): added `packages/front/test/fixtures/expr/input.ts` to `touches`. Evidence: with the fix, `lower-expr.test.ts` "an optional key typed by an enum is not an explicit undefined…" failed (`TSL-E216` "not a record") because on main the record `EnumKeyed { a?: Level }` with numeric `Level` was registered with a dangling `ref` field and lowered; it is now refused with the enum. The T-CHK-02 handoff's "the holding record is refused with the enum" held only for single-member enums. The pin's intent (enum members read from the type, none `undefined`) is kept with a string enum; the test file is unchanged. No claimed/in-progress/review task touches the file (§3.4); `check-plan` (V8) passes.
- Open: behaviour change to note: a record (and anything holding it) whose field is a multi-member or heterogeneous numeric or `const` enum is now refused at collection (`TSL-E114 interface X is refused, field f: … enum E`) instead of being registered with a dangling field ref. No corpus golden moved. A pre-existing name-key hazard remains out of scope: a bare member-literal type `Many.C` maps through `ids.get("C")` if an interface `C` exists (name-keyed caches, not this task's ordering).
- Next: reviewer re-runs the two acceptance files and `packages/front/test`; no regenerated artifact to re-run beyond the `--check` forms.


### 2026-11-29T11:50Z · wf-rev-T-CHK-26 · review → in-progress (changes requested)
- Re-ran: `pnpm vitest run packages/front/test/types.test.ts packages/front/test/types-detached.test.ts` → exit 0, 49 passed. With main's `types.ts` and the branch tests → 5 failed | 44 passed (the new rows fail on main). §9.1 tracker diff: empty. Diff within `touches`.
- Deviations: 1 (drop the name from `ids`) accepted; M1 killed. 3 (expr fixture `Level` → string enum) accepted: with main's `fixtures/expr/input.ts` on the branch, `lower-expr.test.ts` "an optional key typed by an enum is not an explicit undefined…" fails (1 failed | 46 passed), as claimed. 2 (the `mapUnion` member-literal check) is NOT accepted as written, see finding 1.
- Mutations: M1 keep the refused name in `ids` → killed (4 tests); M2 disable the union check → killed (2); M3 drop the literal guard → killed (controls row); M4 drop the `ids.get(entry.name) === entry.id` guard (always delete) → SURVIVED (no fixture has an enum sharing its name with a declaration in another file).
- Probe (throwaway fixture, removed): `enum N { A = 1, B = 2 }`, `enum S { A = "a", B = "b" }`. On the branch, `takesSU(e: S | undefined)` → `TSL-E114 … enum member S.A`, and `interface Holder { readonly t: S | null }` is refused at collection (`TSL-E114 interface Holder is refused, field t: … enum member S.A`). On main the first maps to `{k:"option", some:{k:"ref", decl:"…#EnumAB"}, none:"undef"}` and `Holder` registers. A supported string enum is now refused because an unrelated refused enum has a member with the same name. (Bare `S.A` / `S.A | null` were already refused on main as `enum A`; that pre-existing name-key hazard stays out of scope, as the handoff says.)
- Cheap gate set / full run: not run (bounced at §9 step 3).
- Findings:
  - [ ] 1. `packages/front/src/types.ts` `mapUnion` (the T-CHK-26 block): the test `refusedEnums.has(partName)` matches the member's bare name, so any union that contains a member literal of an *accepted* enum (string enum) whose member name equals a member of any refused enum is now refused TSL-E114. On main it mapped. Key the check on the owning enum, not the member name: for example, resolve the part's enum (the member symbol's parent, or the `Enum.Member` qualified text) and test it against a set holding only refused enum *names*, or record qualified `Enum.Member` keys at collection. Add a control row to `types.test.ts` (fixture: a string enum and a refused enum that share a member name; `S | undefined` maps to an option, and a record field `S | null` stays registered). Then re-run M2 and M3.
  - [ ] 2. (minor) Add a row that kills M4: a refused non-string enum and an interface or string enum of the same name in another fixture file, where the other declaration's `ids` entry must survive. Alternatively, justify in the handoff why the guard is needed but untestable.

### 2026-11-29T10:56Z · wf-impl-T-CHK-26 · in-progress → review
- Did (review findings):
  - [x] 1. `types.ts` `mapUnion`: the member-literal check now keys on the owning enum. It takes the part symbol's `parentSymbol` and tests the qualified `Enum.Member` key; collection pass 3 records `${enum}.${member}` in `refusedEnums` beside the bare names (no identifier contains a dot, so the bare-name readers are unaffected, and the checkpoint/restore of `refusedEnums` covers the new keys). New fixture `packages/front/test/fixtures/types/enum-collision/` (own tsconfig, so `fixtures/types/tsconfig.json` and its other users stay unchanged): `enum NumAB { A = 1, B = 2 }` (refused) with `enum StrAB { A = "a", B = "b" }`. New control row "a string enum sharing member names with a refused enum still maps in a union and in a record": `StrAB | undefined` maps to `option(ref …)` (as on main), the record `StrHolder { t: StrAB | null }` stays registered as `option(ref)` with no diagnostic, and `NumAB | undefined` still refuses `TSL-E114 enum member NumAB.A`.
  - [x] 2. M4: same fixture, `enums.ts` `enum Shared { P = 1, Q = 2 }` (refused) and `records.ts` (listed later) `interface Shared` + `interface SharedHolder { s: Shared }`. Row "refusing an enum keeps the ids entry of a same-named interface declared later in another file": `records.ts#SharedHolder` is registered with field `s` a ref to `records.ts#Shared`, no dangling ref.
- Acceptance:
  - `pnpm vitest run packages/front/test/types.test.ts packages/front/test/types-detached.test.ts` → exit 0, 51 passed
  - the previous branch `types.ts` (HEAD 10097818) with the new tests → 1 failed | 50 passed (the finding-1 control row)
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → exit 0, "front hygiene: ok"
  - `node scripts/check-plan.mjs` → exit 0, 518 tasks valid (2 warnings: both trackers stale on the branch, by design)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 48 goldens byte-identical
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 129 corpus files byte-identical
  - `pnpm vitest run packages/front/test` → exit 0, 81 files, 5622 passed
- Probes (each run over the two acceptance files, then restored): M0 bare-name check (old code) → killed (finding-1 control); M1 unchanged from the previous round (the `ids` delete is untouched); M2 union check disabled → killed (3: union-member row, detached row, finding-1 control); M3 literal guard removed → SURVIVES, now an equivalent mutant: the qualified key exists only for an enum's own members, and a part whose parent symbol is a refused enum is a member literal of it, so the guard only spares the symbol lookups for non-literal parts (the earlier M3 kill came from the bare-name collision with interface `Y`, which the qualified key removes; kept as a cheap pre-filter); M4 `ids` guard removed → killed (the `Shared` row); M5 qualified keys not recorded → killed (3 rows).
- Tree: base 3fd11fc9; previous review HEAD 10097818.
- Baseline-only: not run (full `pnpm check` not required: the diff touches none of the §7 paths).
- Regenerated artifacts: unchanged (goldens and corpus byte-identical; digest inputs unchanged).
- Flakes: none. Load average 119-131 during the targeted runs, 18-127 during the front suite.
- Deviations: none beyond the previous entry. The new fixture directory is inside `packages/front/test/fixtures/types/**` (in `touches`); package-test fixtures carry no `fixtures/README.md` row (as the other `packages/front/test/fixtures/*`).
- Open: the pre-existing name-key hazard (a bare member-literal type `S.A` maps through `ids`/`refusedEnums` by its bare name) stays out of scope, as in the previous entry.

### 2026-11-29T13:00Z · wf2-rev-T-CHK-26 · review → done (approved)
- Rebased onto main 51e200c2 (T-TRK-26 touched only smt/cli tests and trackers; no conflict). Branch HEAD before this entry: b8f01a143b08b64e2eb83dc92686c6f20ec0b474.
- §9.1: diff within `touches` (9 files); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deviations 1-3 re-judged: 1 (drop the refused name from `ids`, guarded by `ids.get(name) === id`) accepted; 2 (`mapUnion` member-literal check, now keyed on the owning enum's qualified `Enum.Member`) accepted; 3 (expr fixture `Level` → string enum) accepted per the earlier reproduced evidence.
- Acceptance:
  - `pnpm vitest run packages/front/test/types.test.ts packages/front/test/types-detached.test.ts` → exit 0, 51 passed
  - main's `types.ts` with the branch tests → 6 failed | 45 passed (field, parameter, union member, collection, detached, string-enum collision control)
- Mutations (each over the two acceptance files, then restored): M1 keep refused name in `ids` → killed (4); M2 union check disabled → killed (3); M4 unguarded `ids.delete` → killed (Shared row); M5 qualified keys not recorded → killed (3); M6 bare member name instead of qualified key → killed (2); M7 union check `continue` instead of refusing → killed (3). Survivors: none (M3 literal guard is an equivalent pre-filter, as the implementer argued).
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0, 518 tasks valid (2 stale-tracker warnings, by design); `gen-tsir-goldens.mjs --check` → 48 byte-identical; `gen-corpus-lean.mjs --check` → 129 byte-identical; `pnpm vitest run packages/front/test` → 82 files, 5632 passed.
- R4: the task lists no regenerated artifact; goldens and corpus byte-identical, digest inputs unchanged.
- Full `pnpm check` (rebased tree, detached run) → exit 0, "run-check: all steps passed"; vitest 3 failed | 10369 passed, the 3 failures being the KNOWN-FAILURE evaluate-decision.differential rows. The oracle T-TRK-03 row passed in this run. Load average 15-32.
- baseline-only: yes
- Main moved before the merge (to e347bdd7: T-RUN-10 in `packages/smt` + spec 010, plan commits; nothing in `packages/front`). Rebased and re-ran what those commits can affect: `pnpm typecheck:packages` → 0; `node scripts/check-plan.mjs` → 0, 520 tasks valid (2 stale-tracker warnings); goldens / corpus `--check` → byte-identical; `pnpm vitest run packages/front/test/types.test.ts packages/front/test/types-detached.test.ts packages/smt/test` → 19 files, 320 passed. Full gate not re-run (no shared package).
