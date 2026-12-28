---
id: T-P6-321
title: "Module state is doubted for the wrong reason: a method named `add`, a `typeof window`, or one refused write refuses functions in other files (TSL-E244)"
phase: P6
lane: front
status: done
owner: obj-O6
claimed_at: 2026-12-27T12:53Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/builtin-at.ts"
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/test/chosen-this.test.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "packages/front/test/module-state-chosen-this.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "packages/front/test/module-state-doubt.test.ts"
  - "packages/front/test/fixtures/module-state-doubt/**"
  - "fixtures/README.md"
  - "spec/components/005-tsir-v0.md"
  - "packages/translate/test/module-state-doubt.test.ts"
  - "packages/translate/test/support/unsound-programs.ts"
  - "packages/translate/test/unsound-programs.test.ts"
  - "packages/translate/test/fixtures/module-state-doubt/**"
  - "packages/translate/test/recorded/**"
  - "packages/front/test/module-init-names.test.ts"
  - "packages/front/test/refused-class-record-row.test.ts"
  - "packages/front/test/regex-match.test.ts"
  - "packages/front/test/regexp-constants.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/lower-panic-fixtures.test.ts"
  - "packages/front/test/fixtures/panic-built-code/**"
  - "packages/front/test/fixtures/panic-module-state/**"
  - "packages/translate/test/module-statements.test.ts"
  - "vitest.config.ts"
  - ".reports/tsl/census/generality/**"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-440                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-321 — Module state is doubted for the wrong reason: a method named `add`, a `typeof window`, or one refused write refuses functions in other files (TSL-E244)

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Only a write that can reach a module's state makes that state doubtful.

## Why
```ts
class Cart { add(n: number) { … } }        // E244: mutating methods are recognised by name (module-init.ts:101, 439)
typeof window === "undefined"              // E244 or E217 in all files: any use of `window` "can write everything" (module-init.ts:903)
acc[x] = 1                                 // on an `any` value: E244 in another file
```

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.3
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/front/src/lower/module-init.ts`

## Instructions
1. Decide by the declaration of the method, not by its name (ADR-EL-005).
2. `typeof window` and a plain read of a global write nothing.
3. A write that cannot be located doubts the objects its receiver can be, by type and by escape; only when that set is unknown does it doubt everything, and then the message names the write.
4. Show for each relaxed rule a program where the doubt is still right.

## Acceptance criteria
- [x] the three programs of report section 2.3 extract, with values equal to Node — `packages/translate/test/module-state-doubt.test.ts`: Node, then `#guard` on the emitted Lean
- [x] a real write through each relaxed form is still refused — the list `DOUBTED` of the test, and `writes.ts`, where Node shows the change
- [x] `npx vitest run packages/front/test/module-state-doubt.test.ts` → exit 0, red before the change — 197 passed
- [x] Hand-applied mutants of each changed rule are killed — but for the second lines named in the handoff
- [x] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T12:53Z · obj-O6 · todo → claimed
- Taken by O6 at the coordinator's request for the most common reason a module of `fixtures/generality` is still refused. Counted there: the three forms O6 named (a recursive function given to an optional parameter, in a record or a list; in an Effect callback; as a continuation) do not occur in the code of the libraries. TSL-E244 refuses 21 declarations, each for the sake of another one, and without the doubt 18 more of the scored ones extract (std-semver 2, tempo 3, zod 13), the most of the causes no later phase owns.
- The other side of the same rule, found by the first probe, a false result: a method that writes its argument is seen only when its name is one of the library's. `export const K = { x: 1 }`, a refused `w = (o) => { o.x = 2 }` and a refused `go = (f) => { …; f(K) }`: `go(w)` writes `K.x`, and `read = () => K.x` is extracted as 1. T-P6-302 is about code outside the program; here both are code of the program. It is repaired here.
- The branch stands on `tsl/O6-recursive-callbacks` (T-P6-358, in review) and shares no line with it but the lists of tests.

### 2026-12-27T19:51Z · obj-O6 · amend
- `touches`: two tests whose expected message or refusal names a reason of TSL-E244 that this task changes.

### 2026-12-27T20:39Z · obj-O6 · amend
- `touches`: two tests that expect a doubt which has no ground (`RE.test` read and not called on `RE`), and the sweep of checker panics with a fixture that reaches the new reads of the analysis.

