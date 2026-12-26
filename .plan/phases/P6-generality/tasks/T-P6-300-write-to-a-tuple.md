---
id: T-P6-300
title: "`pop`, `push` and other in-place members on a local tuple are emitted as list writes, while its length and members keep the values of the type"
phase: P6
lane: front
status: done
owner: wf193-impl-T-P6-300
claimed_at: 2026-12-26T11:43Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/test/tuple-builders.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/translate/test/taken-nilable-elements.test.ts"
  - "packages/front/test/fixtures/tuple-builders/**"
  - "fixtures/README.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-412
---

# T-P6-300 — write to a tuple

> **Filed 2026-12-26 by the orchestrator**, from the coverage inventory the owner asked for (measured at 71744b2c2; the samples are in `~/.local/state/tslean-drafts/`).

## Goal
A write in place on a tuple is refused at its place (`TSL-E313`), as EL-COMP-016 says it is.

## Why
```ts
export function tup(): number { const t: [number[]] = [[1, 2]]; t.pop(); return t.length }   // Node: 0, Lean: 1
```

`admittedLocalBuilders` takes a tuple for an owned array. The emitter then writes `t := List.dropLast t` on the only member (a tuple of one is its member in Lean) and answers `t.length` from the type. `t[0] === undefined` and `t[0].length` are wrong too. No cast, and no assumption covers it. On other tuples the same write gives Lean that does not compile, which fails the whole `verify`.

## Read first
- `packages/front/src/lower/receiver-mutation.ts#admittedLocalBuilders`
- `/home/yopu/Project/Perso/tslean/research_notes/TypeScript full coverage for TSLean/issues/7-unsound-programs.md` W1

## Instructions
1. Red first: every in-place member of `Array` on tuples of one and two members, optional and rest members where they are accepted, through a const, a `let`, an alias and a loop.
2. A member that only reads keeps its answer. An array that was only inferred as an array stays a builder.
3. Look for the same test on a type kind elsewhere (index writes, `length` writes, `Array.isArray` narrowing).

## Acceptance criteria
- [x] `npx vitest run packages/front/test/tuple-builders.test.ts packages/front/test/receiver-mutation.test.ts` → exit 0, red before the fix
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel (§9.2))

## Out of scope
- A model of tuples that change length.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T11:50Z · wf193-impl-T-P6-300 · in-progress → review
- Did: `lower/receiver-mutation.ts#updatesAList`: a member of `Array` that writes its receiver needs an operand whose TSIR type is `array`. Asked at the four places a write is admitted: a builder statement, the element taken by `const x = t.pop()`, the write-back of a map entry, a fresh temporary. On a tuple the call is `TSL-E313` with its own reason. EL-COMP-007 §1 *A tuple is no list* and §4a, the `TSL-E313` row of EL-COMP-008; CCR-EL-412. No new code. EL-COMP-016 already said it (`TupleType`), unchanged.
- Rule: it asks for a list, not "is no tuple", so a new type kind is refused until it has an update. The one exception is a type the mapper refused: the declaration keeps that code (`TSL-E115` for an optional or rest member, `TSL-E104` for an interface that extends `Array`), since the safety net right after this check refuses it.
- Acceptance:
  - `npx vitest run packages/front/test/tuple-builders.test.ts packages/front/test/receiver-mutation.test.ts` → exit 0, 125 passed. Red before: with the source of T-P6-294, 37 of the 125 fail. Every write row also runs in Node.
  - Mutants: below, none survives
  - `pnpm check` exits 0: deferred to the sentinel (§9.2), not run, unticked
- Accepted programs that are lost: only in-place `Array` members on a tuple.
  - `[T[]]` with `pop`, `shift`, `splice`: the emitted update has the type of a list and drops an element of the inner list, so a wrong value was proved. A program that never reads the tuple again (`t.pop(); return 0`) was right only because nothing looked.
  - `[T[]]` with `push`, `unshift`, and other tuples (`[number]`, `[number, number]`) with any builder member: by its types the emitted Lean does not compile (read from the text here; built in the inventory for `[number]` and a pair), which fails the whole `verify`.
  - `const x = t.pop()`, temporaries (`([2, 1] as [number, number]).sort()`) and map entries: extracted, then refused by the translator (`TSL-E500`, `TSL-E512`), so no proof is lost.
  - Kept: reads, copies (`t.slice()`, `[...t]`) and writes of the copy, `Object.seal`, `Object.assign` of the same tuple type, `[...number[]]` (an array), arrays of tuples, every array.
