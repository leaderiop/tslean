---
id: T-CHK-03
title: "The type mapper through the adapter, with flags decoded by enum"
phase: CHK
lane: front
status: done
owner: claude-impl-chk03
claimed_at: 2026-10-04T08:25Z
size: M
priority: normal
depends_on: [T-CHK-02]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/types.test.ts"
  - "scripts/check-front-hygiene.mjs"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/mono.ts"
  - "packages/front/test/tsapi.test.ts"
  - "packages/front/test/types-detached.test.ts"
  - "packages/front/test/fixtures/types/input.ts"
  - "packages/front/test/fixtures/tsapi/input.ts"
  - "packages/front/test/fixtures/types-detached/input.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09, D-10]
findings: [C09.1, C09.2, C09.5]
fulfils: []
relates: []
---

# T-CHK-03 — The type mapper through the adapter, with flags decoded by enum

## Goal
`packages/front/src/types.ts`, the type mapper and about 40 checker calls, speaks only to the `CheckerAdapter`. What goes:
- **Handle views:** `CheckerType` becomes `TypeRef`, and the `TypeHandle`/`LiteralHandle` views and every `as unknown as` API view are deleted.
- **Hard-coded flags:** `OBJECT_FLAG_MAPPED = 1 << 5` becomes `typeFacts(t).has("mapped")`, `flag & 0b11` becomes `tupleElements`, and every `TypeFlags`/`SymbolFlags` test becomes `typeFacts`/`symbolFacts`.
- **Panic containment:** the copy around `getTypeArguments` goes; the adapter contains it.
- **Transitional bridge:** the `rawChecker` bridge T-CHK-02 left is gone.

Tuples are **still refused**, behaviour-preserving, now for a stated reason: "tuple types are admitted by T-CHK-06", with the decoded member kinds. `types.ts` leaves the ratchet. Goldens, corpus and census are byte-identical.

## Why
- **C09.1:** `types.ts` holds about 40 of the 113 direct checker calls.
- **C09.2:** API shapes are adapted here, not in the adapter:
  - `as unknown as` handle views (`types.ts:304-307, 357-427, 453-490, 535, 571, 599-602, 709-735, 835, 868, 877, 1074, 1117, 1884, 2144-2152` on 87316129);
  - hand-coded flags: `OBJECT_FLAG_MAPPED = 1 << 5` (`:578`) and `(flag & 0b11)` (`:1277`), which reads `ElementFlags` Required/Optional as "rest or variadic" (T-P0-67).
- **C09.5:** the panic containment around `getTypeArguments` (`:452-462`) is one of the three copies.
- **Why tuples stay refused here** (D-10 §7): admitting them opens the translator to tuples, which must be audited first (T-CHK-06, after T-OUT-01). Admitting here would open a soundness window on `main`.

## Findings addressed
- **C09.1:** the type mapper's part.
- **C09.2:** `types.ts`'s casts and flag bits. The rest-parameter bit in `lower/expr.ts` is T-CHK-04's.
- **C09.5:** the `types.ts` copy. `call-flows.ts`'s two copies are T-CHK-04's.

## Decision
- **D-09 Rules 2–4:** only `tsapi.ts` touches handle members, flag enums or panics; callers hold refs and decoded facts.
- **D-10 §7, the split of D-09's CHK-02:** "T-CHK-03 routes the type mapper through the adapter with byte-identical output. Fixed tuples stay refused, with an explicit reason naming T-CHK-06."
- **D-10 §7 order on `types.ts`:** BUG-05 → CHK-02 → **CHK-03** → CHK-06. On the hygiene script: CHK-01 → CHK-02 → **CHK-03** → CHK-04 → CHK-05 → CHK-07.

## Read first
- `packages/front/src/tsapi.ts` (T-CHK-01): the query list, and the inventory table in T-CHK-01's handoff that maps each `types.ts` call site to a query.
- `packages/front/src/types.ts`, all of it. It is the file this task rewrites, as T-CHK-02 left it: `caches(ctx)`, `rawChecker(ctx.adapter)` calls, no cache fields on `TypeMapContext`.
- `packages/front/test/types.test.ts`, `recursive-types.test.ts`, `union-capability.test.ts`, `checker-string-fidelity.test.ts`, `hardening.test.ts`: the regression guards that exercise the mapper.