### 2026-12-27T20:39Z · obj-O6 · claimed → review
- Did, in `packages/front/src/lower/module-init.ts`: what a write can change decides the doubt.
  - A write is of any object, of the values of one container of the library, of one name, or of an instance. A member is judged by its declaration, not by its name (`cart.add(1)` of the program is no write). The containers and their writing members come from the catalogue.
  - What a constant holds is read from the literal that makes it. A write that cannot reach it leaves it alone. `typeof window` and a read of a global write nothing.
  - The other side, false results of main that are refused now: state that code the model does not run hands on (to a function it is given, to a place other code reads, or to a client) counts as written where some such code writes. `export const K = { x: 1 }`, `w = (o) => { o.x = 2 }` and `go = (f) => f(K)`: `go(w)` writes `K`, and `read` was extracted as 1.
  - The rule is in the spec (EL-COMP-005 §2.1, revision 1.48, CCR-EL-440).
- Effect: 44 declarations are extracted that were refused, and none is lost (`compare-outputs`, both directions). TSL-C3 goes from 23.62 % to 26.48 % (124 to 139 of 525): std-semver 30 to 32, tempo 72 to 74, zod 22 to 33. One constant of zod is extracted and then refused by the translator (TSL-E502, no model for the call in its initialiser), loud.
- Acceptance:
  - 56 test files (all that name TSL-E244 or `module-init`, the module, panic and regular-expression tests, every guard, the unsound and the false-theorems suite, purity, `spread-calls`, `vitest-projects`) → 1,576 passed, 1 failed: `tests/builtin-facts-guard.test.ts`, a written list of containers. The list comes from the catalogue now. Then that guard, both `module-state-doubt` tests and `lower-panic-fixtures` → 375 passed; and `module-state-doubt.test.ts` alone on the last source → 197 passed. The 56 files were not run again after that repair.
  - `record-tsir.mjs --check` → 413 recordings fresh, before that repair; `compare-outputs` gives the same counts of changes before and after it.
  - static steps 12, 60 → ok; 70, 83, 84 → ok after one variable was renamed. The other steps, `verify`, `scale-bound` and `pipeline` come with the gate.
- Tree: 83b4cfab978ed7e7b5b4139e2e9f152b403ddaa6; it stands on an old state of T-P6-358 and T-P6-276 (merge-base with main 2ea997a47). Not rebased, no gate, as ordered.
- Outputs: `compare-outputs: 20 of 627 programs changed (outcome 12, TSIR 19, Lean 4); 5 new, 0 gone; 1 with an error thrown on both sides; 2ea997a47 → worktree`. LOST 0, WON 44. `library-impure` is `«rec»` of T-P6-276, below this branch. Where only the TSIR changed, a refusal has another message.
- Baseline-only: no full run (§9.2).
- Probes: about 220 hand mutants of the changed code, judged in one pass over the 197 programs of the test. These survive, and stay:
  - a second line for state that is refused for another reason anyway: K2, K3, K4 and N1 (a list that is not new, or a `let`), F9 (a method named `slice` of the program is judged in its own body; the check stays so that a declaration decides and not a name), C3 and C5 (no member of the catalogue makes a difference today);
  - D18 and E13: no program that extracts reaches them;
  - R13: what stays in a module whose code the checker could not read. The panic test compares with a run that keeps the state, so it cannot see it;
  - U4: a line that was there before.
- Regenerated artifacts: the generality census; nine recordings.
- Flakes: none.
- Evidence: this entry; `.reports/tsl/census/generality/report.md`.
- Deviations:
  1. Three constants expected as TSL-E244 are extracted (`DETACHED`, `PASSED`, `HANDED` of `regex-match` and `DETACHED` of `regexp-constants`): `RE.test` is read and not called on `RE`. A call of it throws a TypeError in Node and leaves `RE` as it is; the test shows that now.
  2. `refused-class-record-row` and `module-statements`: a list that is only read stays; each has a written one beside it that is refused.
  3. The sweep of checker panics has one more fixture, `panic-module-state`, for the reads this analysis added.
