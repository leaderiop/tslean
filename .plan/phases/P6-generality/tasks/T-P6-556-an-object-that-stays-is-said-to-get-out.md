---
id: T-P6-556
title: "The search for the ways of an object out of the program names a way too many where objects lie in each other in a ring"
phase: P6
lane: front
status: done
owner: obj-O9
claimed_at: 2026-12-29T23:45Z
size: S
priority: normal
depends_on: [T-P6-555]
human_gate: null
touches:
  - "packages/front/src/object-names.ts"
  - "packages/front/test/object-names.test.ts"
kpis: [TSL-S8]
adrs: []
evidence: []
---

# T-P6-556 — Only the ways out that there are

> **Filed 2026-12-28T19:29Z under PROTOCOL §16** by obj-O7, a slice of O9; found by T-P6-555.

## Goal
`endsOf` finds exactly the ways out that the definition in its test has.

## Why
With random cases that are all different, 66 of 6,000 have a way more than the definition; over six seeds 452 of 36,000. **No way is ever missing**, so no assumption is missing. A way too many can put an assumption into a report that the program does not need.

The smallest case: value 4 is written into place 1, place 1 comes to 4 and place 2 comes to 4, value 3 is written into 2, and 2 is given out. By the definition 1 stays; `endsOf` lets it out. As a program: `a.next = k ? a : b; b.next = c; run(b)`. The names of 1 and 2 become one group there, although only a value lies between them.

Twelve programs of such shapes were tried by hand. Every one is refused before the question comes up (TSL-E314, TSL-E313, TSL-E214), so no accepted program is known that shows it.

## Instructions
1. Find an accepted program that shows it. If there is none, say why in the comment of `Names` and keep the number in the test.
2. If there is one, repair `Names` without giving up its cost of one step for each value (T-P6-302).

## Acceptance criteria
- [ ] `object-names.test.ts` states 0 cases with a way too many, or the reason why they cannot come from a program.

## Handoff notes

### 2026-12-29T23:45Z · obj-O9 · todo → in-progress
- Branch `tsl/T-P6-556` stands on `tsl/T-P6-311`. First a search by machine: generated programs, and `endsOf` compared with the definition on the graph of each that is accepted.

### 2026-12-30T01:06Z · obj-O9 · in-progress → review
- Head: b8533c568 on `tsl/T-P6-556`, three commits on T-P6-311's 593cde2a1.
- **An accepted program shows it** (instruction 1): `run(d); o.push(l.at(0) ?? mk(4)); for (const x of o) l.push(x); m.set("d", d)`. The search answers a question of this program with a way too many. It never reached a report: in 560 generated programs the assumptions were the same with the definition's own answers.
- **Cause and repair**: a value got its names as soon as it was written. When it is the only value in the object, the places that it came from became names of one object, though only the value lies between them. It gets them now when a second value is written beside it.
- **Result**: where the write is all that becomes of a value, 58 of 6,000 random cases had a way too many and now none has. That is so in every accepted program: the result of `set` or `push` is not used, and an object with a second name is not written into (`TSL-E313`); six such programs are rows. Where more becomes of a value, 42 cases are left of 66; the test keeps the number, and the comment of `Names` says why.
- After the repair, about 800 generated programs were run again, two rounds of ten batches, and none asks a question with a way too many.
- **Cost** stays in line with n: 80,000 values 0.96 s, before 0.73 s, one measurement each on a busy machine.
- **Price**: 0 of 747 programs change.
- **Mutants by hand**: six; five killed, and the sixth showed a condition without use, which is gone.
- **Checks at b8533c568**: `object-names` and `what-a-write-reaches` 68 of 68, `source-readers`, `source-rows`, `static-steps`, `guards` 0. The price was measured before the last condition was removed.
- Whole suites: in the gate.

### 2026-12-30T13:01Z · obj-O9 · note, the head on the next round
- Head: b21b3c7ac on T-P6-311's 8e5efdac6. The range-diff has only "=".
- **Checks at b21b3c7ac**: goldens and 560 recordings are what the front end gives; 704 tests of `object-names`, `front-hygiene` and `long-programs` pass; the four cheap gates 0. Whole suites: in the gate.

### 2026-12-30T16:27Z · obj-O1-rev-262 · review → done
- **Did:** approved. I read the change before; since then only an import in a test stands in another place.
- **Run by me on 3a7825b6b, the top of T-P6-311, 556, 679 and 682, for all four:** their eight touched test files, `recorded-tsir`, `record-tsir` and `recorded-tsir-shares`, 445 of 445; `static-steps`, `guards`, `source-readers`, `source-rows`: 0.
- **Not run by me:** `pnpm check`, `record-tsir --check`. Whole suites: in the gate.
- **It is built on T-P6-371, 663 and 672,** and lands with them or after them. The generated files are checked again on the joined head.
- **Valid for:** 838269f55, and a move of it whose range-diff shows only "=" outside of generated files.
