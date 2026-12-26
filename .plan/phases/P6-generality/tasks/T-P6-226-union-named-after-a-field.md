---
id: T-P6-226
title: "A union written in place in a field of an alias is declared under the field's name, and takes the declaration of an alias or of another field with that name"
phase: P6
lane: front
status: done
owner: wf180-impl-T-P6-226
claimed_at: 2026-12-26T02:11Z
size: S
priority: normal
depends_on: [T-P6-154]
human_gate: null
touches:
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/test/field-named-union.test.ts"
  - "packages/front/test/fixtures/field-named-union/**"
  - "packages/front/test/generic-nil-alias.test.ts"
  - "packages/translate/test/field-named-union.test.ts"
  - "packages/translate/test/fixtures/field-named-union/**"
  - "fixtures/README.md"
  - "spec/README.md"
  - "spec/components/009-discriminated-unions.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-402                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-226 — a union declared under the name of a field

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf171-rev-T-P6-154`, which met it in a probe of the review. It is older than T-P6-154 (the same TSIR on `main` 49d5dcb4b). In every probe it is loud: the emitted Lean does not elaborate, or the translator refuses a caller `TSL-E512`.

## Goal
A union that no alias of the module declares has a structural name, wherever it is written.

## Why
```ts
export type R = { readonly k: "x"; readonly n: number } | { readonly k: "y" }
export type S = { readonly R: { readonly k: "p" } | { readonly k: "q" } }
export const r = (x: R): number => (x.k === "y" ? 0 : x.n)
```

`mapAliasTargetNode` maps the field `R` of the type literal `S` with the field's name as the name hint of its union, and a hinted union is registered under `t:<file>#<hint>` with no look at what is there. So the union `p | q` replaces the declaration of the alias `R`, whose readers are then emitted over the wrong type ("The environment does not contain `Union_R.n`"). Two aliases with a field of the same name and other members meet in the same way: `type A = { body: P1 | Q }`, `type B = { body: P2 | Q }` give one declaration `body`, the last one mapped.

A name hint is a declaration's name only for the statement of the alias that declares the union (`declares` in `mapAliasTargetNode`, T-P6-154).

## Read first
- `mapAliasTargetNode` (`TypeLiteral` case) in `packages/front/src/types/naming.ts`; `unionIdentity`, `variantRecordIdentity` and `mapDiscriminatedUnion` in `packages/front/src/types/map-type.ts`

## Instructions
1. Record the failure red: the example in both orders of the two aliases, a recursive `R` that holds a value of `S`, two aliases with a field of one name, a field named as an interface or an enum of the module, and the field nested in another type literal.
2. Give a union that no alias declares its structural identity in these positions too. Check what else reads a hint that is no alias's name (`mapConditional`, `mapSchemaUnionMembers`, the last lines of `mapAliasTargetNode`).
3. The names in the goldens may change: list the regenerated files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/field-named-union.test.ts packages/translate/test/field-named-union.test.ts` → exit 0, red before the fix: the TSIR declarations, and Node-vs-Lean rows
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- The text mapper of a Schema union (T-P6-212).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T03:05Z · wf180-impl-T-P6-226 · in-progress → review
- Did: one rule. Only the alias that declares a union (`declaredUnionOf`, T-P6-154) gives it a name. The free name hint is gone from `mapType`, `mapConditional` and `mapUnion`; what is left is `union`, the declaring alias, given by `mapNamedUnion` and by the declaring statement in `mapAliasTargetNode`. A field of an alias's type literal is mapped by `mapPropertyField`, as the field of a value is, and no longer as an alias target of its own.
- Instruction 2: the three readers of a hint that is no alias's name are answered. `mapConditional` and the last lines of `mapAliasTargetNode` take none. `mapSchemaUnionMembers` gets the alias's own name only, never a field's; its nested call by a constant's name is in the text mapper that T-P6-212 deletes.
- Neighbouring forms with the same cause, covered: a field named as an enum (the enum was replaced by the union), an interface, a class or a record alias; nested, optional, beside a nil, in parentheses, computed (`Exclude`), boolean tags; the alias in flight, and held by the field's union; either order of the aliases; the instances of a generic record alias. Also the second record an alias declared that no value has: `{ o?: R }` had the bare `R` at the alias and an option of `R` at its values.
- Red first: with the two source files of the base, 7 of the 10 tests written then fail, by the wrong declarations and by Lean's rejection of the module.
- Acceptance:
  - `npx vitest run` on 30 files, `field-named-union` of both packages, `lower-panic` and the source guards included → exit 0, 604 passed, on this tree. Before the rebase: 116 files (every front test that names the mapper, a type module or an alias) → exit 0, 6581 passed
  - `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check` → exit 0, no file changed, so instruction 3 has nothing to list
  - `pnpm check` → deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs --touches-diff T-P6-226`, spec `check-registries`/`check-links`/`check-ccr` → exit 0. The static steps of §9.2 → exit 3 (their pass). `run-check.mjs --step`, one at a time: 71 (both), 72, 73, 88 → exit 0. `verify.test.ts -t "exits 0, writes a schema-valid report"` → exit 0, digest unchanged