## Deliverables
- **`packages/front/src/types.ts`:** no `rawChecker`, no `.checker`, no flag enum, no numeric mask, and no `as unknown as { … }` naming a handle member. Specifically:
  - `CheckerType` → `TypeRef` (it stays exported, now an alias of `TypeRef`, for the unmigrated `lower/expr.ts`/`call-flows.ts`/`effect.ts`/`mono.ts` signatures);
  - `typeHandle`/`TypeHandle`/`LiteralHandle`, `typeArgumentsOf`'s cast and `try`, `signaturesOf`, `indexInfosOf` and `referenceNameOf` → adapter queries (`typeArguments`, `callSignatures`, `indexInfos`, `referenceName`, `aliasDeclaration`, `literalValue`, `typeId`, `typeFacts`, `symbolFacts`, `declarationsOf`, `sourceFileOf`, `nodeText`, `typeText`);
  - `OBJECT_FLAG_MAPPED` → `typeFacts(t).has("mapped")`;
  - `mapTuple` → `adapter.tupleElements(type)`.
    - When the kinds are decoded, the tuple is refused `TSL-E115` "tuple types are admitted by T-CHK-06 (members: <kinds>)".
    - When the adapter cannot decode the kinds (`undefined`), today's element-wise mapping stays, exactly as today, where the flags were not materialised.
  - `prop.flags & SymbolFlags.Optional` → `symbolFacts(prop).has("optional")`;
  - `typeArgumentsOf` stays exported (`mono.ts`, `effect.ts` and `call-flows.ts` import it) but becomes a one-line delegation to `adapter.typeArguments`, with no `try`.
- **`packages/front/test/types.test.ts`:** two new cases (Instruction 4); the existing cases unchanged.
- **`scripts/check-front-hygiene.mjs`:** the `types.ts` ratchet entry is removed.

## Interface
No new interface. `types.ts`'s exports keep their names. Their handle parameter types become `TypeRef` (identical to the raw handle until T-CHK-07 closes the brand).

## Instructions
1. **Claim**, and record the goldens, corpus and census baselines (T-SRC-02 Instruction 1).
2. **Rewrite call sites one group at a time**, running `pnpm vitest run packages/front/test/types.test.ts packages/front/test/recursive-types.test.ts packages/front/test/union-capability.test.ts` after each group:
   - (a) type-at, symbol-at, type-of-symbol and properties;
   - (b) type arguments, signatures and index infos;
   - (c) literal handles and `exactStringLiteralOf`/`exactPropertyName`;
   - (d) reference and alias names (`referenceNameOf`, the alias-symbol declaration reads);
   - (e) the mapped-type flag;
   - (f) tuples;
   - (g) node escapes (`getText`, `getSourceFile`, `parent`).
3. **Tuples, behaviour-preserving:**
   - kinds decoded → refuse with the T-CHK-06 message listing the decoded kinds;
   - kinds undefined → today's element-wise mapping.
   
   Today a tuple whose flags are materialised is always refused, except a tuple whose only members are `Rest` (flag 4: `4 & 0b11 === 0`), which today maps silently to a *one-element* tuple, a wrong model. Refusing it is correct, and it is the only admissible behavioural delta. Show with `rg` over the goldens and the census that no such type occurs (`TSL-E115` counts identical), and state it in the handoff.
4. **Tests** in `types.test.ts`:
   - "a fixed tuple is refused, naming T-CHK-06 and its member kinds (until T-CHK-06)", on `(p: [number, string]) => p[0]`;
   - "Record<string, number> maps through the mapped-type fact", asserting today's TSIR for it.