- Instruction 3: `t[0] = v` and `xs.length = 0` are `TSL-E314` whatever the type (pinned); after `Array.isArray(t)` the type is still the tuple, refused (pinned). A union that holds a tuple is `TSL-E103`; a write through an array-typed second name, a parameter or a field was `TSL-E313` already.
- Affected files on the final tree: 49 files, 3782 tests, exit 0 (front receiver, ownership, tuple, builder and call-flow files; translate builders and tuples; cli pipeline, scale-bound; every `*guard*` test; vitest-projects). Before the claim, the same source on the head of T-P6-294: 60 files, 3883 tests, exit 0.
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-300`, `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check`, the three spec scripts → exit 0. Check-steps 10, 12, 60, 71 (both), 72, 73, 74, 79, 82, 83, 85, 86 → ok (partial run, exit 3 is its pass).
- Tree: 2c673a8106ec3780b60af975db3e25136bf11765 before this entry; base 1eca0aae6
- Baseline-only: no failing test seen in the final runs; no whole suite was run (§9.2)
- Probes (`mutation → killing test`, in tuple-builders unless named; run in the draft worktree on a byte-identical source file): temporary not asked → temporaryPop; statement not asked → popLength; taken element not asked → takenPop; map entry not asked → throughMapEntry; owner test dropped → receiver-mutation admits the owned local builders; missing receiver called a tuple → "a receiver the lowering did not keep"; `array` dropped → receiver-mutation admits the owned local builders; `tuple` admitted → popLength; refused types not excepted → optionalMember; message off → "names the tuple"; message always, flag inverted → receiver-mutation T-OUT-09.
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations:
  1. Touches: the fixture directory and the EL-COMP-008 row were added in the claim commit, `fixtures/README.md` by an amend commit on main, all before the edits.
  2. Synthetic rows of `receiver-mutation.test.ts` typed the pushed-to local `num`; they now type it as an array. No expectation changed.
  3. The rule reads the operand's type as it is, without following an alias: the mapper writes a structural alias out (`type P = [number[]]`, pinned as throughNamed, throughAgain, throughGeneric), and refuses a recursive one. An alias left in place would be refused, never admitted.
- Open: none.
- Next: the reviewer runs the package suite of `packages/front` and the digest test (§9.2 rule 3).

### 2026-12-26T11:56Z · wf193-rev-T-P6-300 · review → in-progress (changes requested)
- Verdict: changes requested on 4c74ae66c. The rule is right for a tuple and asked at the right four places, but `updatesAList` reads the operand's type without looking through `option`, so every in-place `Array` member under `?.` on an optional ARRAY is refused too, and is told it is on a tuple.
- Findings:
  - [x] **F1 (code): correct programs are lost.** `type.k === "array"` is false for `{ k: "option", some: { k: "array" } }`, the type of the receiver of `xs?.…`. Extracted on main, `TSL-E313` on the branch: `xs?.slice().sort()`, `xs?.slice()?.reverse()`, `m.get("a")?.slice().sort((a, b) => a - b) ?? []`, `m.get("a")?.filter(p)?.sort(c)`, `const t = xs?.slice(); t?.push(1)`, `const t = mk(); t?.push(2)` and `const x = t?.pop()` (`mk(): number[] | undefined`), `const t = [1] as number[] | undefined; t?.push(2)`. With the source of main, `ts-lean verify --project` on these builds 9 of 9 declarations. The seven that call no opaque external give in Lean what Node gives (the builder is `t := Option.map (fun v => …) t`; the `reverse` one is an opaque external). So "accepted programs that are lost: only in-place members on a tuple" is false. Fix the general rule: judge the type under `option` (all three `none`), so that an optional array is a list and an optional tuple is not. Tried here with `held.k === "option" ? held.some : held`: exactly those programs come back, the optional tuples stay refused, and the 125 tests pass. A refused type under an `option` must still keep its own code.
  - [x] **F2 (code, same cause): a false message.** Programs that were refused before for another reason now say "which is a tuple and not an array" of an array: `(xs: number[] | undefined) => { xs?.push(1) }`, `r.xs?.push(1)`, `(c ? [1] : undefined)?.push(2)`.
  - [x] **F3 (tests): no row has an operand of type `option`.** `throughOptional` and `throughChain` are narrowed to the tuple by their initialiser. Mutant `type.k === "array"` → `type.k !== "tuple"`, which admits an optional tuple: SURVIVES (125 passed). Add refused rows for a tuple that stays optional (`const t = mkT(); t?.pop()` with `mkT(): [number[]] | undefined`; `[[1, 2]] as [number[]] | undefined`; the temporary `([2, 1] as [number, number] | undefined)?.sort()`; the first and the last were extracted on main, so they are the same defect), accepted rows for the programs of F1 (statement, taken element, temporary, `| null`), a message row for F2, and `option` types in the synthetic catalogue rows.
  - [x] **F4 (text):** say it in EL-COMP-007 §1 and §4a (the operand's type, under an `option` if it has one), the doc comment of `updatesAList`, and correct the list of lost programs in the handoff.
- Acceptance re-run: `npx vitest run packages/front/test/tuple-builders.test.ts packages/front/test/receiver-mutation.test.ts` → exit 0, 125 passed. `pnpm check` not run (§9.2).
- Reviewer mutants (both files above): statement not asked → 26 fail; taken element not asked → 3; map entry not asked → 1 (throughMapEntry); temporary not asked → 8; refused types not excepted → 4; `!== "tuple"` → SURVIVED (F3).
- Probed without a finding: `satisfies` and casts, a record field, a map entry, an element of an array of tuples, a user predicate, `.call`, a reassigned `let`, `Reflect`/`defineProperty`, unions of arrays; a tuple literal that becomes an array (`const t: number[][] = [[1, 2]] as [number[]]`) is refused by the translator.
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-300` (10 paths, all inside), the three spec scripts → exit 0. Tracker diff empty. Suites and the pre-merge gate not run (the outcome is not approve).
- Deviations 1 to 5: accepted; the claim commit, the amend commit and the synthetic rows are as described. Deviation 3 of the handoff (no alias is followed) holds: a recursive alias is `TSL-E116`/`TSL-E118`.
- Next: fix F1 to F4 on this branch, in this worktree.

