---
id: T-P6-654
title: "An annotation above a function whose name has a letter outside ASCII is refused, naming a part of the name"
phase: P6
lane: front
status: done
owner: obj-O6
claimed_at: 2026-12-29T22:10Z
size: S
priority: normal
depends_on: [T-P6-357]
human_gate: null
touches:
  - "packages/front/src/specs.ts"
  - "packages/front/test/specs.test.ts"
  - "packages/front/test/specs-wiring.test.ts"
  - "packages/front/test/mutation-specs-effects-specs.test.ts"
  - "packages/front/test/comments-and-checker-panic.test.ts"
  - "packages/front/test/alias-chains.test.ts"
  - "packages/front/test/support/annotations-in.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-654 — `//@ ensures` above `export function größe`

> **Filed 2026-12-29 under PROTOCOL §16** (O6) by obj-O6, on the coordinator's order. Found by the reviewer of T-P6-635 and T-P6-636; main has it too.

## Goal
A `//@` block belongs to the declaration below it, whatever letters its name has.

## Why
`packages/front/src/specs.ts` (`declName`) reads the name with the pattern `[A-Za-z_$][\w$]*`. For `größe` it finds `gr`, and the annotation is refused with TSL-E261, which names `gr`. It is never a false theorem: the annotation is refused, not given to another function.

## Instructions
1. Take the name from the syntax tree (the declaration that begins on the line after the block) and not from a pattern over the text.
2. Look at the other forms that the pattern reads or misses: `export default async function`, a name written with an escape (`\u0061`), a name on the next line.

## Acceptance criteria
- [x] Rows with `größe`, a name in another script and an escaped name: the annotation is read, red before the change.
- [x] The annotations that are refused today for another cause stay refused, with the full name in the message.
- [x] Hand-applied mutants of the changed lines are killed.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T22:45Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `depends_on` T-P6-357, which hands the syntax tree to the reading of the blocks; the branch stands on it. `touches`: the tests that asked the reader for the name.

### 2026-12-29T23:59Z · obj-O6 · claimed → review
- Did: the reader of the `//@` blocks (`packages/front/src/specs.ts`) asks the syntax tree which function or variable statement begins in the line after a block, and no pattern reads the name any more. Forms that this reads and the pattern did not: letters of any script, a name with an escape, a name on the next line, `export const f: (` with the type over several lines. `//@ exact` takes a parameter name of any script.
- Refused as before with TSL-E261, now with the whole name: a refused function, a call signature of an overload set, a function in another body.
- Review by a7951d5ea849e3dc6: a function behind something else in the same line (`class C {}; export function f`, or after the `}` of another body) got the block. A declaration counts only if what stands before it ends before that line. Rows for a class, an interface, the end of a body and the end of an object literal; a comment before the declaration is accepted.
- Acceptance: the seven test files of the annotations, 772 passed on 1e73569aa (before the review); `specs-wiring` and `mutation-specs-effects-specs`, 61 passed on the last code. `record-tsir --check` exit 0: no recording changes. The lines that follow the review: see the entry below.
- Mutants by hand: 12 on the last code, 11 killed. The survivor turned `after <= from` into `after < from`: equivalent, because the block itself is between the two places. The code has the second form now. Two of the first ten (`upper`, `lower`) were asked again in the new line.
- No CCR: spec 008 says "directly above the function" for TSL-E261, and that is what holds now.
- Flakes: none.
- Not ticked: `pnpm check`, deferred to the sentinel.
- Open: none.
- Next: review of the difference by a7951d5ea849e3dc6.

### 2026-12-30T00:20Z · obj-O6 · note, the runs on the last code
- On 0c538ed43 (base: `tsl/place-2-base`, 1caf77ea8): the touched test files with `specs` and `front-hygiene`, 778 passed; static-steps, source-readers, guards and source-rows exit 0; `scripts/affected-tests.mjs --run`, 12 passed, exit 0; `record-tsir --check` exit 0.
- Whole suites: in the gate (PROTOCOL §9.2, the small landing).

### 2026-12-29T22:45Z · landing-2 · review → done
- Read: the whole difference of 1e73569aa, then the repair up to 1d2325a5a. A declaration counts only if what stands before it ends before its line; that answers the finding of the first round.
- Own programs, before and after the change, on 1e73569aa: 36. BOM, letters outside the basic plane, CRLF, composed and decomposed names, escapes, overloads, namespaces, names of methods and of instances. The only fault was a function that stands behind something else in its line. The five touched test files there: 139 passed.
- Not run again by the reviewer on 1d2325a5a: the tests and the mutants. The runs of the entry above count for it; the new row holds four of the reviewer's programs.
- Whole suites: in the gate (PROTOCOL §9.2).