- Open:
  - A client outside the program that calls a refused `w(K)` itself is not covered, on main neither: one line under O6.
  - `spec/README.md`: main has another 1.435, so the entry gets a new number at the rebase.
  - Recordings and the census are to be made again at the rebase (main is at tsir/0.20).
- Next: review `git diff 32695a796..HEAD -- packages spec`. First `memberWrite`, `contents`, `changes`, `callsStranger` and `namesStranger`: a hole there is a false result.

### 2026-12-27T22:52Z · obj-O6 · review → review
- Did: the findings F1, F2 and F3 of the review (a4acaf9379d5cf3d7) are repaired, all in `module-init.ts`; EL-COMP-005 §2.1 says each rule.
  - F1, a write to `this`: it is one of an instance only in a static member, or where the class itself makes `this` (no base, a base that allocates, or a base of a package). Under a base that returns its argument it is a write of any object, and so are the fields and parameter properties the class defines there. A method read off its object is a function that is handed on, a static one too. Where the code gives a member of the library the object a callback runs on (`thisArg`, by the parameter the library declares), an instance written elsewhere counts as any object.
  - F2, what a client can get: what is exported by a declaration, a list, a default or a namespace, and what such a declaration names other than by calling it.
  - F3, members of the library that run code of the program: `Proxy`, a member of `Reflect`, `x instanceof c` of an unknown `c`, and a member whose name a class or an object literal of the program has too, unless the code makes the receiver in place. Nothing of F3 is left to file.
  - Two filters of the catalogue left typed arrays out: a typed array is a container like the others now.
- Acceptance: `packages/front/test/module-state-doubt.test.ts` → 262 passed, with the reviewer's programs as rows. The 59 files (the 56 and what names the same files now) → 1,737 passed, on 4144b2985. After that the last rule of F3 was widened from classes with a heritage clause to every class and object literal, and 25 files ran again (both `module-state-doubt`, the panic sweep, every guard, the unsound and false-theorems suites, `spread-calls`, `vitest-projects`) → 787 passed. The other 34 of the 59 were not run again. Static steps 10, 12, 13, 60, 70, 82, 83, 84 → ok.
- Tree: eaca583e725ebf89623c0d33300f286137433dec, head ec17134ce, on 2711ccdd8.
- Outputs, on the last source: `compare-outputs: 19 of 645 programs changed (outcome 11, TSIR 19, Lean 3); 4 new, 0 gone; 2711ccdd8 → worktree`. LOST 0, WON 44. `record-tsir --check`: 428 fresh. The generality census was made again before that widening and did not change; it was not made after it.
- Baseline-only: no full run (§9.2).
- Probes: 36 mutants of the new guards, all killed. Five old survivors, looked at again:
  - R13 was a real gap of the tests: `panic-built-code` with a panic at each read of the checker kills it now.
  - C3 (the first of that name, of the member a value hides) is killed by a new row. C3 (the second) adds `Atomics` and `Reflect` to the containers. It survives; I found no program that tells it apart, and `Reflect` is also counted as a write of any object where it is used as a value.
  - C5 left typed arrays out on purpose; the filter is gone, so there is no such mutant.
  - D18 (an iterated value that is no list or tuple) and E13 (a function with properties of its own, read out of a table): both survive. The programs I wrote for them are refused for another reason first. This is no proof that none exists; both checks refuse more, not less.
- Regenerated artifacts: none new.
- Flakes: none.
- Evidence: this entry.
- Deviations: none.
- Open: none.
- Next: the second look of the review; then the gate of §9.2.

### 2026-12-28T01:05Z · obj-O6 · review → review
- Did: F4 of the review (a4acaf9379d5cf3d7), a `thisArg` in a call that is not written `a.b(…)`, is repaired by turning the rule round, not by nine cases. EL-COMP-005 §2.1 says it (revision 1.49, CCR-EL-440).
  - A call that gives an object and at least one more argument can run a function of the program on that object, unless its callee is known: code of the program that is read where it stands, or a built-in whose catalogue row says that it chooses no `this`, or which argument it is. A member taken off its object, an alias, a tag, `new` of an unknown class, `super(…)` and a class without a constructor under an unknown base fall on the safe side by themselves.
  - `packages/front/src/builtin-at.ts` resolves the callee, in one place. The fact is `choosesThisAt` of the catalogue, beside `onlyCalls` of T-P6-440.
  - A member with the name of one that chooses, read as a value and not called there, counts too: `m.forEach(Array.from)` lets the library make the call.
  - An argument that is a literal is not asked of the checker, which panics on `1e999`; the panic made the whole function one that can write anything.