### 2026-12-26T12:27Z · wf193-impl-T-P6-300 · in-progress → review
- Did, by finding:
  - **F1, F2:** `updatesAList` judges the operand's type under its `option` (`undef`, `null`, `both`): an optional array is a list, an optional tuple is not. The programs of F1 extract again, and `xs?.push(1)` on a parameter, a field or a conditional says who holds the array. A type the mapper refused keeps its code under an `option` too.
  - **Found while probing `option`: the write-back of a map entry.** `const e = m.get(k); e?.push(2)` was rewritten to `m.set(k, [...e, 2])`, on main too, where JavaScript does nothing on an absent entry. The translator refused it (`TSL-E512`) for a `Map<string, number[]>`; for `Map<string, number[] | undefined>` and `| null` it emitted Lean that does not compile, so the whole `verify` failed. `writeBackOf` now needs an entry known to be there; otherwise `TSL-E313` at the write. `if (e === undefined) … else e?.push(3)` is kept (entryPresent). No program that built is lost.
  - **F3:** 13 refused, 13 accepted and 2 other-code rows added to the fixture, each run in Node; message rows for optional tuples, optional arrays and absent entries; `option` types in both catalogue rows; a synthetic row for a refused type under an `option`.
  - **F4:** EL-COMP-007 §1, §4a (three places), the `TSL-E313` row of EL-COMP-008, CCR-EL-412, the doc comments, the provenance row.
- **A test the first handoff broke and did not see:** `packages/translate/test/taken-nilable-elements.test.ts` (4 of 4 failed) expected `xs.pop()` on a pair to be extracted and refused by the translator. It now pins `TSL-E313` at the write, and the translator's `TSL-E500` through `keepReceiverMutation`. Touches amended on main before the edit (`plan(amend)`).
- Correction of the list of lost programs above: at the commit reviewed, every in-place member under `?.` on an optional array was lost as well. On this tree what is lost is in-place `Array` members on a tuple, optional or not, and `e?.push(v)` on a map entry that may be absent (never built).
- Acceptance:
  - `npx vitest run packages/front/test/tuple-builders.test.ts packages/front/test/receiver-mutation.test.ts` → exit 0, 154 passed
  - Lean (scratch project of the 13 accepted optional rows): `ts-lean verify --project` → build pass, 14 of 14 declarations built; 17 `#guard`s of Node's values hold, with the array there and absent; a wrong control guard fails. `optionalReverse` calls an opaque external: built, not evaluated.
  - `pnpm check` exits 0: deferred to the sentinel (§9.2), not run, unticked