- Effect on the 549 fixture projects (modules and outcomes compared before and after the change, on the base of the draft): 4 differ. `generic-nil-alias` (a field `U2` had named a union), and three that lose records no value had. In `substitution-base` the aliases `HeldUndef` and `HeldNull` are now refused `TSL-E108`, the code their values already had.
- Mutants (`.tmp/mut.py`), 12, 10 killed: F1 the field's name names its union, F2 a field is an alias target, F3 a field mapped without its optional flag, F4 every union node declares, F8 the member nodes unnamed, by `field-named-union`; F5 every node of the name declares, F6 no node declares, F7 flattened members unnamed, F11 a named union mapped without its name, F12 the name lost beside a nil, by `generic-nil-alias` (some by `nilable-union-alias` too). F4 survived the first version of the tests; the row of `two-aliases.ts` was added for it.
  - Survivors, equivalent: F9 and F10 pass the alias's name in place of `union`. They differ only when no alias declares the members, and then the union is no union of two or more distinct object types, or its alias was set aside: no name is read, or the declaration is refused.
  - Run before the rebase; it changed neither source file.
- Tree: 142587b4829506f1c396d3ab62247859cd2d946e before this entry; base 3534c5ebcfc23645546a53bafac9e1fdb79f88d5
- Baseline-only: not applicable (no full check, §9.2)
- Hubs: none held
- Flakes: step 71-census-freshness failed once, before the rebase, at a 1-minute load of about 72: one qadi module was `extraction-failed`, another one in each of the two replays (`SubjectSet.ts`, `TraceKey.ts`). A mutant may have been in the source when that run began, as I started the steps before the mutants had ended; every result of that batch was discarded. Alone on this tree → exit 0, at load 42.
- Deviations:
  1. `generic-nil-alias.test.ts` pinned the field's name `U2` of a union no alias declares; two expectations now have the structural name. Listed in the claim commit.
  2. The change was drafted in a detached worktree while T-P6-237 held `map-type.ts`, and applied here after the claim.
  3. `vitest.config.ts` left `touches`: only a `SPAWNING_TESTS` entry is added (§8).
- Open: T-P6-272 filed: the alias of a union that names a member twice (`Xy | Yz`, both with `Y`) is refused `TSL-E103` while its uses are extracted. Another cause (the members are read node by node), older than this task. Unchanged: an unnamed union is the declared one with the same variants only when that one is mapped before it, so an alias before the declaration has a structural union of its own; the values convert, and the three orders probed elaborate.
- Next: a reviewer may probe a field of an intersection's type literal and an imported alias with such fields.

### 2026-12-26T04:08Z · wf180-rev-T-P6-226 · review → done
- Verdict: approved, merged under PROTOCOL §9.2. The rule is general: no caller of `mapUnion` is left that passes anything but the declaring alias. Tracker diff empty; `--touches-diff T-P6-226` → exit 0. The five deviations are accepted.
- Finding, fixed here: `field-named-union.test.ts` extracted in a `beforeAll`, which `memo-in-tests.test.ts` ("every front test file extracts inside its tests") refuses. The front suite found it; the handoff's file list had not. The file reads the fixture through `memoInTests` now, with the same assertions. After the change both files → exit 0, 21 passed, and the five mutants the file owns (M1, M2, M4, M8, M10) are still killed.
- Acceptance: the two test files and `generic-nil-alias` → exit 0, 25 passed; `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` `--check` → exit 0, no file changed.
- Probes, 12 modules on this branch and on main af8113fb4 (TSIR, then the emitted Lean elaborated): a field whose members are some of a declared union's, in both orders; an intersection's type literal; imported aliases; containers, tuples, literal and function fields; generic record aliases; recursive aliases; `typeof X.Type` of a Schema union; an indexed access and `Partial`; parenthesized members; a namespace. No declaration is refused that main extracts. Two modules Lean rejects on main elaborate here (`I["R"]` and the parenthesized alias, each beside an alias `R`), and an imported alias keeps its own members.
- Mutants, 11 of 11 killed: M1 the field names its union, M2 every union node declares, M4 a field mapped without `mapPropertyField`, M8 no structural name, M10 the optional flag dropped → `field-named-union`; M3 every node kind declares, M5 the name lost beside a nil, M6 lost when flattened, M9 a named union mapped without its name, M11 the member nodes dropped → `generic-nil-alias`; M7 a Schema union without its alias → `union-capability`.
- Pre-merge gate, on the tree rebased onto af8113fb4 (main has moved since by plan commits only):
  - `heavy.mjs --kind suite -- npx vitest run packages/front` → exit 1, 10705 passed, 9 failed: the finding above, and 8 files that timed out at 30 s (1-minute load between 84 and 221). Each of the 8 passed alone, at a load of 80 to 109: `library-container-names`, `lower-expr`, `refused-enum-member-names`, `sibling-declarators`, `spec-libcall-guard`, `this-parameter-generic`, `t-p5-17-effect-sequential-assumption`, `tuple-types`. The suite was not repeated after the fix, which changes one test file.
  - `heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4259 passed. A first run was stopped and discarded: the mutants of the changed test had overlapped it.
  - Source guards and the listed boundary tests → exit 0, 579 passed; the digest test of `verify.test.ts` → exit 0.
  - Static steps of §9.2 → exit 3 (their pass). Steps 71 (both), 72, 73 → exit 0. Step 88 failed once (`luxon: extract exited 2`, at a load of up to 209), and alone → exit 0, at load 72.
  - `typecheck:packages`, front hygiene, `check-plan`, the three spec checks → exit 0.
- R4: no regenerated artifact listed or changed.
- Full gate: deferred to the sentinel (§9.2). Baseline-only: not applicable.
- Hubs: none held.
