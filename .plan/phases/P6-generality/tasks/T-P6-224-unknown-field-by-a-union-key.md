---
id: T-P6-224
title: "`T[k]` with `k: \"a\" | \"b\"` on a `const` object literal whose fields are `unknown` is refused TSL-E101"
phase: P6
lane: front
status: done
owner: wf179-impl-T-P6-224
claimed_at: 2026-12-25T22:20Z
size: S
priority: normal
depends_on: [T-P6-214]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/literal-union-keyed-record-access.test.ts"
  - "packages/front/test/unknown-field-by-union-key.test.ts"
  - "packages/front/test/fixtures/unknown-field-by-union-key/**"
  - "packages/translate/test/unknown-field-by-union-key.test.ts"
  - "packages/translate/test/fixtures/unknown-field-by-union-key/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-224 — unknown field by a key of a union of literals

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf177-impl-T-P6-214: found by the probe of that task. Loud: a located refusal.

## Goal
A read `rec[k]` whose key is one of the literal's own keys gives an `unknown` field as `rec.a` does.

## Why
```ts
interface H { readonly a: unknown; readonly b: unknown }
function show(v: unknown): string { return typeof v === "string" ? v : typeof v }
export function read(k: "a" | "b", h: H): string { const t: H = { a: h.a, b: 2 }; return show(t[k]) }
```
is refused: "an `unknown` value used as the operand of a cast". `literalUnionKeyedRead` emits a match on `k` whose last arm is `undefined as T`, a recorded assumption; at `T = unknown` that cast is a use of an `unknown` value. After a test (`t[k] !== undefined`, `Array.isArray(t[k])`) the whole match has the checker's narrowed type, not the carrier's.

## Read first
- `packages/front/src/lower/expr.ts`: `literalUnionKeyedRead`, `lowerFieldRead` (T-P6-214), `unknownReadType`

## Instructions
1. Red first: the example, with fields that are all `unknown` and with one that is not, not tested and after each test of T-P6-214.
2. The fallback arm stays a failure of the model: `undefined` is a value of the carrier, so an arm that gives it would be a wrong value where the key's type is wrong. Each arm reads its field through the one rule of a field.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/unknown-field-by-union-key.test.ts packages/translate/test/unknown-field-by-union-key.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form that is admitted
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A module constant that holds an `unknown` value (TSL-E101 at its declaration).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T22:34Z · wf179-impl-T-P6-224 · in-progress → review
- Did: `packages/front/src/lower/expr.ts` only.
  - The arm no key reaches is `undefined` asserted a `never` (`NEVER`), no longer `undefined as T`. A `never` lands at every type, so the arm fails the model also where `undefined` is a value of the read's type: `unknown`, a type that holds `unknown` values (`{ a: xs, b: ys }` of lists), `undefined`, `null`. This changes the TSIR of every read of T-P6-23, not its meaning; no corpus file has one.
  - `literalUnionKeyedRead`: if one of the fields is the carrier, the whole read goes through `unknownReadType`, the rule of such a field.
  - `memberReadType` / `kindsOf`: after a test, an arm reads what its field holds of the kind tested (the `string` of a `string | undefined`). A field that holds nothing of that kind has no arm, and its key reaches the failing one. A type that does not say its kinds (a function, a map) keeps its arm at the declared type. The rule also holds where no field is `unknown`: `typeof t[k] === "string" ? t[k] : …` on `{ a: "s", b: 1 }` was refused by the translator and is admitted.
  - `carrierFieldDeclared` knows a union key (`memberSymbols`), so a callback, a `for…of` and `Object.values` over `t[k]` take the carrier.
  - `orUndefined`: `t?.[k]` over a field that holds `undefined` itself no longer gives an option of an option (it was TSL-E500).