- Affected files: 199 files (names a tuple, `TSL-E313` or a builder; every `*guard*` test; cli pipeline, scale-bound; vitest-projects): 8412 passed, 4 failed, all in `taken-nilable-elements`, fixed and re-run alone: exit 0, 4 passed. Then the 208 other files that use a fixture with an in-place `Array` member: exit 0, 7628 passed.
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-300`, `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check`, the three spec scripts → exit 0. Check-steps 10, 12, 60, 70, 71 (both), 72, 73, 74, 79, 82, 83, 85, 86 → ok.
- Probes (`mutation → killing test`), 14 of 14 killed: `option` not looked under → optionalSlice (16 fail); only `undef` → nullableCast; not `both` → nullishCast; `type.k !== "tuple"` (F3) → optionalPop (11); `held.k !== "tuple"` → the synthetic refused-type row; any `option` admitted → optionalPop; refused type not read under `option` → the same synthetic row; refused types not excepted → optionalMember; absent entry written back → absentEntry, absentEntryNull; that test inverted → receiver-mutation group-by-head; temporary not asked → optionalTemporary; statement not asked → popLength (30); taken element not asked → optionalTaken; map entry not asked → throughMapEntry.
- Tree: 081cb3c18f9f019c1dc76632360f779a2dddffa8 before this entry; base 1eca0aae6, not rebased
- Baseline-only: no failing test left in the runs above; no whole suite was run (§9.2)
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: 1. the write-back rule is a second change, in the same file and for the same cause (an `option` read as an array). 2. The two commits after 19b51fbcd carry the session's attribution lines.
- Open: none.
- Next: the reviewer runs the suites of `packages/front` and `packages/translate` on the rebased tree.

### 2026-12-26T12:52Z · wf193-rev-T-P6-300 · review → done (approved)
- Verdict: approved. F1 to F4 are fixed by the general rule (the type is judged under its `option`), and the write-back of an entry that may be absent is a true defect of `main`.
- Acceptance: `npx vitest run packages/front/test/tuple-builders.test.ts packages/front/test/receiver-mutation.test.ts packages/translate/test/taken-nilable-elements.test.ts` → exit 0, 158 passed before the reviewer row. `pnpm check` exits 0: deferred to the sentinel (§9.2), not run.
- Reviewer mutants, 13, on `receiver-mutation.ts` (killed unless said): `fixed` always false; `fixed` always true; the write-back refuses only the `undef` option; it takes any option; it does not ask for a list; the list test asked only under an `option`; any `option` is a list; no exit for a missing operand; a missing operand called a tuple; the owner test dropped; the refused types not excepted; a temporary not asked; **the reason of a restricted value given before that of a tuple: SURVIVED**.
- Added by the reviewer: `throughSeal` (`Object.seal` of a tuple, then `pop`: Node throws, `TSL-E313`, the message names the tuple). It kills the survivor (1 fails).
- Probes, 28 programs: 20 refused (`t!`, a cast, `satisfies`, an element of an array of tuples, a lambda, a `while`, `Array.from` as a tuple, `??` on the taken element, an optional field, `m.get(k)?.push(1)`, …) and 8 that should be accepted. No tuple write is extracted. Seven of the 8 are extracted; the conditional `xs === undefined ? undefined : [...xs]` as a builder is refused on `main` too. `ts-lean verify` builds 6 of the 7 (a spread of a tuple of arrays into an array is `TSL-E512`, a front-end outcome equal to that of `main`); 5 `#guard`s of Node's values hold and a wrong control fails.
- "No program that built is lost" by the write-back rule: checked with the source of `main`. `e?.push(1)` and `e?.unshift(1, 2)` on a `Map<string, number[]>` are `TSL-E512`; on a `Map<string, number[] | undefined>` the build fails.
- Rebase: conflicts in the two append-only files only (`spec/README.md`, revision 1.412 at the gate; `fixtures/README.md`), both entries kept. The rest of the diff is unchanged by it (compared line by line).
- Pre-merge gate on tree c59d161b966be2de75c1b9abec8d61e893553c21 (base bc577be50): `heavy.mjs --kind suite` packages/front → exit 0, 248 files, 10994 passed; packages/translate → exit 0, 320 files, 4502 passed. The §9.2 static steps → exit 3 (its pass), 17 ok; steps 71 (both), 72, 73 → ok. Every `*guard*` test, the eight named files, scale-bound and pipeline → exit 0, 24 files, 649 passed. Digest test → exit 0. `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-300`, the three spec scripts and the `--check` of goldens, corpus and loop examples → exit 0.
- R4: no regenerated artifact is listed, none changes. Tracker diff empty.
- Deviations: 1 (the write-back rule) accepted, same file and cause; 2 (touches amended on `main` first) as described; 3 (attribution lines) no effect.
- Baseline-only: yes, no failing test. Flakes: none.
- `main` moved after the gate (248299073: T-P6-331 and plan commits, only `spec/` and `.plan/`): rebased again, the register row is revision 1.413. No suite reads what changed; the spec scripts, `check-plan`, `--touches-diff`, typecheck and the §9.2 static steps were run again → exit 0 (the steps 3, their pass).