5. **Hygiene:** delete the `types.ts` ratchet entry, and add nothing new. `node scripts/check-front-hygiene.mjs` → ok (a leftover violation fails, and a stale entry fails).
6. **Byte-identity:** goldens `--check`, corpus `--check`, census `cmp`. Then `pnpm check` and hand off.

## Tests replaced (deleted / moved)
- **New at the interface:** the two `types.test.ts` cases (Instruction 4).
- **Deleted:** none.
- **Kept unchanged (regression guards):** every existing case of `types.test.ts`, `recursive-types.test.ts`, `union-capability.test.ts`, `checker-string-fidelity.test.ts`, `hardening.test.ts` and `adapter-effect.test.ts`; `tsapi.test.ts` (T-CHK-01), which pins every query `types.ts` now relies on.

## Acceptance criteria
- [x] `types.ts` is off the checker:
  - `rg -nE "\.checker\b|checker\s*\.|rawChecker|(TypeFlags|SymbolFlags|ObjectFlags|ElementFlags)\.|1 << [0-9]|0b11" packages/front/src/types.ts` → no match;
  - `rg -nU "as unknown as \{[^}]*\b(getTarget|getSymbol|getAliasSymbol|elementFlags|objectFlags|value|flags|declarations|resolve|getText|getSourceFile|parent|getTypeArguments|getSignaturesOfType|getIndexInfosOfType)\b" packages/front/src/types.ts` → no match;
  - `rg -n "try \{" packages/front/src/types.ts` shows no containment of a checker call (list any remaining `try` in the handoff: `mapObject`'s `finally` for `expanding` stays).
- [x] Ratchet shrank: `rg -n "packages/front/src/types.ts" scripts/check-front-hygiene.mjs` → no match; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`.
- [x] Byte-identical:
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → "goldens byte-identical";
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → "corpus files byte-identical";
  - census `cmp` → identical, or the only difference is a Rest-only tuple, listed.
- [x] `pnpm vitest run packages/front/test/types.test.ts packages/front/test/recursive-types.test.ts packages/front/test/union-capability.test.ts packages/front/test/checker-string-fidelity.test.ts packages/front/test/hardening.test.ts packages/front/test/adapter-effect.test.ts` → all pass.
- [x] `pnpm check` exits 0.
- [x] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **The checker reports U+FFFD for a lone surrogate.** `types.ts:877`'s exact-literal fallback must keep refusing TSL-E100 when the adapter's `literalValue` is the typed miss. `checker-string-fidelity.test.ts` pins it.
- **Recursion guards key by type id.** `expanding` uses `typeId(ref)`, never the ref object (D-09 Open risks, "Branding friction").
- **`referenceName` falls back to the own symbol** for instantiated aliases of generic builtins (`Record<…>`). A mapped-type test must keep mapping `Record<string, number>` to today's TSIR.
- **Do not admit tuples.** Any golden gaining a `"k":"tuple"` type is a failure of this task.

## Out of scope
- Admitting fixed tuples and the translator audit: T-CHK-06.
- `lower/expr.ts`/`call-flows.ts`: T-CHK-04.
- `effect.ts`/`mono.ts`: T-CHK-05.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T14:45Z · claude-impl-chk03 · in-progress → review
- Did (branch `tsl/T-CHK-03-type-mapper-through-adapter`, claim `bfe801c8`):
  - `types.ts`: no `rawChecker`/`chk`, no flag enum or mask, no `as unknown as` handle view. `CheckerType = TypeRef`; `hasFlag`, `typeHandle`, `LiteralHandle`, `signaturesOf`, `indexInfosOf`, `referenceNameOf`, `OBJECT_FLAG_MAPPED` deleted; `typeArgumentsOf` is a one-line delegation to `adapter.typeArguments` (no `try`). `mapType` reads one `typeFacts(type)`; `mapTuple` uses `adapter.tupleElements`: decoded kinds -> `TSL-E115` "tuple types are admitted by T-CHK-06 (members: <kinds>)", undecodable (`undefined`) -> today's element-wise mapping. `exactPropertyName` is now `(adapter, ctx | undefined, prop)`; `mono.ts` has the one-line caller change (`checkerAdapter(checker)`).
  - `tsapi.ts` (D-09 allows a query where a call site needs one; touches amended): `typeSymbol`, `aliasSymbol`, `stringLiteralText` (the lossy checker text `literalValue` hides, needed by exact-string recovery), `literalTypeIds` (fresh/regular twin ids for `exactLiteralIndex`), `intersectionParts`. Tested in `tsapi.test.ts`.
  - Hygiene: `types.ts` ratchet entry removed.
  - Tests: `types.test.ts` +3 cases (fixed tuple refused naming T-CHK-06 and kinds; optional/rest kinds; Record mapped fact); `types-detached.test.ts`: case (c) now covers `refusedEnums`, `ids` and `namedAliases` against a never-collected context; two `expanding` cases.
- Acceptance:
  - `rg -n -e` forms (checker/flag enums/`1 << n`/`0b11`; `as unknown as` handle views; `try {`) on `types.ts` -> no match; the two remaining `try` are `withDetachedMapper`'s `finally` and `mapObject`'s `finally` (expanding), neither contains a checker call.
  - `node scripts/check-front-hygiene.mjs` -> ok; `pnpm typecheck:packages` -> ok.
  - `gen-tsir-goldens --check` 48 byte-identical; `gen-corpus-lean --check` 129 identical; census `cmp` vs a clean worktree at the claim commit -> identical (qadi.json restored). No `TSL-E115` in census or goldens, so the Rest-only-tuple delta (the only admissible one) does not occur. No generated artifact changed, so no digest change.
  - `pnpm check`: only failures were 3 known baseline (evaluate-decision.differential) plus 4 tests that hit the 5 s timeout under load (idempotent_payment x2, ts_lean_extract x1, cli extract x1); each file re-run alone passes (9/7/4). `scripts/check-steps` 40-89 modules run individually -> all exit 0.
  - Mutation checks: disabling the `namedAliases`, `ids`, `expanding` restore or the `expanding` finally-delete now each fails a `types-detached` test; removing the fresh/regular twins fails `checker-string-fidelity`.
- Deviations / notes:
  - Behaviour deltas judged: facts `any`/`error` stand for the old `Any` bit; the old `Enum` flag is `enum && !union && !literal`; other `Any`-bit intrinsics (e.g. `unresolved`) are no longer E100 (unobservable in census/goldens). `exactPropertyName` returns undefined if a declaration handle does not resolve (as before).
  - The task's "Record<string, number> maps" test: on main a checker-typed Record (field or parameter) is `TSL-E106` (unresolved mapped type); only the alias declaration maps (syntactically). The test pins that measured behaviour plus the `mapped` fact. Record support for such positions is T-P2-25's area; nothing filed.
  - `mapTypeDetached` still has no production caller (call-flows uses `withDetachedMapper`); the task text expects none here.
  - `spec/components/008-tsl-diagnostics.md` E115 wording is stale; T-CHK-06 owns it (it touches that file). No spec change here, no CCR.
  - Task touches amended (tsapi.ts, mono.ts, their tests and three fixtures).
- Open: none new. Next: T-CHK-04/05 can drop their `rawChecker` use; reviewer re-run generators after rebase.

### 2026-10-04T15:20Z · claude-rev-chk03 · review → in-progress (changes requested)
- Verdict: **changes requested**, one soundness finding (R1) plus test gaps (R2). Everything else passes.
- Verified (reviewer, worktree of this branch; baseline = clean worktree at claim commit `bfe801c8`, node_modules copied):
  - `rg -n -e` forms (checker/flag enums/`1 << n`/`0b11`; `as unknown as` views) on `types.ts` -> no match; `try {` only at `withDetachedMapper` (`finally`) and `mapObject` (`finally`); `rg -n -e packages/front/src/types.ts scripts/check-front-hygiene.mjs` -> no match; `node scripts/check-front-hygiene.mjs` -> ok.
  - `gen-tsir-goldens --check` -> 48 byte-identical; `gen-corpus-lean --check` -> 129 identical; census (`tsl-census.mjs` on baseline then branch, sequential) `cmp` -> **identical**; qadi.json restored.
  - The six-file vitest set -> 111 passed. `pnpm check` -> only the 3 known baseline failures (evaluate-decision.differential); the implementer's 4 load timeouts did **not** recur here (they pass). `scripts/check-steps` 60/70-79 run individually -> exit 0. `node .tasks/tracker.mjs` is stale at `status: review` (expected; regenerate with `--write` at the final commit).
  - Mutation checks, all fail as they should: removing each of the seven `rollback` restores (decls, ids, aliases, namedAliases, refusedEnums, expanding, diagnostics) and the `expanding` finally-delete -> `types-detached` fails; removing the fresh/regular twins, and `stringLiteralText` -> `checker-string-fidelity` fails. So the rollback guard asked for by T-CHK-02's reviewer is in place.
  - Differential probe (~110 types: missing imports, any/unknown/never/object/symbol/unique symbol, numeric/string/const/computed/mixed/empty/declare enums and enum members, template literal and intrinsic string mapping types, `this`, generics, conditional, circular aliases, tuples of every kind, Record/Partial/Pick/Omit, index signatures, lone surrogate) mapped on baseline and branch: **identical** except (a) tuple messages (expected: "tuple types are admitted by T-CHK-06 (members: ...)"), (b) `[...T]` (generic variadic-only): TSL-E111 on baseline -> TSL-E115 now (refusal to refusal; the same class as the Rest-only delta, `8 & 0b11 == 0`; please list it in the handoff), (c) **R1 below**.
  - Record observation (item 5) confirmed on the baseline: a checker-typed `Record<string, number>` (interface field or parameter) is TSL-E106 "unresolved mapped type" on `bfe801c8` too; only the alias declaration maps. The task text asks for "today's TSIR", so it does not require the map. Ownership: no named task owned it (T-P2-25 covers `Record<string, unknown>` in one golden); the reviewer amended T-P2-25's Goal to own checker-typed `Record<string, V>` positions (see that file).
  - Item 6: T-CHK-06 owns spec 008 (it touches it, Instruction 7) and replaces the undecodable fallback; once it admits fixed tuples, E115's "rest/optional members only" wording is accurate again, so the interim wording needs no separate task.
- Findings (checklist for the implementer):
  - [x] **R1 (soundness, silent acceptance of a type that was refused):** `type Intr = intrinsic` (also `type I2<S extends string> = intrinsic`, parameters and returns typed by them) was TSL-E100 on baseline and now maps to `{"k":"ref","decl":"...#Record"}`, an empty record. Cause: `decodeTypeFacts` emits `any`/`error` only for `intrinsicName` `"any"`/`"error"`, but the old test was the whole `Any` bit; a type carrying the `Any` bit with another intrinsic name (`intrinsic`, `unresolved`) has no fact, falls through every branch of `mapType` and lands in `mapObject`, which maps a property-less type to an empty record. Fix in `tsapi.ts`: every `Any`-bit type gets `any` or `error` (the `Any` bit with an unknown intrinsic name is `error`), keeping `mapType`'s `any || error` refusal (or an explicit last-resort refusal). Probe that proved it: `export type Intr = intrinsic` in a fixture, mapped on baseline (E100) and branch (ref Record).
  - [x] **R2 (tests):** the fact-based flag semantics are unpinned. Mutations that survive the six-file suite: dropping `|| facts.has("error")`, and dropping either `!facts.has("union")` or `!facts.has("literal")` from the enum guard. Add: a missing-import parameter type and `intrinsic` -> TSL-E100 (`types.test.ts` + fixture), a union enum and an enum member -> not TSL-E114 as a bare enum (the existing refs/E114 on `Num.A` etc.), and a `tsapi.test.ts` case that an `Any`-bit type with a non-`any` intrinsic name decodes to `error`. Confirm each new case fails when the corresponding line is mutated.
  - [x] **R3 (handoff):** list the `[...T]` E111 -> E115 delta next to the Rest-only one.
- Next: implementer fixes R1-R3, re-runs generators/census/`pnpm check`, sets `status: review`; reviewer re-verifies, rebases onto main and merges.

### 2026-10-04T15:30Z · claude-impl-chk03 · in-progress → review (review round 1)
- R1 fixed in `tsapi.ts#decodeTypeFacts`: every `Any`-bit type is `any` (intrinsic name "any") or `error` (any other name: "error", "unresolved", "intrinsic"), so `type Intr = intrinsic` and its parameters/returns are TSL-E100 again, exactly as on `bfe801c8`.
- R2: new `types.test.ts` cases (missing-name parameter and `intrinsic` -> TSL-E100; never-collected union enum -> synthesized enum ref, enum member -> `lit "a"`, computed (non-literal) enum -> TSL-E114 "not a collectable string enum") and a `tsapi.test.ts` assertion that unresolved and `intrinsic` types decode to `error`, not `any`. Mutations re-run, each killed: dropping `|| facts.has("error")` (types test), dropping `!facts.has("union")` from the enum guard (enum test), reverting the `any`/`error` decode to name matching (types test and tsapi test). `!facts.has("literal")` was dead (literals return earlier in `mapType`), so the guard is now `enum && !union`, no mutation possible there.
- R3: deltas against baseline, both refusal to refusal and both outside the census and goldens: a Rest-only tuple (silent one-element tuple -> TSL-E115) and `[...T]` (generic variadic-only tuple: TSL-E111 -> TSL-E115).
- Acknowledged: the reviewer amended `.plan/phases/P2-translator/tasks/T-P2-25-record-unknown-widening-model.md` Goal so T-P2-25 owns checker-typed `Record<string, V>` positions; not my change.
- Re-run: goldens `--check` 48 identical, corpus `--check` 129 identical, census `cmp` vs a clean worktree at `bfe801c8` identical (qadi.json restored, worktree removed); `pnpm typecheck:packages`, front hygiene ok; `pnpm check` -> only the 3 known baseline failures (evaluate-decision.differential), 198/199 files, 6444 passed; `scripts/check-steps` 4x-8x run individually -> all exit 0.

### 2026-10-04T16:10Z · claude-rev-chk03 · review → done (approved, round 2)
- R1-R3 verified fixed: every Any-bit type decodes to `any` or `error`; `type Intr = intrinsic` is TSL-E100 again.
- Re-verified by the reviewer (baseline = clean worktree at current main):
  - Differential probe, ~120 types plus literal-enum shapes (string/numeric/const/computed/mixed/empty enums, enum members, `typeof Enum.A`, `Str.A | Str.B`, `Record<Str, _>`, `Map<Num, _>`): **identical** to baseline except the tuple messages and `[...T]` TSL-E111 -> E115 (listed in the implementer's handoff). The removed `!facts.has("literal")` guard is dead: `mapType` returns for `literal` earlier.
  - Mutations all fail: the seven rollback restores and the `expanding` finally-delete (`types-detached`), fresh/regular twins and `stringLiteralText` (`checker-string-fidelity`), reverting the Any-bit decode (both the original and the `any`-only form), dropping `|| error`, dropping `!union` from the enum guard, disabling the literal branch.
  - Census `cmp` vs baseline: identical (qadi.json restored). Goldens 48 identical, corpus 129 identical, hygiene ok, acceptance `rg -n -e` forms no match.
  - `pnpm check` on the tree rebased at 5c58afec-era main: only the 3 known `evaluate-decision.differential` failures (6457 passed); the load timeouts did not recur; check-steps 60/70-79 individually exit 0. The final rebase onto 16869ec7 (T-FLOW-12: `packages/tsir/src/flows.ts`, `walk.ts`) was re-verified with typecheck, hygiene, goldens/corpus `--check` and `vitest run packages/front packages/tsir` (5158 passed).
- Ownership: checker-typed `Record<string, V>` -> T-P2-25 (Goal amended); spec 008 E115 wording -> T-CHK-06.
