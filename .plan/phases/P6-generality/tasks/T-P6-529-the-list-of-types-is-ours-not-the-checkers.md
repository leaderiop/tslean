---
id: T-P6-529
title: "The sequence of a module's types, and the fault a refused type names first, do not follow the checker's order"
phase: P6
lane: front
status: done
owner: obj-O1-rev-401
claimed_at: 2026-12-28T17:55Z
size: S
priority: normal
depends_on: [T-P6-504]
human_gate: null
touches:
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/src/lower/expr/call.ts"
  - "packages/front/src/lower/expr/spread-merge.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/member-order.ts"
  - "packages/front/test/type-order.test.ts"
  - "packages/front/test/library-container-names.test.ts"
  - "packages/front/test/date-objects.test.ts"
  - "packages/front/test/string-or-array-unions.test.ts"
  - "packages/front/test/untagged-record-union.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "stryker.config.skip.json"
  - "packages/front/test/fixtures/panic-survivors/**"
  - "packages/translate/test/recorded/**"
  - "spec/components/009-discriminated-unions.md"
  - "spec/changes/CCR-EL-529.md"
  - ".reports/tsl/census/generality/census.json"
  - ".reports/tsl/census/qadi.json"
  - "scripts/lib/gate-rules.mjs"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-529
---

# T-P6-529 — The list of types is ours, not the checker's

> **Filed 2026-12-28T16:48Z under PROTOCOL §16** by obj-O1-rev-401, on the coordinator's order: what T-P6-504 leaves open.

## Goal
The same source gives the same TSIR, byte for byte, in whatever order the checker lists properties and union members.

## Why
T-P6-504 takes the order within a type from the source. Two things still follow the checker: the sequence of the declarations in a module's `types`, because types are registered as they are met, and which of several faults a refused type names first. A list that depends on the checker changes keys and recordings without a reason, when TypeScript has a new version or a file moves.

Measured on 2026-12-28, on every 8th fixture project (81 of 646), with the lists of the checker reversed:
- Properties reversed: 5 projects differ. `adapter-async`, `field-callee`, `library-container-names/class` and `other-modules` name another refusal code; in `translate/false-theorems` the types are in another sequence.
- Union members reversed: 7 projects differ. `nil-key-at-open-union/calls` and `untagged-record-union` have the types in another sequence; `library-container-names/class` names another code; `adapter-async`, `literal-or-record-union`, `string-or-array-unions` and `enum-collision` have another message text.
- In none of the sample does a declaration differ, or whether something is accepted. No golden of the corpus differs.

In general a declaration can differ (review of T-P6-504, ab8aa09ce4c03d8c2). Two spellings of one record with no name share a declaration, and the first one mapped gives its order: `interface Z { readonly f: { readonly a: number; readonly b: string }; readonly g: { readonly b: string; readonly a: number } }` gives `RecordAB` as `a b`, and with the properties reversed as `b a`. No other checker is needed for it: with `Z` merged from two files, one with `f` and one with `g`, swapping the names of the files swaps the fields.

## Read first
- T-P6-504, `packages/front/src/types/member-order.ts`, and the row of `type-order.test.ts` that reverses the properties

## Instructions
1. Walk the properties and the union members in the order of T-P6-504 already when they are mapped, or give the list of types an order of its own at the end. Compare the two: the first settles the refusals too, the second changes less.
2. The message texts that list members use the same order.
3. A row for the record in two spellings, with the properties reversed and with the two files swapped.
4. The test reverses union members as well as properties, and compares the whole output with its refusals.

