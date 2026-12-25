---
id: T-P6-154
title: "A union reached through a generic alias of a nil (`type M = Maybe<U>`) is a second declaration, and `v.n ?? d` at it is refused (TSL-E512)"
phase: P6
lane: front
status: done
owner: wf171-impl-T-P6-154
claimed_at: 2026-12-25T10:10Z
size: S
priority: normal
depends_on: [T-P6-139]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/test/generic-nil-alias.test.ts"
  - "packages/front/test/fixtures/generic-nil-alias/**"
  - "packages/translate/test/generic-nil-alias.test.ts"
  - "packages/translate/test/fixtures/generic-nil-alias/**"
  - "fixtures/README.md"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/front/test/synthesized-names.test.ts"
  - "packages/front/test/fixtures/synthesized-names/schema.ts"
  - "packages/translate/test/schema-tagged-struct.test.ts"
  - "packages/translate/test/fixtures/schema-tagged-struct/input.ts"
  - "packages/translate/test/schema-nested-record.test.ts"
  - "packages/translate/test/fixtures/schema-nested-record/input.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "proof/TsLeanProofs/SchemaUnionWidening.lean"
  - "proof/TsLeanProofs/MatcherUnion.lean"
  - ".reports/tsl/drt/mutation.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/census/qadi.json"
  - "spec/README.md"
  - "spec/components/009-discriminated-unions.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-397                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-154 — a union through a generic alias of a nil

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf147-impl-T-P6-139`, which met it in a fixture. It is loud, never a wrong value, and older than T-P6-139.

## Goal
A value whose type is an alias of `Maybe<U>` (`type Maybe<T> = T | undefined`) is an option of `U`, as it is for an alias of `U | undefined`.

## Why
Type-valid and extracted, then refused by the translator:

```ts
export type Maybe<T> = T | undefined
export type A10 = { readonly k: "x"; readonly n?: A11 } | { readonly k: "y" }
export type A11 = Maybe<A10>
export const orElse = (v: A10, d: A10): A10 => (v.k === "x" ? v.n ?? d : d)
```

`TSL-E512`, "self at body[0].value.then.l: A11 | undefined → A10 | undefined has no conversion": the field is `Opt<A10>`, but the type of the expression `v.n` is mapped through the alias `A11`, which declares the members of `A10` a second time. T-P6-139 follows an alias whose target node is a union that adds a nil (`unionAliasBesideNils`); `Maybe<A10>` is a type reference, so it is not followed.

## Read first
- `unionAliasBesideNils`, `unionAliasOf` and `mapNamedUnion` in `packages/front/src/types/map-type.ts` (T-P6-139)

## Instructions
1. Record the failure red: the example, a parameter at `A11` passed (narrowed) to a function of `A10`, `NonNullable<A11>`, and an alias of a generic alias of the other nil.
2. Follow the alias when its target without the nils carries the name of a declared union. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/generic-nil-alias.test.ts packages/translate/test/generic-nil-alias.test.ts` → exit 0, red before the fix: the TSIR types, and Node-vs-Lean rows with the nil and a present value
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- An optional field at such an alias (T-P6-139: it is at the union already).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T14:45Z · wf171-impl-T-P6-154 · in-progress → review
- Did: one rule replaces the by-name mapping of union aliases and `unionAliasBesideNils`. The members of a union of object types, without the nils, decide its declaration (`declaredUnionOf`, `packages/front/src/types/map-type.ts`), whichever alias, generic, chain, `NonNullable`, `Exclude`, conditional, `NoInfer`, indexed access, intersection or in-place spelling reaches it. When several aliases have the same members: one that spells them, then one that adds no nil, then the first in the source. `mapType` and `mapAliasTargetNode` (`types/naming.ts`) ask it for every type and every alias target.
- Removed, as the rule covers them: `unionAliasBesideNils`, `unionAliasOf`, `isNilableUnion`, the name path of `mapType`, the "prints as its own name" shortcut of `mapDiscriminatedUnion`.
- Neighbouring forms with the same cause, fixed here: a union recursive through `U | null` written in place (`TSL-E118` before); unions of the same interfaces in another order; `Maybe<U> & {}` (`TSL-E108` before); an alias of a generic instance; a use of a union refused `TSL-E109`, which some spellings still accepted; a variant record located at an earlier use instead of its member node; the alias of an Effect `Schema.Union` type, refused `TSL-E103` by the text mapper while its values mapped.
- Red first: with `main`'s two source files, 14 of the 15 tests written then fail (the other is the namespace control). The example of the task gave `A11` as a second declaration.
- Acceptance:
  - `npx vitest run packages/front/test/generic-nil-alias.test.ts packages/translate/test/generic-nil-alias.test.ts` → exit 0 (run with 16 other files after the last rebase: 18 files, 604 passed)
  - `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check` → exit 0. Changed files, all from the two `ValueRef` aliases: 2 goldens and the manifest (names, spans, two refusals fewer), the `MatcherUnion` and `SchemaUnionWidening` corpus files (names and source maps), and the two proofs that spell those names
  - `pnpm check` → deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, spec `check-registries`/`check-links`/`check-ccr` → exit 0; `run-check.mjs --step` 10 11 12 13 60 70 71 (both) 72 73 74 75 76 79 82 83 84 85, and 80 86 88 → exit 3 (its pass). 77, `80-lake-oracle` and 89 → exit 0 before the last rebase
