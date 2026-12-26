---
id: T-P6-300
title: "`pop`, `push` and other in-place members on a local tuple are emitted as list writes, while its length and members keep the values of the type"
phase: P6
lane: front
status: review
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
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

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