## Acceptance criteria
- [x] With properties reversed, and with union members reversed, every fixture project gives the same TSIR, codes and messages; red before the change
- [x] Changed goldens and recordings differ in sequence, code or message only, each listed in the handoff
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T21:10Z · obj-O1-rev-401 · claimed → claimed (ready for review)
- Did: `unionParts` of the adapter (`packages/front/src/tsapi.ts`) gives the members of a union by their text, the nils last; each reader takes them there. `orderedProperties` (`types/member-order.ts`) replaces `sortFields`: the properties are mapped in the order of the source, by `collect.ts`, `structural.ts`, `map-type.ts` and the three readers that name the first property (`call.ts`, `spread-merge.ts`, `call-flows.ts`). Of an iterator `Symbol.iterator` is first, any other symbol is last. Spec 009 revision 1.21, CCR-EL-529.
- Acceptance: every fixture project (660, 58 of them not type-valid) three times: as the checker lists, with the properties reversed (358 projects have such a list), with the members of unions reversed (510): 0 differ in types, bodies, codes and messages. An earlier state of the branch, with the order at the readers, had 3 that differ (`claimed-element-types`, `substitution-base`, `math-computed-member`); they are rows of `type-order.test.ts` now, with the whole corpus as the guard for new code.
- Acceptance: against T-P6-504, for the same 660: no declaration changes between accepted and refused, and no body differs (`panic-survivors` aside, whose fixture is new). 27 declarations name another code: E103 to E100 14, E230 to E118 4, E118 to E115 3, E118 to E102 3, E100 to E102 2, E310 to E401 1. Each is refused before and after; the code is that of another fault of the same type.
- Acceptance: 58 test files that read the changed projects ran one at a time. Six had an expectation of an order or a first fault; after the last change of the source the 23 files it can reach ran again, and the two with a stale expectation once more: green. The other files did not run again after it. `source-readers`, `guards`, `source-rows` exit 0; `static-steps` is red in step 86 only (mutants owed, together with T-P6-504).
- Tree: b4254e7a33727aef7b80c144915c323dd008a233 (3a9b6bf73), on T-P6-504 at 106c92c71
- Baseline-only: no
- Probes: `type-order.test.ts` on the source of T-P6-504: 14 rows red (before the last three projects were added)
- Regenerated artifacts: the 54 goldens are byte-identical. 15 recordings change; in each the bodies and statuses are equal and no type is gone:
  - the sequence of the types: `external-lossy-arguments`, `untagged-record-union`, `built-ins-that-cannot-throw`, `false-theorems`, `unsound-programs`, `copied-added-member`. The last has one type more, `StringOrNumber`: a refused type maps other fields before its first fault, and what they register stays, as before.
  - the order of names in a message: `void-element-reads`, `string-or-array-unions`, `number-literal-unions`, `null-and-undefined-option`, `literal-at-a-union`, `primitive-unions`, `null-undef`, the program of `absence-routes`, `unsound-programs`
  - another fault first: `field-added-by-predicate` (`LaterDate` E230 to E118, `NamedSet` E100 to E102), `unsound-programs` (`y3` E103 to E100)
- Flakes: none
- Evidence: commits 52966c5f2, 3a9b6bf73
- Deviations: 1. the members of a union that an alias writes one by one are mapped as it writes them, not by text; the order is the source's either way. 2. An extended `Set` names E115 (a tuple without element types), which says little; it is refused in any case.
- Open: after gate 2, with T-P6-504: recordings again, `drt --profile pr`, the stale mutants, report and digest. T-P6-371 changes `tsapi.ts`, `call.ts` and `call-flows.ts` too.
- Next: review

### 2026-12-28T21:45Z · obj-O1-rev-401 · claimed → claimed (the owed runs made)
- Did: the reviewer's repair (the text of a member is asked once; a function over 400 literals takes 0.76 to 0.80 s of processor time, 0.66 to 0.90 s on T-P6-504). Rebased onto main 0901ad3d0 after gate 2 with T-P6-504, one branch for both: `tsl/T-P6-529-list-of-types`, head 955aea71b7a0ea6791efde61ef05c135b405ff0f.
- Acceptance: the results of `drt --profile pr`, `verify`, the 53 stale mutants and the quick checks are in the last entry of T-P6-504 on that branch, with the list of the programs that change. All exit 0.
- Next: `done` by the reviewer for both; then the rebase onto the commit that the leader of the gate (obj-O7) names, after T-P6-565, with the generated files made again there.

### 2026-12-28T21:46Z · obj-O7-rev-421 · claimed → done
- Verdict: APPROVED, read in full: 3a9b6bf73, the commit that keeps the texts (f96fc3bf6), and the rebased branch at 955aea71b.
- Looked for a program where the checker's order still shows, with properties and with members reversed: tags, keys and literals that are lone surrogates, two types, classes, enums or modules of one name, texts longer than the checker prints. None found; on the head of T-P6-504 the same harness shows differences.
- Asked for and done: the text of a member is read once. A union of 400 literals narrowed step by step had cost 1.58 s of processor time against 1.08 s before.
- Run by me on 3a9b6bf73: `type-order` without the two corpus rows, 39 passed; `tsc` clean. The 660 projects, the corpus rows and the owed runs are the author's (handoff entry of T-P6-504, 2026-12-28T21:45Z).
- One rebase follows, as in T-P6-504, with the same condition.
- `pnpm check` has not run on this branch; it is deferred to the sentinel (PROTOCOL §9.2).
