---
id: T-P6-635
title: "A theorem is PROVEN only when no step that failed or did not run says anything about it; else the report says that nothing is established, and why"
phase: P6
lane: evidence
status: done
owner: obj-O7
claimed_at: 2026-12-29T16:12Z
size: M
priority: critical-path
depends_on: [T-P6-615]
human_gate: null
touches:
  - "docs/cli.md"
  - "docs/getting-started.md"
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/src/lean/verdict.ts"
  - "packages/cli/src/model-stops.ts"
  - "packages/cli/src/pipeline/extract.ts"
  - "packages/cli/src/pipeline/locate.ts"
  - "packages/cli/src/pipeline/steps.ts"
  - "packages/cli/src/pipeline/target.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/test/claims.test.ts"
  - "packages/cli/test/every-name-has-an-owner.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/cli/test/kept-library.test.ts"
  - "packages/cli/test/lean-compiled-files.test.ts"
  - "packages/cli/test/library-takes-no-part.test.ts"
  - "packages/cli/test/locate-quoted-name.test.ts"
  - "packages/cli/test/model-stops-join.test.ts"
  - "packages/cli/test/module-isolation.test.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/cli/test/proven-needs-every-step.test.ts"
  - "packages/cli/test/report.test.ts"
  - "packages/cli/test/statement-assumptions.test.ts"
  - "packages/cli/test/verdict.test.ts"
  - "packages/cli/test/verify-project.test.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/translate/src/index.ts"
  - "packages/translate/src/sourcemap.ts"
  - "packages/translate/src/translation.ts"
  - ".reports/tsl/verify/report.json"
  - "spec/behaviors/003-claim-levels.md"
  - "spec/changes/CCR-EL-635.md"
  - "spec/components/004-source-maps.md"
  - "spec/components/013-tsl-report.md"
  - "vitest.config.ts"
  - "tests/source-rows-guard.test.ts"
kpis: []
adrs: []
ccr: CCR-EL-635
evidence: []
---

# T-P6-635 — PROVEN only where no failed step is about it

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O7 on the coordinator's decision; it belongs to objective O9 (honest reports), which owns the claim rules. obj-O7 does it at once, on top of T-P6-615 (the same files).

## Goal
No line about a theorem, on the screen, in the JSON report, in the digest or in the combined report, says PROVEN when a step that the word rests on has failed or did not run. It says that nothing is established, and why.

## Why
`verify` reads the theorems also after a failed audit, and the level of a theorem looks at its axioms and at the kernel replay only. So the audit can say that the compiled file of `Number.isFinite` is not ours, or that the proofs changed a file while they were built, and the line below says `P.t: PROVEN`. The verdict is `fail` and the exit code 1, but who reads the line of the theorem, or takes it out of the report, takes a word that nothing supports. With `--trust-proof-build` the word is CONDITIONAL, with the same fault.