- Affected tests: 441 files of `front`, `translate`, `cli` and `tests/` → 13652 passed, 4 failed in one file (see Flakes). Run before the last rebase; the 18 files above after it
- Regenerated artifacts (R4), in order goldens → corpus → digest. Claims part: `declarations` 409 → 407 and `extractionRefused` 10 → 8 (the two aliases); verdict, steps, register and the 956 theorems unchanged. `pr.json` re-pinned: module hashes and type names in reasons only, every count as before; step 80 passes against it
- DRT mutation (D-22 M3): `node scripts/drt-mutation.mjs --jobs 3` → exit 0: "600 mutants: killed 416 (4 by the nightly profile), survived 0, equivalent 6, uncompared 171, outside-only 5, unreachable 2, stillborn 0, errors 0; score 100 %". Every mutant has the status and the counts of the report on `main`. Run at an earlier commit of this branch with the same corpus hash 6d6f888669230b27; `--check-fresh` → exit 0 on this tree
- Census: qadi `refused` 540 → 539 (`Matcher.ts#ValueRef` is mapped); three other aliases of a Schema union carry their member's own code (`TSL-E118`, `TSL-E104`) in place of `TSL-E103`. Generality census unchanged
- Tree: 6cee5d8d10901bfc27d5a5051c6c7e14bdc1d5aa before this entry; base 23dffe1f04f414ef14f847f010ec6b58bbc00758
- Baseline-only: not applicable (no full check, §9.2)
- Mutants (`.tmp/mut.py`), 22 on the final rule, 20 killed, by `generic-nil-alias` unless named: M1 `mapType` ignores the members; M2 alias target ignores them; M3/M4 no / every target declares; M5 an intersection declares; M6 name and M7 target not compared; M8 spelling and M9 nil preference ignored; M10 parentheses and M11 unions not entered; M14 members in the given order; M15 no guard before the collection; M17 a generic alias in the table; M18 a refusal not consulted; M19, M20, M21 the site of a variant record; M23 no alias spells the members (`alias-chains`); M24 the rule for union and intersection nodes only (`nilable-union-alias`).
  - Survivors, equivalent: M12 (one member) and M13 (members that are no object types). An alias's name is read only by the discriminated union, which needs two or more object members, so only the wording of a refusal could differ. M16 and M22 survived on an earlier version and their code was deleted.
  - M8 to M23 except M18 and M19 ran before the last source change (`63b1e6a6a` in the first numbering), which did not touch their lines.
- Hubs: none held
- Flakes: `packages/front/test/thrown-type-long-chain.test.ts`, 4 tests, the extraction answered no module at a 5-minute load of 48; alone 11 of 11 runs pass at load 38 to 46. Its source has no type alias, so the rule returns before it reads anything. One census run reported `Identity.ts` `extraction-failed`; the next run and two replays of step 71 did not
- Deviations:
  1. `estimate miss`: `touches` grew by 6 plan commits, mostly regenerated files, reports and tests that pinned the old refusals.
  2. The goldens, the corpus and one run of the qadi census were regenerated in the worktree before the plan commit that lists them (§6 step 3 asks for the reverse order). Nobody held the files, and the census file was restored and made again after its commit.
  3. Tests changed with their meaning: `schema-tagged-struct`, `schema-nested-record`, `synthesized-names` and `adapter-effect` pinned `TSL-E103` for aliases the checker resolves. Four of those aliases are now built and read against Node in Lean; `OU`, `MU` and `XU` stay refused.
  4. In the panic register two entries were removed with their source lines, and three named kills added.
- Open: T-P6-212 filed (the text mapper of a Schema union is no longer reached). Unchanged and loud: a union distributed over an intersection (`Base & (A | B)`), `TSL-E103`.
- Next: a reviewer may probe unions of classes and of imported interfaces under two aliases, and must sample the DRT mutants (§9).