- Acceptance, on this source, outside the queue with 2 workers:
  - 66 test files (the 59 of the last entry, the new tests, the guards) → 2,843 passed, 1 failed: `tests/mutation-scope.test.ts`, whose written list lacked `builtin-at.ts`. The list was repaired while the files ran; that file alone, on 43ec8f913 → 4 passed.
  - `packages/front/test/module-state-chosen-this.test.ts` is generated: every built-in that takes a callback or a `thisArg`, times 19 ways to write the call (4 more for a static member). A catalogue row with neither list fails the test until somebody looks at it.
  - Static steps 10, 11, 12, 13, 60, 70, 82, 83, 84 → ok, before the rebase onto main; not run after it.
- Tree: 2a618e976ce8c6a2e08e095c3fb47a3226b0027d, head 43ec8f913, on main 70691abba. The branch was carried over as one commit; what it was before is tsl/O6-slice-3-before-joint.
- Outputs: `compare-outputs: 19 of 651 programs changed (outcome 11, TSIR 19, Lean 3); 4 new, 0 gone; 70691abba → worktree`. LOST 0, WON 44, the same 44. `record-tsir --check`: 432 fresh. The generality census: `--check` exits 0. These three ran on 13d938ffc; 43ec8f913 adds only the two lists of the mutation scope.
- Baseline-only: no full run (§9.2).
- Probes: 38 mutants of the new guards, by hand, one at a time. 35 are killed, three of them by a row that was added for it. The other three (a spread asked twice, a key that has no name asked twice, the texts of a template as an argument) changed nothing, and their code is gone.
- Regenerated artifacts: `catalogue.golden.json`, by the new fact only, and by a row for the static name `constructor` of 31 owners, which differs now from an unlisted member.
- Flakes: none.
- Evidence: this entry.
- Deviations: none.
- Open: none.
- Next: the verdict of the review, then the gate of §9.2.

### 2026-12-28T01:05Z · obj-O6 · amend
- Corrects two numbers of the entry above, which I had written from memory and have now counted in the result files. The new guards had 36 mutants, not 38. 32 are killed, ten of them only after a row was added for each; the other four (not three) changed nothing, and their code is gone: a spread asked twice, a name that is missing asked for in two places, the texts of a template as an argument. They were judged in one pass over the programs of both tests, not one at a time.
- Of the older mutants, the 29 whose text still exists ran again: 28 killed, N7 (a member of an object literal) after a new row. Seven had their code replaced by the new rule.
- The golden has a new row for the static name `constructor` of 32 owners, not 31.

