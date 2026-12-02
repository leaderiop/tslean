---
id: T-P2-51
title: "Synthesized declaration names are built by concatenation (`Record` + capitalized field names / tags) and registered with an unchecked `ctx.decls.set`: two different shapes, or a shape and a user declaration, share one name and the later one silently replaces the earlier in TSIR"
phase: P2
lane: front
status: done
owner: wf30-impl-T-P2-51
claimed_at: 2026-12-01T22:35:20Z
size: M
priority: normal
depends_on: [T-P2-48]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/translate/src/backward.ts"
  - "packages/front/test/synthesized-names.test.ts"
  - "packages/front/test/fixtures/synthesized-names/**"
  - "packages/translate/test/synthesized-names.test.ts"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
---

# T-P2-51 — Synthesized declaration names are not injective, and a collision overwrites

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Found by:** T-P2-48 (claude-impl-48, noted in its handoff) and its review (claude-reviewer-48, 2026-09-30), reviewer probes on the T-P2-48 branch (extract → emit → real Lean vs fresh Node).

## Goal

Two different TSIR type declarations never share a declaration id. Every synthesized name is either an injective function of the shape it names, or a collision is detected and resolved deterministically (or refused with a located code). The corpus stays byte-identical.

## Why (measured, typescript@7.0.2, real pipeline)

`synthesizedName(kind, parts)` (`packages/front/src/types.ts`) is `kind + parts.map(capitalize).join("")`. It is used for anonymous records (sorted field names), literal-union enums (sorted members), unnamed discriminated unions (tags), their variant records (`Record` + tag, or `<alias>` + capitalized tag) and intersections (`Merged…`). It is not injective, and the registration sites (`mapObject`, `mapAliasTargetNode`, `mapIntersection`, the union member records) call `ctx.decls.set(id, …)` without checking whether `id` already holds a DIFFERENT declaration. Only the enum site checks, and it keeps the first.

Reviewer probes (all in one module):

- `type ᵤ0041 = { readonly p: number }` and `type A = { readonly p: string }`: both aliases' targets are `RecordP`, and the second silently replaces the first. `(a: A) => a.p` then fails in Lean with `a.p : JsNum, expected JsString`.
- `export interface RecordQ { readonly r: string }` and an anonymous `{ readonly q: number }` in the same file: the synthesized `RecordQ` replaces the user's interface, and `(s: RecordQ) => s.r` fails in Lean (`Invalid field r`).
- A named union whose tags differ only by case (`{ kind: "a"; v: number | null } | { kind: "A"; v: number | undefined }`): both variants get the record `ShA`, and the second one's fields win. `ShA.v` has `none: "undef"` for both variants, and the module does not elaborate.
- Concatenation: `["ab", "Cd"]` vs `["abCd"]`, `["aB", "c"]` vs `["a", "bC"]` (`RecordABC`), and in lone-surrogate strings `["\uD800", "\uDC00"]` vs `["𐀀"]` (the synthesized enum `EnumB𐀀` for `"B" | "\uD800" | "\uDC00"`).
- `{ p: number | null }` vs `{ p: number | undefined }` share `RecordP`, with the last `none` kind kept. The translation agreed with Node on every row probed, because `===`/template/`??` read the use-site type. But the TSIR record now misstates a field of one of them. The DRT oracle (`packages/translate/src/oracle.ts`) and the structural shapes read field types from the declaration.

Every translation probe that differed was LOUD: Lean's structures are nominal in their field names and carriers. No silent wrong meaning was found. But the TSIR is wrong, and the translation is safe only because Lean happens to reject it.

Related, the same pattern in the translator: `Thrown_${fn.name.replaceAll(/[^a-zA-Z0-9_]/g, "_")}` (`packages/translate/src/backward.ts`) gives `f$` and `f_` the same `Thrown_f_`, and `errorTypeName` there writes a ref's raw declaration name instead of `declName(…)`.

## Read first

- `packages/front/src/types.ts`: `synthesizedName`, `declIdFor`, and every `ctx.decls.set` (grep).
- `packages/translate/src/types.ts` `declName`: the injective `ᵤXXXX` spelling from T-P2-48, which is the model for an injective encoding.
- `packages/translate/src/backward.ts`: `throwUnionDecl`, `errorTypeName`.