## Instructions
1. (Amended 2026-12-29, the coordinator's ruling: to take the word from a theorem that a failure says nothing about is a wrong statement too, and hides which one is broken.) One rule, in `judgeTheorem` (`claims.ts`), for the producers and for the checks of a recorded document:
   - A failure that is a finding about a named declaration of the proof library (`sorry`, an axiom that is not allowed) takes the word from that one and from every one that depends on it, by what Lean says it uses. The others keep it.
   - An annotation that cannot be read takes it from every theorem whose statement or proof reaches its function. What T-P6-578 decided stays for the others.
   - Everything else takes it from all: a step that did not run, broke off, compared unequal bytes, could not name the theorem, or failed in a way that nobody listed. The list of the failures that belong to a name is written out and closed.
2. The reason names each step that did not pass. It is beside the theorem on the screen, in the report and in the digest. Beside a PROVEN that stays, it says that the run as a whole failed, and why.
3. The exit code and the verdict stay as they are.

What can fail, each with a row:

| Step | What happens |
| --- | --- |
| extract | the committed TSIR is of an older source (corpus); an annotation is not read (project) |
| translate | the committed Lean text is not the one that the translator writes (corpus) |
| build | Lean rejects a module; the proof library is refused because there is no wall for its code |
| audit | a finding: a forbidden token, a changed file, a compiled file that its build did not make; the audit could not run |
| axioms | one theorem rests on `sorryAx` or another axiom: that one and what depends on it; the others stay, with the reason |
| kernel check | the replay rejects a declaration |
| theorems | a translated declaration is not in the environment; the theorems cannot be read |

## Acceptance criteria
- [x] A row for each line of the table: the words on the screen, the report, the digest; and exit code and verdict as before.
- [x] A program shows that a caller of a function whose annotation is not read does not keep the word, nor a theorem that reaches it only in its proof, nor one about another function of the same recursion.
- [x] A recorded report or combined report that says PROVEN beside a step that did not pass is refused, with its place.
- [x] Planted mistakes, each found by a row: the rule left out for one step; the reason left out in one of the places; the rule left out in the check of a recorded document.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log

### 2026-12-29T17:56Z · obj-O7 · claimed → review
- **Did:** branch `tsl/T-P6-635-on-place-2`, code head ec1e78b8b, one commit on T-P6-615 as place 2 has it (b37bd1176). `judgeTheorem` (`claims.ts`) is still the only place that gives a level. It now takes what the steps that did not pass say (`notPassed`, read once for all theorems).
- **The closed list of failures that belong to a name.** Audit and theorems: a finding that a named declaration of the proof library uses `sorry` or an axiom that is not allowed; any declaration, not only a theorem. Extract: an annotation that was not read, which belongs to its function. Such a failure takes the word from that name and from all that reaches it. A step with one other failure beside them says something about every theorem, and so does a step that did not run or has no record: a new kind of failure falls there by itself.
- **What reaches a name** is asked of Lean, statement and proof (`reachedLean`, `introspect.ts`).
- **A word that was not earned, found on the way:** functions that call each other are one constant in Lean, `<the first by name>.mutual`, and `size` does not name `weight`. So a theorem about `size` stayed PROVEN when the annotation of `weight` was not read. The whole group is followed now, with a row.
- **What is said.** UNPROVEN: "nothing is established: the step audit failed", or "… failed for A, which this reaches". Beside a PROVEN that stays: "the run as a whole failed: the step audit failed for P.a". On the screen, in the report (`reason`) and in the digest (`reasons`); a report and a combined report that say otherwise are refused. A run without a failure has none of the new keys. Verdict and exit code are as before.
- **At the rebase:** T-P6-607 prints `PROVEN OF THE LEAN MODEL ONLY, REFUTED BY NODE in f` on the same line. Both stand. Beside UNPROVEN only `, REFUTED BY NODE in f` is said, since nobody proved it of the model either; a row holds it.
- **Commands, on ec1e78b8b:** static steps green; 16 test files, 743 of 743, among them program-config.test.ts, the two guards of T-P6-614 and every file that runs `verify` with real Lean on compiled files. `claims` and `verify` 246 of 246 on the same files before the commit. Type check 0. Before the rebase, on c712ad5cd: 28 test files, 1341 tests.
- **By hand, on c712ad5cd:** one line more in a file of `lean/TsLeanCorpus`: translate fails, the other four steps pass, 956 of 956 theorems are UNPROVEN with "nothing is established: the step translate failed", and no line says PROVEN.
- **Mistakes planted, each found:** the step translate left out; no reason on the screen; none in the digest; none in the report; no recursion group; only the statement followed, not the proof; a failure of the audit without an owner ignored.
- **Two more are still running** when this is written: the check of a recorded report without the rule, and that of a combined report. Their result follows as an entry.
- **Not run:** `analyze.test`, `lean-wall*.test`, `verify-interrupt.test` on this head, `pnpm check`, macOS and Windows.
- **Next:** review by a868d9042a7000864. T-P6-636 stands on this branch.

### 2026-12-29T19:15Z · obj-O7 · the finding of the review is repaired, on place 2 with T-P6-614 and 615 (43550c30d)
- **The fault:** a theorem about a function that is named like a word of Lean (`end`) kept PROVEN when the annotation of that function was not read. The cause is older than this task and on main: the source map writes `«end»`, Lean prints `end`, and the lookup compared the two as text. So the theorem had an empty `about`, no assumption and no boundary.
- **Repaired at the lookup** (`locate.ts`): a name is compared by its parts, without the marks. The same in `model-stops.ts`, for two functions that call each other.
- **Closed for the next spelling:** a theorem that is about a name of the program which no declaration has, or whose function rests on one, is UNPROVEN: "nothing is established: it rests on X, and no declaration of the program has that name in Lean". The step theorems fails for it. The report has the names under `unknown`. Known beside the declarations are only what the translator writes there itself: `Shapes`, `External` and the `Codec` of a module.
- **In our corpus:** `exists` of `matcher-union.ts` gets its three theorems, so 254 declarations have a proven theorem and not 253. No other word changes.
- **Rows:** with real Lean, each of the words that the translator quotes, from its own list, as a function where TypeScript allows the name, and `Zone.end` and `Zone.from` as members of a class; `end` with its caller, for the annotation, the dependencies and the stops; a source map without the function, where the run does not pass.
- **Commands:** on the rebased head 15 test files, 1,079 of 1,081. The two red ones were rows of `lean-compiled-files.test.ts` whose made-up target had a function and no source map, which the new rule refuses; the target has its map now, and the 4 rows concerned are green. Corpus verify exit 0. Type check and `check-test-types` clean.
- **Mistakes planted, 9:** 5 were found at once. Three that lived have a row now: the unknown names of the statement, those below it, and the step that does not fail for them. One showed that a change in `introspect.ts` did nothing any more, so it is gone. That of the stops had an effect only for functions that call each other; it is repaired in another place, with a row. These four were planted again with the new rows, and are found.
- **The two that were still running** in the entry before: both found, 45 and 41 rows red.
- **Not run:** `analyze.test`, `lean-wall*.test`, `verify-interrupt.test`, `pnpm check`, macOS and Windows.
- **Next:** review by a868d9042a7000864, with T-P6-636 on it.

### 2026-12-29T19:46Z · obj-O1-rev-430 · review → done (head 61ea50d6b)
- **Did:** read the whole branch on 43550c30d, in the first head and in the repaired one. The finding of the first look (a theorem about `end` kept PROVEN beside its unread annotation) is repaired at the lookup, and a name that no declaration has fails closed.
- **Acceptance:** boxes 1 to 3 by the rows; box 4 by the author's list of planted mistakes and my three; `pnpm check` stays unticked (§9.2).
- **Tree:** no tracked file changed by me but this one.
- **Probes, real Lean, 5 programs:** reserved names, two functions with reserved names that call each other, a namespace `Codec`, a function name with `ö`, a type with codecs and a record shape. No PROVEN stays for a theorem that reaches the unread annotation.
- **Mutants, 3, all found:** the unknown names ignored in `judgeTheorem` (1 row red); a failure that belongs to a name asked of nobody (1); the marks of Lean kept in the comparison (2).
- **Commands:** my 5 programs 5 of 5; the tests of the change with `program-config.test.ts` 239 of 239; static steps passed (partial run) on this head.
- **Not run by me:** `analyze.test`, `lean-wall*.test`, `verify-interrupt.test`, whole suites, `pnpm check`, macOS and Windows.
- **Limits:** a `sorry` in a macro that stands after a theorem counts to that theorem: too strict, never too loose. On main as well: `specs.ts` reads the name of an annotated function with an ASCII pattern, so an annotation above `größe` is refused (TSL-E261, naming `gr`); loud, not of this task.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** this head, and one move onto main if range-diff shows only "=".

### 2026-12-29T19:52Z · landing-2 · one call without a spread
- `annotatedBy` in `packages/cli/src/pipeline/extract.ts` took the least place with `Math.min(...below.map(…))`: with a function per element, that overflows the stack in a large module. It asks `minOf` of `@ts-lean/tsir` now, as `verify.ts` does. The answer is the same, Infinity for an empty list included.
- Found by `packages/tsir/test/spread-calls.test.ts` on the joined tree of the landing.

### 2026-12-29T20:33Z · obj-O7 · done → review (red in the gate of place 2)
- **Red:** 17 of the 19 rows of `library-takes-no-part.test.ts`. The author had not run the file. Its made-up translation had a function `G.f` and an empty source map, which the new rule refuses; it has its map now, and no expectation changed. 19 of 19.
- **The coordinator's question, does a real map have every name:** no. A type predicate that claims a field makes the translator write a type of its own (`Sum_XHeld`), which no declaration has. In the fixture `container-of-a-claimed-record`, 1 right theorem of 180 lost PROVEN by it (`effectKinds`). The source map names these types now (`made`), and the rule knows them. No committed map changes. What Lean makes private to a module (`match_1.splitter`) counts to its declaration.
- **Rows** (`every-name-has-an-owner.test.ts`): each name in the text of the 431 recorded programs (41,235 declarations); each constant that Lean has of the corpus (3,655) and of that fixture; a theorem about each function of the fixture is PROVEN.
- **Known and left:** the `opaque` type that stands for a refused type is unknown: whatever uses it is refused too. The `Oracle` files are not in the library that a proof imports.
- **Lean's own list of names, generality libraries:** compare-versions 113, std-semver 767, tempo 1,545, zod 1,345; none unknown, each `verify` passes. luxon has no Lean files: the front end refuses the project (TSL-E007). The translator made no type of its own in these four.
- **Review by a868d9042a7000864:** yes to the content. By it, a type that the translator refuses is no longer among the names that it made.
- **Tests that make a target by hand:** `verdict.test.ts` had no source map either, and one of its 47 rows was red; it has a map now, 47 of 47. With it ran every other file that does so, 359 of 359: a-defect-is-loud, schema-domain-report, missing-lean-import, cross-module-ref, module-isolation, locate-quoted-name, pipeline, library-takes-no-part, lean-compiled-files, and also every-name-has-an-owner and `tests/id-grammar-callers`.
- **Memory:** the suite of the gate ended at its limit of 16 GiB. `lean-compiled-files.test.ts` took 11.4 GiB of it in one Lean process: the row "the file of another module" (T-P6-615) put the file of a module in the place of one that it imports, so that module imported itself. It takes a module beside it now: 2.9 GiB, 14 of 14. The product gets no guard against such a compiled file (coordinator's decision, 2026-12-29): no program makes one, since the translator leaves out an import of the module itself and Lake refuses a circle of imports; and who can exchange a compiled file can also fill the memory in other ways, without a wrong verdict.
- **Mistakes planted, 2:** the types of the translator not known, the private names not known. Both found.
- **Not run yet:** the whole suites of cli, translate and drt on this head; once, after the yes to the content (§9.2).
- **Next:** a868d9042a7000864.

### 2026-12-29T21:55Z · obj-O7 · review
- **Rebased** onto bbf75c7fd. The one conflict was the digest of the corpus report: made again with its generator (`ts-lean verify --gate`, verdict pass, `pr.json` of main). The report was joined by git and is the same bytes as the one made. Against main: `exists` of `matcher-union.ts` is named by three theorems (254 declarations with one, before 253), and two sentences of `claimLevels`.
- `tests/source-rows-guard.test.ts` (T-P6-645) names the two rows of `every-name-has-an-owner.test.ts` that start Lean, with the reason.

### 2026-12-29T22:04Z · obj-O1-rev-430 · review → done (head b92880c05)
- **Did:** read the repair whole (the owner of each name, `made` in the source map, the target of two test files, the guard of the source rows) and compared the rebased commits with the reviewed ones by range-diff: context lines, lists of `touches`, the digest of the corpus report made again, one row list of T-P6-645.
- **Acceptance:** met. Whole suites: in the gate. By the coordinator's order (2026-12-29) the gate of landing place 2 is the one whole run of cli, translate and drt.
- **Tree:** b92880c05 on main bbf75c7fd, in a worktree of the reviewer.
- **Probes:** ways by which a name could pass that should not: a private name of a proof library never reaches the rule, a `_private` name without its `0` stays unknown, a type that was refused is not in `made`. In the recorded programs all 32 names in `made` are real types. The one declaration more with a proven theorem is `exists`, whose quoted name the old lookup missed.
- **Mutants:** none by the reviewer on the repair; two by the author, both found.
- **Commands:** on b92880c05 by the reviewer: `verify`, `pipeline`, `kept-library`, `verify-project`, `oracle-is-what-its-build-made` 166 passed; `source-rows-guard`, `claims`, `locate-quoted-name`, `model-stops-join` 411 passed; static steps: exit 3 of the partial run, no step red; `check-test-types` ok. By landing place 2 on its joined tree (06517092f with T-P6-660, 528, 633 and 357): nine files, 228 passed, among them `lean-compiled-files`, `library-takes-no-part`, `verdict`, `proven-needs-every-step` and `every-name-has-an-owner`. That tree differs from a join with b92880c05 only in the digest and the row list.
- **Not run by me:** any whole suite, and the five files above that landing place 2 ran, on this head.
- **Limits:** the first `done` of this task was given without the whole cli suite, and the gate found 17 red rows; that is why this entry names who ran what. The memory of the whole cli suite came to 15.0 of 16 GB before the repair of the row in `lean-compiled-files`; the gate shows it with the repair.
- **Recordings, regenerated artifacts, flakes, baseline-only:** the corpus report and its digest, made again by their generator (author); landing place 2 ran all nine generators, and nothing moved.
- **Valid for:** b92880c05, and for one move if range-diff shows only "=".

### 2026-12-29T23:34Z · obj-O7 · a red test found at the joint gate: the test was wrong, not the rule
- **Red:** `packages/cli/test/statement-assumptions.test.ts` (T-P6-454): 58 of 110 theorems were UNPROVEN. I had not run that file; no list of mine named it.
- **Why:** the test plants a private definition `between` in the generated library. No declaration of the program has it and the translator did not write it, so nobody can say what a theorem rests on there. The rule is right to take the word away, and it is unchanged.
- **The rule and private names:** `unknownNames` takes `_private.<module>.0.` off and looks for the name, or for what it is below, in the source maps. So a private definition of a declaration has its owner.
- **A real program:** the translator writes no private definition (nothing in `packages/translate/src`, none in the corpus), and what Lean makes for itself is below the declaration. `every-name-has-an-owner.test.ts` holds both. I know of no program that loses PROVEN through this.
- **Repair:** the test plants `viaSafe.between`, below the declaration that uses it. Lean still names it `_private.…`, so the rows ask what T-P6-454 asks. 76 of 76.
- **Other tests that change the generated library during a run:** only `module-isolation.test.ts`, which breaks a file and plants no definition.