- Acceptance (base d14f05ec9):
  - `npx vitest run packages/front/test/unknown-field-by-union-key.test.ts packages/translate/test/unknown-field-by-union-key.test.ts` → exit 0, 26 passed. Red with the source before the change: exit 1, 21 failed (run on the draft, whose base was T-P6-215's branch).
  - `gen-tsir-goldens.mjs --check` (53) and `gen-corpus-lean.mjs --check` (158) → exit 0, byte-identical; `gen-loop-examples.mjs --check` → exit 0
  - `pnpm check`: deferred to the sentinel (§9.2)
- Gates: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs` → exit 0; `--touches-diff T-P6-224` → exit 0, 12 paths. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 10 11 12 13 60 70 71 (both) 72 73 74 77 79 82 83 84 85 86 88 (full names) → exit 0, all passed. `verify.test.ts -t "exits 0, writes a schema-valid report"` → exit 0. The source guards of §9.2 → exit 0, 267 passed. `lower-panic*`, `unknown*`, `untagged*`, `literal-union*`, `math*`, `lower-expr` of front, `unknown*`, `named-unknown*`, `literal-union*`, `math*`, `mutation-expr-s*` of translate and `tests/vitest-projects.test.ts` → exit 0, 43 files, 1207 passed.
- Tree: c09ddfe97634c29253a8e0e8cf35b025b76f6790 (before this entry)
- Baseline-only: not judged (no full check, §9.2)
- Mutations (hand-applied on the final tree, 20; 19 killed by a test, 1 by the type checker):
  - carrier rule off; carrier only when every field is one; carrier arm read by `memberReadType`; arm at the declared type; off-kind arm kept; undecided field dropped; union key names no field; every field must be the carrier for a callback; nested option, `null` option and `undefined` field under `?.`; union members not looked at; nils not held; a list or a nil without a kind; undecided member skipped; both nils as one → `unknown-field-by-union-key.test.ts` (front, translate or both)
  - several kinds read as the first; fallback at the read's type → `literal-union-keyed-record-access.test.ts`
  - the early return of a refused carrier read dropped → no test (the refusal is recorded either way), `tsc` error TS2322
- Probe: about 70 functions, all tests of T-P6-214 with all fields `unknown` and with one that is not, `?.`, number keys, one-literal keys, lies of a predicate.
- Regenerated artifacts: unchanged. Hub `packages/front/src/lower/expr.ts`: clean, from `git merge-tree` with T-P6-206 (the one conflict is in the append-only `fixtures/README.md`).
- Flakes: none.
- Deviations: 1. `touches` +`literal-union-keyed-record-access.test.ts` in the claim commit: it pins the type of the failing arm. 2. The draft was written on T-P6-215's unmerged branch while the hub was full, then moved to `main` when T-P6-215 was blocked; nothing of T-P6-215 is in the diff. T-P6-215 changes the callers of `carrierFieldDeclared` and will meet this change on its rebase; the draft passed these tests there.
- Open: T-P6-247 filed (a field named `0` read after a test is bound as `let 0_some_3`, which Lean rejects; older, any spelling). T-P6-248 filed (`Array.isArray(t[k])` beside a `string` or a mutable list leaves a union of lists, refused; rows `mixedSize`, `mixedMapped` in `refused.ts`). A field with no conversion into the carrier (a record, a `Date`, a function, a union of primitives) beside an `unknown` one stays TSL-E512, as where such a value is passed at `unknown`; T-P6-218 has the record.
- Next: the reviewer runs the pre-merge gate of §9.2.

### 2026-12-25T22:40Z · wf179-rev-T-P6-224 · review → in-progress (changes requested)
- Verdict: changes requested. Every form of the Goal (a field declared `unknown`) is right; the arm rule this diff adds is general for one kind only.
- [x] **F1. `memberReadType` narrows an arm only when the read has exactly ONE kind** (`others.length > 0` → the declared type). A test that leaves several kinds is still refused by the translator with the same error the single-kind arms had (TSL-E512, "`T | undefined` → … has no conversion"), where `t.a` is admitted. The handoff does not say so. Refused, with `k: "a" | "b"` on a `const` literal:
  - `{ a: string | undefined; b: number }`: `t[k] !== undefined ? t[k] : "none"` (`str | undefined → StringOrNumber`)
  - `{ a: string | number | undefined; b: number }`: the same test
  - `{ a: string | number | boolean; b: string }`: `typeof t[k] !== "boolean" ? t[k] : "none"`
  - `{ a: string | null | undefined; b: string | undefined }`, and both fields `string | null | undefined`: `t[k] !== undefined ? t[k] : "u"`

  Same cause, so it belongs here (quality rule), not in a new task. The rule is the intersection of the kinds the field holds with the kinds of the read: all held kinds kept → declared; none → no arm; one → that member; every kind of the read → the read's type; one present kind and a nil → an option of it. A throwaway prototype of exactly this in `memberReadType` admits all five, 408 Node-vs-Lean rows pass, and the tests of this task and of T-P6-23 stay green (43 passed). A strict subset of several non-nil kinds that is not the read's whole set has no declaration to name: decide it (name the union, or a located refusal) and state it in the handoff.
- [x] **F2.** Add Node-vs-Lean rows for these forms (translate) and arm-type rows (front), and kill a mutant of each case of the intersection. The doc comments of `memberReadType` and `literalUnionKeyedRead` ("narrowed to one kind of value") change with the rule.
- [x] **F3 (minor).** Replacing `unaliased(type, decls)` by `type` in `kindsOf` survives. An alias of `string | undefined` and of `string` gives the same TSIR either way (the type mapper resolves it): add a row that needs the call, or say why it stays.
- Acceptance re-run on the branch rebased onto 52408dd5f: the two task test files with `literal-union-keyed-record-access` → exit 0, 40 passed; `gen-tsir-goldens --check` (53), `gen-corpus-lean --check` (158), `gen-loop-examples --check` → exit 0.
- Gates: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `--touches-diff T-P6-224` (12 paths) → exit 0; steps 10, 12, 70, 73, 74, 82, 84 → exit 0. No tracker in the diff. The pre-merge gate was not run (not approving).
- Probes: 360 Node-vs-Lean rows on forms the fixture does not have (`switch (typeof t[k])`, a template, an element read, `satisfies`, three keys of three types, `??`, `!`, a lying predicate, enum and boolean literals, a record beside a number) → exit 0. Each `unknown` form still refused is refused for `t.a` too (`as string`, `=== 2`, `filter`, `Record<K, unknown>`, an asserted optional receiver).
- Mutations: 12 applied, 9 killed (fallback at the read's type, off-kind arm kept, no narrowing, carrier rule on every field, carrier declaration on every field, `null` option under `?.`, optional field, arm order, no option under `?.`). Survivors: F3, and two guards of `receiverProperty` (tuple, `nonNullable`) that this diff only moved from T-P6-214.
- Deviations: 1, 2, 3 and 5 accepted. 4 (a field with no conversion into the carrier stays TSL-E512) accepted: it is refused wherever such a value is passed at `unknown`.
- Baseline-only: not judged (no full check, §9.2).
- Next: the implementer closes F1 to F3; the next review repeats steps 1 to 4 for the new diff, then runs the pre-merge gate.

### 2026-12-25T23:19Z · wf179-impl-T-P6-224 · in-progress → review
- Did: `packages/front/src/lower/expr.ts`, the two task fixtures and tests, the provenance row.
  - F1: `memberReadTypes` (was `memberReadType`) reads an arm at the kinds its field holds that the test left, of any number. All: the declared type. None: no arm. One: that member. Several: the union of the field's own members of them. A nil beside them: an option. Both nils alone have no type: two reads behind `t.a === undefined`.
  - Decision on a strict subset of several kinds (`{ a: string | number | boolean; b: bigint }` after `typeof t[k] !== "boolean"`): the union is NAMED. `keptUnion` gives the checker's parts of the field to the type mapper (`declaredUnionOf` / `mapNamedUnion` / `mapUnion`), so it is the declaration `t.a` has after the same test. No refusal, no second naming rule. The rule "every kind of the read: the read's type" is this case too: the field's own members are used, not the read's.
  - Same cause, found by the probe and covered: objects had no kind, so `{ a: X | undefined; b: X }` after `!== undefined` was TSL-E512 for a tagged union, a map, a set, a tuple, a function, an `Effect` and a `RegExp`; and a test of the tag (`t[k].kind === "circle"`, `switch`) was TSL-E512 for every tagged union. A variant is now a kind, by its tag; any other object is a kind by its type. An object of another family than the read's is never dropped: it keeps its arm, and the translator refuses it as before.
  - A function field after `typeof t[k] === "string"` or `=== undefined` no longer keeps an arm (rows `undecided`, `undecidedMember` changed): it is no such value.
  - F2: rows `left*`, `object*`, `tag*`, `lieLeft` (translate, against Node) and `left*`, `object*`, `tag*`, `claimed*` (front, arm types). Doc comments of `memberReadTypes` and `literalUnionKeyedRead` rewritten.
  - F3: the call is removed. No code of `packages/front/src` declares an `alias`, the mapper gives an alias as its target; a type that named one would say no kinds, and its arm would stay as declared (loud).
- Acceptance:
  - the two task test files with both `literal-union-keyed-record-access` files → exit 0, 55 passed
  - `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check` → exit 0
  - `pnpm check`: deferred to the sentinel (§9.2)
- Gates: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `--touches-diff T-P6-224` → exit 0. `run-check.mjs --step` 10 11 12 13 60 70 71 (both) 72 73 74 77 79 82 83 84 85 86 88 → exit 0 each. Hygiene and step 70 failed first on `kind === "record"`; the variable was renamed and both pass. The runs below and the other steps are from before that rename; typecheck, hygiene, step 70, the mutants and the four files above are from after it.
  - `unknown*`, `untagged*`, `literal-union*`, `math*`, `lower-expr*` of front, `unknown*`, `named-unknown*`, `literal-union*`, `math*` of translate, `tests/vitest-projects.test.ts` → exit 0, 532 passed; `packages/front/test/lower-panic*` → exit 0, 406 passed; `packages/translate/test/mutation-expr-s*` → exit 0, 281 passed; the source guards → exit 0, 267 passed; `verify.test.ts -t "exits 0, writes a schema-valid report"` → exit 0
- Tree: c5cda7309e2eaf52fe664ef3b930bea7197a46e4 (before this entry); base 52408dd5f
- Baseline-only: not judged (no full check, §9.2)
- Mutations of the new rule (hand-applied, 44): 39 killed by a test, 2 by `tsc` (each `"code" in …` return dropped), 3 survive.
  - Every case of the intersection is killed by `unknown-field-by-union-key.test.ts` (front): no narrowing, none kept, first of several, always the union, union of all parts, the read's type for several, no declared name, each nil lost, both nils as one, the split read (second lost, negated, swapped, reversed), an arm of no kind kept, undecided dropped or always kept, each object type, a variant without its tag. `map` is killed by the translate file.
  - Survivors, equivalent: (1) the early return where every kind is kept: rebuilding gives the same declaration; it spares checker queries. (2) the tag field left out of a variant's kind: its family already keeps a variant told by another field (row `tagOther`). (3) a union member that says no kind skipped instead of ending the search: the mapper builds no union with one.
- Regenerated artifacts: unchanged. Hub `packages/front/src/lower/expr.ts`: clean, from `git merge-tree` with T-P6-206 and with `main`.
- Flakes: none.
- Deviations: none.
- Open: still refused, for reasons outside the arms: `typeof` and `=== "x"` on a value that may be both nils (TSL-E500, for a parameter too); `t?.[k]` whose value may be both nils (TSL-E500); a call `t[k]()` (TSL-E213; `t.a()` is refused too, TSL-E214); two function fields whose types are written out twice instead of by one alias (TSL-E103, also with no test); a sub-union told by another tag field (row `tagOther`; `t.a` is refused too).
- Next: the reviewer runs the pre-merge gate of §9.2 on the rebased tree.

### 2026-12-25T23:52Z · wf179-rev-T-P6-224 · review → done (approved)
- Verdict: approved. F1, F2 and F3 are closed. The rule is now the intersection of the kinds the field holds with the kinds the test left; naming the union of a strict subset, through the type mapper, is accepted.
- Diff: `packages/front/src/lower/expr.ts`, tests, fixtures and the provenance row only; no tracker. Rebased twice onto `main`. One conflict, in `SPAWNING_TESTS` of `vitest.config.ts` (T-P6-216 added an entry at the same place): both entries kept.
- Reviewer row (§9.2 rule 2): `mixedSecond`, a read whose `unknown` field is not the first one the key names. It kills "a callback over `t[k]` looks at the first key only", which survived every row before it.
- Acceptance, on the rebased tree: the two task test files with both `literal-union-keyed-record-access` files → exit 0, 55 passed; with `mixedSecond` the two task files → exit 0, 38 passed. `gen-tsir-goldens --check` (53), `gen-corpus-lean --check` (158), `gen-loop-examples --check` → exit 0. `pnpm check`: deferred to the sentinel (§9.2).
- Pre-merge gate (tree 1c3037d9f814245c787deb80b1e7efa9f175fa28):
  - `heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 239 files, 10393 passed; `packages/translate` → exit 0, 304 files, 4243 passed
  - the static steps of §9.2 rule 3 → exit 3 (the pass of a partial run); steps 71 (both), 72, 73, 88 → exit 0
  - source guards → exit 0, 267 passed; the eight extra files of the prompt → exit 0, 312 passed; `verify.test.ts -t "exits 0, writes a schema-valid report"` → exit 0
  - `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `--touches-diff T-P6-224` (12 paths) → exit 0
  - `main` moved by plan commits only after that run: nothing to run again.
- Probes: 40 throwaway functions the fixtures do not have (`switch (typeof t[k])`, named aliases, literal members, a generic receiver, a landing in a list and a record, a loop, two keys, `Date`, variants of three tags, a lying predicate), 226 Node-vs-Lean rows on the 28 that are emitted → exit 0. Each refused one is refused for a plain read too, except two: an optional field (refused by T-P6-23 on purpose), and `t[k] instanceof Date` beside a field of primitives, filed as T-P6-257 (the checker leaves `string & Date`; loud, another cause).
- Mutations: 25 applied by hand, 21 killed, 4 survived: the first key only (killed now by `mixedSecond`); a variant named by its tag without the tag field, and the early return where every kind is kept (equivalent, as the implementer says; checked); the tuple guard of `receiverProperty`, which this diff only moved from T-P6-214.
- Hub `packages/front/src/lower/expr.ts`: clean, from `git merge-tree` with T-P6-206.
- Regenerated artifacts: none listed, none changed (R4).
- Baseline-only: not judged (no full check, §9.2). Flakes: none.
- Deviations: none.
