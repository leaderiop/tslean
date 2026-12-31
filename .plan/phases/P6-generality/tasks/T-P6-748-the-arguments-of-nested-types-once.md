---
id: T-P6-748
title: "The arguments of nested generic types are listed once, not once for each type around them"
phase: P6
lane: front
status: done
owner: obj-O7
claimed_at: 2026-12-30T23:25Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/types/mapped-once.ts"
  - "packages/front/test/long-programs.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-748 — The arguments of nested generic types are listed once

> **Filed 2026-12-30T23:25Z under PROTOCOL §16** (O7), from the line "Types of one generic nested in each other" of O7 in `.plan/OBJECTIVES.md`, measured again on main.

## Goal
Four times as many levels of one generic type in another take about four times the steps of the extraction, also when a level names the next one twice.

## Why
Processor time of the extraction, 2026-12-31, one run each on a full machine:

| the types | levels | time |
|---|---|---|
| `interface B<T> { readonly v: T }`, `type A0 = B<A1>`, … | 25, 60, 100, 200 | 0.2, 2.3, 5.0 and 12.0 s |
| `interface B<T, U> { readonly v: T; readonly w: U }`, `type A0 = B<A1, A1>`, … | 14, 18, 22 | 0.6, 4.2 and 31.7 s: exponential |

`repeatedExpansion` of `types/mapped-once.ts` asks whether a type argument holds an argument of an instantiation of the same generic around it. It walks all that the argument holds again for each instantiation around it, 16 levels deep and on every path, and asks the checker at each step: 5.1 of the 5.7 s that the types of 60 levels take.

## Scope
What a type holds in its type arguments, up to the same depth, is listed once by type. Which types are refused does not change.

## Acceptance criteria
- [x] Both shapes are rows of `long-programs.test.ts`, red before the change.
- [x] A generic that enters itself at a larger argument is refused as before.
- [x] The committed TSIR of the corpus and of the recorded programs is the same.

## Log

### 2026-12-31T01:18Z · obj-O7 · claimed → review
- `properlyContains` in `mapped-once.ts` reads what a type holds in its type arguments once, the nearest first, down to the same depth as before. It returns at the first type that is looked for. What it has read is kept by adapter and type, and the next question goes on from there.
- Which types are refused is the same rule.

**After the review of 032f66207 (obj-O1-rev-430).** The first form listed all levels before it answered. For an alias that grows in several directions that is exponential, where the walk before met the type at once: 24.2 s for his program, 0.1 s now. The program is a row, by counted steps: 2,754 times the steps with the first form, the limit is 1.5.

**Processor time of the extraction**, one run each on a full machine at 36042b32c, the output byte for byte the same:

| the types | levels | before | after |
|---|---|---|---|
| each names the next one once | 60 | 2.3 s | 0.5 s |
| | 100 | 5.0 s | 0.6 s |
| each names it twice | 14 | 0.6 s | 0.1 s |
| | 18 | 4.2 s | 0.1 s |
| | 22 | 31.7 s | 0.2 s |

200 levels took 12.0 s and take 1.0 s, 400 take 1.7 s; their output was not compared.

**What stays:** a chain of more than 31 levels is refused at the depth bound, and each name above it walks its 31 levels again, because a refusal is not kept. That is linear in the length, with a large constant. The same growth in three directions without a type that is looked for is exponential, as on main: 20.2 s, one run.

**Rows** in `long-programs.test.ts`, by counted steps, limit 4.5 for four times as many: "once" 7 and 28 levels, 5.08 before; "twice" 5 and 20 levels, 1,369 before. A row beside a walk that keeps nothing: 6,000 questions about random types, some ended by a panic of the checker, have the same answers. A last row: a generic that enters itself with its arguments exchanged is taken.

**Mistakes made on purpose**, each red: the walk before; the whole list first; a hit not returned; what was read before not asked; the rest forgotten; begun again at the top; no bound; a level less, a level more; a panic counted as read; and, on the first form, nothing contained, only the first level, the list not kept, one list for all types in it, the type itself counted.

**Run, green:** on eb427e36a: static-steps and source-readers; types of the tests and of the packages; `long-programs` and `generic-union-mapped-once` with their records (139 rows); `check-gate-readers` (1,229 of 1,229). On 36042b32c, the first form: the whole suite of packages/front (21,866 rows of 367 files) and `run-generators.mjs main`, which moved no file.
**Not run:** on eb427e36a the whole front suite and the generators, which the gate runs; the suites of the other packages; `affected-tests.mjs --run`; the long generators (census and qadi); the full check.

### 2026-12-31T01:31Z · obj-O1-rev-262 · review → done
- **Approved:** the code of eb427e36a, with the entry of 48873973b. A first review by obj-O1-rev-430 gave the first form (032f66207) back for a program that took 24 s and takes none on main.
- **Read:** the bound is main's, holders at depth 0 to 16. The nearest types are read first, so each type is met at its smallest depth, and a type met again deeper would show nothing new. A holder counts as read only after the checker has answered for it. What is kept depends on the adapter and the type alone.
- **Same answers as main's walk:**
  - 160 random programs through the front end, 21 of them refused for polymorphic recursion: diagnostics and TSIR the same, by hash.
  - 48,000 questions on 400 random graphs of types, also with cycles and with two types looked for at once: 15,432 yes, 32,568 no, 0 other than main's walk, copied from main. 1,013 of them ask at a distance of 17 or 18, on the two sides of the bound.
- **The price:** the program that grows in three directions takes 0.0 s of processor time here. It is a row, by counted steps.
- **Run by me:** on eb427e36a, `long-programs` and `generic-union-mapped-once`, 139 of 139. On 48873973b: `static-steps`, `guards`, `source-readers` and `source-rows` exit 0, and the two files of `import-layers` 49 of 49. The front files that PROTOCOL §7 names, the four of `lower-panic`, `deep-types-cost` and `construct-coverage`: 585 of 585.
- **Run by the author** on 48873973b: `run-generators.mjs main`, exit code 0, no file moved. That is the third criterion, on the final code.
- **Not run:** the suites of the other packages, and the three long generators (the two of the census, and qadi). The whole front suite was green on 36042b32c, the first form, and not since. Whole suites: in the gate. The deliberate mistakes are the author's; I made none.