### 2026-12-25T16:14Z · wf171-rev-T-P6-154 · review → done (approved)
- Did: PROTOCOL §9 steps 1 to 5 under §9.2; rebased onto `main`; one commit after the rebase (the digest). No code or test change by the reviewer.
- Diff: 39 paths, all inside `touches` on `main` (`check-plan.mjs --touches-diff T-P6-154` → exit 0), no tracker edit. The rule is general: no union alias is resolved by its name any more, and the special cases for a nil are gone.
- Acceptance:
  - `npx vitest run packages/front/test/generic-nil-alias.test.ts packages/translate/test/generic-nil-alias.test.ts` → exit 0, 16 passed
  - `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check` → exit 0 (53 goldens, 158 corpus files)
  - `pnpm check` → deferred to the sentinel (§9.2)
- Tree: 1cb07a63284492cdf6805f3cd8de35a294105827 before this entry; base a12c3225f6314ac732148a0c030b4b25255d1661
- Baseline-only: not applicable (no full check, §9.2)
- Probes at the interface, each on this branch and on a clean `main` worktree, closed calls compared with Node by `#guard` in Lean: 40 functions over interfaces in two orders, instances, nested instances, chains of four aliases, boolean tags, mutual recursion through a generic nil, narrowing to a subset that another alias names, a `Pick`, a `Readonly` twin, tuples, records, maps, type predicates, `filter`, generic functions, and unions imported from another module. No wrong value, no new refusal, and less is declared twice. `main` refuses three of them that pass here (`TSL-E118` recursion written in place, `TSL-E500` on mutual recursion). Unions of arrays, functions, error classes and duplicate tags keep their code.
- Mutants (17 of my own, over 8 test files, base 59 passed): 15 killed: refused declaration ignored, and its guard inverted; nil preference inverted; lone-alias shortcut widened; guard before the collection gone; last alias in place of the first; nils in the key; `nilable` always false; name hint, target, not compared; site of a variant never, always a statement; the nil dropped; generic aliases admitted; no preference for the alias that spells the members. 2 survivors, equivalent: "some member is an object" in `membersKey` (only the discriminated union reads the name, as the implementer says of M13; literals beside a record and records with no tag were probed), and the `TypeAliasDeclaration` test in `declares` (it guards a cast; the only caller passes the alias statement).
- drt-mutation: reviewer sampled 81 (policy 2026-12-01: 31 of the two changed modules and 50 by hash), killed 38, registered equivalent 2, uncompared 40, outside-only 1, each as in the committed report. `roleNames:rel-flip:gt->ge:0` loops for 30 s in each case, so I stopped the run at 79 of 81 and ran the two that were left alone, that one with `--cases 8`: `outside-only`, as committed. `--check-fresh` → exit 0.
- Pre-merge gate on the rebased tree:
  - suites through the heavy-run queue: `packages/translate` → exit 0; `packages/front` → 10261 passed, 1 timed out (see Flakes); `packages/cli` → 993 passed, 1 failed: the digest, which was stale on `main` too after T-P6-209 (fixed there by 3ff718acc). After the second rebase, which brought only that digest, `PROTOCOL.md` and task files, and the regeneration: `npx vitest run packages/cli/test/verify.test.ts` → exit 0, 22 passed
  - static steps → exit 3 (pass); source guards and the eight named files → exit 0, 571 passed
  - `run-check.mjs --step` 71 (both) 72 73 74 75 76 77 79 80 (both) 86 88 89 → exit 0
  - `typecheck:packages`, front hygiene, `check-plan`, spec registries, links and ccr, `check-lean-axioms.mjs TsLeanProofs` → exit 0
- Regenerated artifacts (R4): goldens and corpus unchanged by the rebase. Digest regenerated: the kernel replay counts 2851 declarations since T-P6-209. Claims part against `main`: `declarations` 409 → 407 and `extractionRefused` 10 → 8, the two `ValueRef` aliases, as explained above; verdict, steps, register and theorems equal.
- Flakes: `packages/front/test/ownership-exact.test.ts`, "classifies exactness deterministically", timed out at 30 s in the suite (1-minute load about 60 to 80); the file alone passed, 571 of 571, at load 68 to 70.
- Deviations: 1 accepted. 2 accepted: nobody held the files, and the result is what the generators write. 3 accepted: the four tests pinned a refusal of types whose values were already mapped, and the aliases now admitted are compared with Node in Lean. 4 accepted: the two entries went with their lines, and the sweep test passes. 5 not reproduced: step 71 passes here.
- Open: T-P6-226 filed. A union written in place in a field of an alias is declared under the field's name, and replaces the declaration of an alias of that name. It is older than this task, loud in every probe, and has another cause (the name hint of a field).
- Next: T-P6-212 and T-P6-226 both touch `mapAliasTargetNode`.

### 2026-12-25T16:14Z · wf171-rev-T-P6-154 · done (correction of the probes line above)
- "40 functions" was an estimate, not a count. The closed calls compared with Node by `#guard` are those of the probe files over one module. The unions imported from another module were translated as a whole program with no refusal, and not run in Lean. The two probes of a field that has the name of an alias do not elaborate, here and on `main` (T-P6-226).