### 2026-12-28T01:20Z · a4acaf9379d5cf3d7 · review → done
- **Verdict**: approved at 43ec8f913, with one hole that stays open as a task of its own, **T-P6-455**. In code the model does not run, a key that the code computes (`h[k][c].make = …`, `k` = "__proto__", `c` = "constructor" at run time) replaces a method of a class, and its readers stay extracted. So not every replaced method is refused. a6d5d3ccf06a634c7 asked the question; 12 forms are false. Main is false in the same 12, and in `h["__proto__"]` and `Object.getPrototypeOf(h)`, which this task closes. EL-COMP-005 §2.1 names the hole. The coordinator decided that this task does not wait for it.
- **Programs**, Node against what is extracted, on 86fb3e797, whose source is that of the head: 220, with both bypasses, `super.forEach`, an unknown base and `new D(f, K)`; 66 with a plain function that writes `this.x`; 116 with a method handed through 29 forms. None is false, and 5 harmless controls are accepted. Another 145 on 43ec8f913 reach a class through its prototype: none is false, but in most the caller stands in the module and is refused for its own reach.
- **Mutants**, 10 on 13d938ffc against `module-state-chosen-this.test.ts`, all killed: the base of a class not followed, the tag not asked, a chooser handed on by its name and by its name in brackets, a spread counted as one argument, two arguments not enough, an unlisted callee taken for harmless, the wrong place of `thisArg`, a class's own constructor forgotten, `const C = D` not followed.
- **Read**: `choosesThis`, `constructorOf`, `handsOnChooser`, `choosesThisAt`, `programCode`, `memberWrite`, `computedKey`, `refusals`, `builtin-at.ts`. Not every line of the diff a second time.
- **Not run in the review**: `compare-outputs`, whose LOST 0 and WON 44 are the author's; `pnpm check` (deferred to the sentinel, §9.2).
- **Census of qadi**: main before this landing 98 of 986 extracted, with T-P6-413 110, with T-P6-321 110. Of T-P6-321 two are gained, `leafTags` (Decision.ts) and `NON_FINITE` (RenderablePredicate.ts), and two are lost, `FAIL_CLOSED` (FieldLattice.ts) and `UNTRUSTED_DECODE_OPTIONS` (Policy.ts). No function is lost with them: `fieldStrategyLaws`, `decodePolicyUnknown`, `fromJson` and the readers in PortRemote.ts, PortWireEncode.ts and SinkCodec.ts were refused before, for other reasons. The "LOST 0" of `compare-outputs` holds for the recorded programs, not for qadi.
- **Both losses are our imprecision**, not a write that was found:
  - `FAIL_CLOSED`: `fieldStrategyLaws`, which is refused, returns it for an unknown strategy. Whoever gets it could set a flag or `merge`, since it is not frozen. In qadi its callers are Simplify.ts and ShortCircuit.ts, which read a flag, and `mergeFields`, which calls `merge`, and `merge` is `() => []`. Its fields are `readonly`, and index.ts does not name `fieldStrategyLaws`. So nobody writes it; the rule sees only that it is given out and that some code that is not modelled writes something.
  - `UNTRUSTED_DECODE_OPTIONS`: the initializer of `decodePolicyUnknown` gives it to `Schema.decodeUnknownEffect` of Effect as the options of a parser. A search of Schema, SchemaAST and SchemaParser of Effect for a store into `options` finds none. It is exported, so a client could write it; that is what the entry of a module constant assumes away.
- **Another one**: `const { keys } = Object` in refused code gives up the constant that `keys` is called on. The catalogue knows `Object.keys`, which writes nothing.
- These three are to come back as rows of the slice that turns the rule round (a596cfcbf3abba6f2, on the coordinator's order).

### 2026-12-28T03:32Z · obj-O6-rev-382 · four programs of the unsound suite, refused beside a writer
- `h18.ts#h18b` and `r1.ts#r18b`, `r18k`, `r18s` are TSL-E217 with the whole suite and give Node's value alone. No value is false in either run. Tried by extraction: with `lib.ts`, `h18.ts` and `r1.ts` alone all four are accepted; any one of the four functions of `t449.ts` that take a writer out of `Object` or `Reflect` makes them refused again, and no other file of the suite does.
- Cause: `h18a2` (`c.m()` on what it says is a `C2`) and `r20m5` (`f.m()` of a list) call a function that their code does not show, so it can be any function of the program; those of `t449.ts` are refused and write any object they are given. What such functions write is collected over the whole program before any constant is judged, so the order of the files or declarations decides nothing.
- `unsound-programs.test.ts` holds the four in a table with their writer; one missing, one too many or another writer is red. 22 passed.

- **Census of qadi**, made again on the stack, 110/986 before and after. Two are gained, `leafTags` (Decision.ts) and `NON_FINITE` (RenderablePredicate.ts). Two are lost, both to the new rule for state that is handed on: `FAIL_CLOSED` (FieldLattice.ts), an unfrozen object with a method that a function returns to clients, and `UNTRUSTED_DECODE_OPTIONS` (Policy.ts), exported and given to Effect Schema. So the "LOST 0" of `compare-outputs` holds for the recorded programs, not for qadi. By the rule both are right: other code can hold the object, and code of the program that is not modelled writes.

### 2026-12-28T03:30Z · obj-O6-rev-382 · plan amendment (PROTOCOL §6.3)
- `touches`: four programs of the unsound suite are refused beside a function that can write their class and give Node's value alone; the test takes that as an outcome of its own (asked by the coordinator).