## Deliverables

- `packages/front/src/types.ts`: one registration helper used by every synthesized-declaration site. If `id` is free, register. If it holds a structurally identical declaration, reuse it. If it holds a different one, disambiguate deterministically (a pure function of the shape, never a checker id or registration order), or refuse with a located TSIR code. A user-declared name always wins over a synthesized one.
- `packages/translate/src/backward.ts`: `Thrown_` names made injective (through `mangleIdent`/`declName`-style escaping), and `errorTypeName` goes through `declName`.
- Tests: the probes above, each extracted and either compared with Node in real Lean or refused with a located code.

## Instructions

1. Add the helper and route every `ctx.decls.set` of a synthesized declaration through it. Keep the enum site's "first wins" only when the two members lists are equal.
2. Choose the disambiguation so that NO corpus name changes. Only a collision gets a new name. Check with `gen-corpus-lean --check` and `gen-tsir-goldens --check`.
3. Fix the two `backward.ts` spellings.
4. Tests as in Deliverables. They must be red on main.

## Acceptance criteria

- [x] every probe above agrees with Node in real Lean, or is refused with a located code — `pnpm vitest run packages/translate/test/synthesized-names.test.ts packages/front/test/synthesized-names.test.ts`
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` and `scripts/gen-tsir-goldens.mjs --check` → 0 (byte-identical)
- [x] `pnpm check` exits 0

## Pitfalls

- Synthesized names are compared by `namedRecordOf` / `namedUnionOf` / `variantRecordOf` and by the union transaction's saved id sets, so a rename must keep those in step.
- The DRT oracle and the shapes read `decl.fields`, so a stale declaration there is a harness bug even when Lean elaborates.

## Out of scope

- Literal-node text and computed keys (T-P2-50).
- The Schema text path (T-P2-52).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · claude-reviewer-48 · created
- Probe: reviewer fixtures (kept in the reviewer scratchpad, reproduced in Why) on the T-P2-48 branch after rebasing onto `3fee6f74`+.

### 2026-12-02T00:30Z · wf30-impl-T-P2-51 · in-progress → review
- Did: `packages/front/src/types.ts`: one identity rule for the concatenated synthesized names, `synthesizedIdentity(ctx, base, key, owns, pending, at)`. The readable base is kept when (a) no type declaration of the module's source spells it (`declaredTypeNames`: interfaces, enums, classes, aliases, read from the syntax, so a user name wins whatever order the two are met in), (b) no in-flight named union reserved it, and (c) its id is free or holds the same shape (`owns`). Otherwise the name is `base-<sha256(key)[0..12]>` (`structuralName`, the T-CHK-11 spelling: `-` is no identifier character, `declName` escapes it), a function of the shape alone; a different declaration at that id is a digest collision, refused TSL-E108 (as `anonymousRecordIdentity`). Sites: the literal-union enum (`Enum` + sorted members; key = members; the old "first wins" now only for equal member lists) and the named-union variant records (`<alias><Tag>`; key = `{tag, union}`) in both the checker path (`mapDiscriminatedUnion`) and the Schema text path. A named variant's chosen name is reserved (`TypeMapCaches.reservedNames`, journaled, so a rollback releases it) until `registerVariantRecords` writes the records; the enum site and nested unions do not take a reserved name; the Schema path (no transaction) releases its reservations on every refusal (`abandon`). `registerVariantRecords` replaces the unchecked `ctx.decls.set` loop: a named union overwrites only its own earlier variant (re-mapping), anything else is refused TSL-E108. Anonymous records, `Merged…`, `Services…` and unnamed unions were already structural since T-CHK-11 (probes 1, 2 and 6 of Why were green on `main`; kept as regression guards).
- `backward.ts` half: moot. `packages/translate/src/backward.ts` was deleted by T-OUT-03 (003f4b97, D-05 NAME-2 / D-10 §9); `grep -rn Thrown_ packages/translate/src` → nothing. The path stays in `touches` but is not changed.
- Deviation (for the reviewer): Deliverables ask the disambiguation to be "a pure function of the shape, never ... registration order". The NEW name is a pure function of the shape; WHICH of two colliding synthesized shapes keeps the readable base is the first met in the mapper's (deterministic, source-order) traversal. Making that order-free would need a whole-module pre-pass or would rename corpus declarations (corpus enum members such as `ALessB` are not canonically decodable), which Instruction 2 forbids. User declarations always win, order-free.
- Tests: `packages/front/test/synthesized-names.test.ts` (7 tests: every probe's TSIR declaration, reached through a function parameter or result; digest names recomputed independently in the test) and `packages/translate/test/synthesized-names.test.ts` (2 tests: 15 row functions x 4 inputs in `input.ts`, 2 x 4 in `schema.ts`, each `#guard`ed against FRESH Node in real Lean; added to `SPAWNING_TESTS`). Fixture `packages/front/test/fixtures/synthesized-names/{input.ts,schema.ts,tsconfig.json}`: the Why probes (case-only tags as `b`/`B`, see Open), a user interface / union alias / string enum / data class spelling a synthesized name (declared before and after the synthesized shape), two named unions' records spelling one name in both nesting orders, an enum met while a union reserves its name, and a refused `Schema.Union` releasing its reservation. Red on `main` (both files run with `main`'s `types.ts` swapped in): 8 failed, 1 passed (the anonymous-record test, already structural since T-CHK-11, a regression guard).
- Acceptance:
  - `pnpm vitest run packages/translate/test/synthesized-names.test.ts packages/front/test/synthesized-names.test.ts` → exit 0, 9 passed (2 files)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 138 corpus files byte-identical; `scripts/gen-tsir-goldens.mjs --check` → exit 0, 51 goldens byte-identical
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception: the `vitest.config.ts` hunk is one `SPAWNING_TESTS` entry, membership-only)
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0 (front hygiene: ok); `node scripts/check-plan.mjs` → 0 (599 tasks valid, 1 warning: stale trackers on the branch, by design); generators as above; `npx vitest run tests/vitest-projects.test.ts` → 0, 7 passed (membership check for the new spawning entry).
- Pre-review gate: `npx vitest run packages/front` → 0, 109 files, 7352 passed; `npx vitest run packages/translate` → 0, 105 files, 1401 passed; check-steps one module at a time (`node --input-type=module -e '…' ./scripts/check-steps/<NN>.mjs`): 71-census-freshness 0, 71-tsir-determinism 0, 72-tsir-goldens 0, 73-assumptions 0, 74-corpus-lean 0, 75-lake-corpus 0 (load 20-55 during the runs).
- Implementer mutations (each applied alone to `types.ts`, `npx vitest run packages/front/test/synthesized-names.test.ts`):
  - user-name check dropped → killed (user declaration keeps its name)
  - pending/reserved check dropped → killed (case-only tags; two unions)
  - base kept whatever the id holds → killed (two enums; two unions)
  - enum `owns` always false → killed (two enums: `e1Is` shares `e1`'s enum)
  - variant `owns` always false → killed (no id twice / extracts)
  - reservation not added → killed (case-only tags; V/VA nesting)
  - reservation not released after registration → killed (two unions)
  - Schema-path `abandon` keeps reservations → killed (`Bad` keeps `BadUP`)
  - enum site ignores reservations → killed (enum met while `Enum` is in flight)
  - aliases / enums / classes / interfaces removed from `declaredTypeNames` → each killed (WvC; EnumRS; EnumKL data class after `UsesKL`; EnumXY/TgM)
  - SURVIVOR, equivalent: digest-collision refusal (TSL-E108 at the structural name) dropped: reachable only by a 48-bit SHA-256 prefix collision between two keys; same guard as `anonymousRecordIdentity`.
  - SURVIVOR, equivalent: `registerVariantRecords`' taken-check dropped: with the reservations every writer that could take a reserved `<alias><Tag>` id avoids it (the enum site checks reservations; anonymous records/unions use `-` names; user declarations are excluded from bases). It is a backstop: with the enum-reservation mutation applied as well, it is what refuses instead of overwriting.
  - SURVIVOR, equivalent: the union's own `nameHint` in `pending`: an alias name is always in `declaredTypeNames` already; kept for a name hint that is not a declaration of this source file.
- `git diff --stat main...HEAD`: 8 files, all in `touches` except `vitest.config.ts` (one `SPAWNING_TESTS` entry, membership-only, §8); tracker diff empty.
- Open:
  - Filed T-P2-78 (plan commit dc77c3d1): a string literal whose text equals a type alias name is typed as that alias in TSIR (`mapType`'s reference-site text lookup reads the literal node's text): `type x = number` makes `"x"` `{k:"num"}`; with `type A = {p: string}` the tag `"A"` became a ref to A's record and the translator refused the function TSL-E512. Pre-existing on `main`. Why the fixture's case-only tags are `b`/`B`.
  - Filed T-P2-79 (plan commit after dc77c3d1): a union tag `v` emits `| .v v => some v`, which Lean rejects (pre-existing, `unions.ts` l.87). Why `schema.ts` uses tag `y`.
  - Not changed (pre-existing translator limits met while writing rows, avoided in the fixture): a conditional of object literals passed directly as an argument or returned as an unnamed union whose variants match two same-shaped named unions is refused TSL-E512 (`namedUnionOf` ambiguity / no union-to-union conversion); a variant record identical to another union's variant is resolved by `variantRecordOf` to the lower-rank union, so narrowing on the other fails in Lean. Fixture shapes are kept distinct for that reason.
  - No `fixtures/README.md` row: the file is outside `touches`, and the package test fixtures of T-P2-62/T-OUT-03 have none either; the fixture is hand-written.


### 2026-12-02T00:40Z · wf30-rev-T-P2-51 · review → in-progress (changes requested)
- §9.1: diff read against Deliverables / Out of scope / Pitfalls; tracker diff vs `main` empty; files outside `touches`: only the `vitest.config.ts` `SPAWNING_TESTS` entry (membership-only, §8). Deviations judged: 1 (which colliding synthesized shape keeps the readable base is the first met in source order; the new name is a function of the shape; user names win order-free): accepted. Any per-site rule without a whole-module pre-pass depends on the order, and the Goal allows "resolved deterministically". Reproduced: swapping the two enums' source order swaps which one gets `EnumABC`. 2 (backward.ts deleted by T-OUT-03, no `Thrown_` in packages/translate/src): accepted. 3 (`SPAWNING_TESTS`): accepted. 4 (no fixtures/README.md row, same as the T-P2-62/T-OUT-03 package fixtures): accepted. 5 (fixture avoids T-P2-78/T-P2-79 and existing E512 limits): accepted. The Schema text path change is in line with Instruction 1. T-P2-52 (named in Out of scope) is done, and this change does not touch TaggedStruct reading.
- §9.2 acceptance (clean branch b417d05c):
  - `pnpm vitest run packages/translate/test/synthesized-names.test.ts packages/front/test/synthesized-names.test.ts` → exit 0, 9 passed
  - `gen-corpus-lean.mjs --check` → exit 0, 138 byte-identical; `gen-tsir-goldens.mjs --check` → exit 0, 51 byte-identical
- §9.3 reviewer mutations (types.ts, `npx vitest run packages/front/test/synthesized-names.test.ts`):
  - `isVariantOf` ignores `v.record` → killed (two named unions…)
  - `registerVariantRecords` refuses any existing id → killed (every function extracts…)
  - `declaredTypeNames` always empty → killed (2 tests)
  - variant structural key drops the tag → killed (3 tests)
  - enum site ignores `reservedNames` → killed (2 tests)
  - named union no longer overwrites its own record → survives; this line is on `main` and a re-mapping writes the same record (equivalent)
  - enum written even when its id is taken → survives; `owns` guarantees the same members (equivalent)
  - **`reservedNames` a plain `Set` instead of a `JournaledSet` → SURVIVES, NOT equivalent** (finding 1)
- Probes: cross-module (a union alias imported into another module maps as an unnamed, structural union there, with no collision against that module's `TgO`). A function-local `interface EnumXY` is refused TSL-E230 anyway. Order swap as above.
- §9.4 cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (599 valid, stale-tracker warning by design); `npx vitest run tests/vitest-projects.test.ts` → 7 passed.
- Findings:
  - [ ] 1. The checker-path rollback that releases a named union's reservations (the `JournaledSet` of `TypeMapCaches.reservedNames`, documented as "a refused union's reservations are rolled back with it") has no test. With `reservedNames = new Set<string>()` all 9 tests pass. Yet the leak is reachable and visible in TSIR. Reviewer probe, one module: `export type Bad2 = { readonly kind: "p"; readonly a: number } | { readonly kind: "q"; readonly f: WeakMap<object, number> }` plus `export const bad2 = (b: Bad2): number => (b.kind === "p" ? b.a : 0)`, then `export type Bad = { readonly kind: "2P"; readonly z: number } | { readonly kind: "y"; readonly w: number }` plus `export const bad = (b: Bad): number => (b.kind === "2P" ? b.z : b.w)`. On the branch, `Bad`'s variant `2P` is `Bad2P`. With the mutant it is `Bad2P-bdd0b4e7d7eb` (`Bad2` was refused after reserving `Bad2P`, and the reservation leaked). Add this case (or an equivalent one: a checker-path named union refused after its first variant reserved a name that a later declaration spells) to `packages/front/test/synthesized-names.test.ts`. Show it is killed by the plain-`Set` mutation, and list the pair in the implementer mutations.
  - [ ] 2. (nit, optional) `export type EnumCD = "c" | "d"`: the alias spells its own literal union's synthesized enum name. Because `declaredTypeNames` contains `EnumCD`, the enum is now `EnumCD-2433aab21a99`, though no other declaration takes that id; on `main` it was `EnumCD`. This is correct and deterministic, only less readable. Either exempt a type alias whose target is that same literal union, or record it as accepted in the handoff.
- baseline-only: n/a (no full gate: changes requested). Next review: rebase onto `main` (it moved: T-OUT-26 changed packages/translate/src). Then run the finding-specific test and mutation, and the pre-merge gate.

### 2026-12-02T00:50Z · wf30-impl-T-P2-51 · in-progress → review
- Did (finding 1): fixture `packages/front/test/fixtures/synthesized-names/input.ts` gains, at its end, `type Rf2` (variant `p` reserves `Rf2P`, variant `q` has a `WeakMap` field, so the union is refused TSL-E118 and rolled back) used by `rf2`, then `type Rf` whose variant `2P` spells `Rf2P`, used by `rf` (the reviewer's probe, renamed). New test in `packages/front/test/synthesized-names.test.ts`: "a checker-path named union refused after reserving a variant name releases it on rollback" (`Rf2`/`rf2` refused; `Rf`'s variants are `Rf2P` and `RfY`). The first test's refused list now names `t:…input.ts#Rf2` and `v:…input.ts#rf2` (TSL-E118) besides `BadU`. No source change.
- Finding 2 (nit): recorded as accepted, not changed. `type EnumCD = "c" | "d"` gives the enum `EnumCD-2433aab21a99`: correct and deterministic. An exemption would have to decide from the syntax that the alias's target is exactly that literal union (literal-node text vs value is T-P2-50's ground), and would be a new guard for readability only.
- Implementer mutation (new): `TypeMapCaches.reservedNames` a plain `new Set<string>()` instead of the `JournaledSet` → killed ("a checker-path named union refused after reserving a variant name releases it on rollback": `Rf2P-e44e27090ce3` instead of `Rf2P`). Earlier list unchanged.
- Acceptance:
  - `pnpm vitest run packages/translate/test/synthesized-names.test.ts packages/front/test/synthesized-names.test.ts` → exit 0, 10 passed (2 files; the Lean/Node rows of input.ts still agree)
  - `gen-corpus-lean.mjs --check` → 0, 138 byte-identical; `gen-tsir-goldens.mjs --check` → 0, 51 byte-identical
  - `pnpm check` exits 0 → deferred to §9 step 5
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (599 valid, stale-tracker warning by design); `npx vitest run tests/vitest-projects.test.ts` → 7 passed.
- Pre-review gate: `npx vitest run packages/front` → 0, 109 files, 7353 passed; `npx vitest run packages/translate` → 0, 105 files, 1401 passed; check-steps one module at a time: 71-census-freshness 0, 71-tsir-determinism 0, 72-tsir-goldens 0, 73-assumptions 0 (load 26-35). 74-corpus-lean / 75-lake-corpus not re-run: no source change since the previous entry (only a front test fixture and a test), and their inputs are unchanged.
- Not rebased: the branch is still on its base; the rebase onto `main` (T-OUT-26 moved packages/translate/src) is the reviewer's §9 step 5.

### 2026-12-02T00:00Z · wf30-rev-T-P2-51 · review (approved (train))
- §9.1 (re-review of 65b9dbcd, now 7eed5358 after rebase): the new diff is a fixture tail (`Rf2` refused TSL-E118 by its WeakMap field after reserving `Rf2P`; `Rf` whose variant `2P` spells `Rf2P`) and one test, as finding 1 asked; no source change. Tracker diff vs `main` empty. Files outside `touches`: only the `vitest.config.ts` `SPAWNING_TESTS` entry (membership-only, §8; rebased cleanly next to T-FLOW-31's entry). Finding 1: fixed. Finding 2 (nit): recorded as accepted by the implementer; I agree (correct, deterministic, readability only). Deviation "74/75 not re-run by the implementer": moot, I ran both on the rebased tree (below).
- Rebased onto `main` 7379bdef (twice: main moved during the first gate with T-FLOW-31, which touches packages/front and packages/translate, so the whole pre-merge gate was re-run on the final tree). No conflicts.
- §9.2 acceptance (final tree 7eed5358):
  - `pnpm vitest run packages/translate/test/synthesized-names.test.ts packages/front/test/synthesized-names.test.ts` → exit 0, 10 passed (2 files)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 138 byte-identical; `scripts/gen-tsir-goldens.mjs --check` → exit 0, 51 byte-identical
  - `pnpm check` exits 0 → left to the merge train's full gate (§9.1)
- §9.3 reviewer mutations (types.ts, `npx vitest run packages/front/test/synthesized-names.test.ts`, file restored after each):
  - `reservedNames` a plain `new Set<string>()` instead of the `JournaledSet` → killed ("a checker-path named union refused after reserving a variant name releases it on rollback"): finding 1 closed
  - reservation release after `registerVariantRecords` (l.881) dropped → killed (two named unions … either nesting order)
  - reservation add (l.1699) dropped → killed (4 tests)
  - Schema-path release on refusal (l.3196) dropped → killed (case-only tags)
- R4: the task lists no regenerated artifact; both generators' `--check` byte-identical on the rebased tree.
- Pre-merge gate on 7eed5358 (load 13.8 → 19.6): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (601 valid, stale-tracker warning by design); `npx vitest run tests/vitest-projects.test.ts` → 0, 7 passed; `npx vitest run packages/front` → 0, 109 files, 7353 passed; `npx vitest run packages/translate` → 0, 106 files, 1426 passed; check-steps one module at a time: 71-census-freshness 0, 71-tsir-determinism 0, 72-tsir-goldens 0, 73-assumptions 0, 74-corpus-lean 0, 75-lake-corpus 0.
- baseline-only: n/a (no full gate run by the reviewer; the train runs it).
- Verdict: approved (train). Status stays review.
train: ready

### 2026-12-02T02:30Z · wf30-train-5 · review → done
- Merge train wf30-train-5 (§9.1): carried T-P2-51 alone; stack = main 7379bdef + this branch (fast-forward, no rebase needed), top 29b5acd8. R4: no regenerated artifact listed, nothing regenerated.
- full gate: train wf30-train-5, `pnpm check` exit 1, baseline-only: yes. 92 of 93 steps ok (every check-step from 10 to 90 included); vitest 12969 tests: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests, plus 1 load flake: `packages/front/test/scale-sweep.test.ts` > "10,000 interfaces, each with an object literal of its record, are extracted within 20 s" took 33251 ms (1-min load up to 42.3 during the run). §11 rule 10: re-run alone on the stack top → passed, 6323 ms (load 23.6). Regression probe on the same worktree: main 7379bdef 6091 / 6246 ms, stack 6829 / 6282 ms (load 16-24): no slowdown from this diff.
- `main` did not move during the gate.
