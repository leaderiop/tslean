---
id: T-P6-236
title: "A constant that reads a text of 1201 to 4000 bytes is refused, and Lean computes it"
phase: P6
lane: translate
status: done
owner: obj-O7
claimed_at: 2027-01-01T05:05Z
size: S
priority: normal
depends_on: [T-P6-222, T-P6-227, T-P6-234, T-P6-362]
human_gate: null
touches:
  - "packages/translate/src/model-run/costs.ts"
  - "packages/translate/src/scope.ts"
  - "packages/translate/src/emitters.ts"
  - "packages/translate/src/model-run/questions.ts"
  - "packages/translate/src/model-run/run.ts"
  - "packages/translate/src/expr/lit.ts"
  - "packages/translate/src/expr/plain-object.ts"
  - "packages/translate/test/long-text-that-no-run-reads.test.ts"
  - "packages/translate/test/fixtures/literal-of-many-elements/**"
  - "packages/translate/src/print.ts"
  - "packages/translate/src/model-run/stops.ts"
  - "packages/translate/src/model-run/calls.ts"
  - "packages/translate/test/fixtures/constant-kernel-budget/**"
  - "packages/translate/src/model-run/expr/str-concat.ts"
  - "packages/translate/test/concatenation-of-many-parts.test.ts"
  - "packages/translate/test/constant-long-text.test.ts"
  - "packages/translate/test/fixtures/constant-long-text/**"
  - "packages/translate/test/constant-from-plain-object.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "fixtures/provenance/**"
  - "spec/changes/CCR-EL-817.md"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/src/model-run/counters.ts"
  - "packages/translate/src/model-run/number-text.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/expr/flat-chains.ts"
  - "packages/translate/src/expr/str-concat.ts"
  - "packages/translate/test/constant-kernel-budget.test.ts"
  - "packages/translate/test/recorded/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-817
---

# T-P6-236 — the length limit of a text is the one of an equality only

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf179-impl-T-P6-222, from its probes. Loud: a refusal without need, never a wrong value.

## Goal
The reference run refuses a constant for the texts it reads only where Lean's kernel takes too long: `TEXT_BUDGET` is the one limit, and `TEXT_LIMIT` is gone.

## Why
`TEXT_LIMIT` (1200 bytes for one text) was the depth at which the kernel evaluates one long literal. T-P6-222 writes a long literal in pieces, and the depth is gone for every form but an equality. Measured with texts of varied characters, Lean 4.34.0, a block of its own:

| Form | Bytes | Kernel |
|---|---|---|
| `length`, truthiness, `split`, `at`, `Number`, `Object.entries`, a spread of a set | 9900 | passes |
| `<`, `trim`, `JSON.stringify`, `Map#size` | 4900 | passes |
| `===`, `switch`, `Map#get`, `Set#has` | 4000 | passes |
| the same four | 4900 | `(kernel) deep recursion detected` |

`JsString.decEq` decides the equality of two lists through `List`'s `DecidableEq`, which nests one level per unit. `JsString.lexLt` goes along the same lists in a tail call and has no such depth.

Added 2026-12-26 by wf182-impl-T-P6-234: a concatenation is refused without need too. Since T-P6-234 one of more than 32 parts is emitted as halves (`expr.ts#joined`), and `Run.join` still counts it nested to the left, each part appended to a copy of all of those before it. The count is never too low (each part is copied at most once for each part after it), but for 1200 parts of one byte it is about 720000 of the 400000 of `TEXT_BUDGET`, where the emission copies about 15000. T-P6-227 held `model-run.ts` at the time.

## Read first
- `lean/TsLean/String.lean`: `decEq`, `strictEq`, `lexLt`; `packages/translate/src/model-run.ts`: `TEXT_LIMIT`, `TEXT_BUDGET`, `Run.read`

## Instructions
1. Decide the equality of two texts by a tail call along their units, with no theorem statement changed.
2. Remove `TEXT_LIMIT` when every form of `constant-long-text.test.ts` is Node's value in Lean up to the budget, also under the deepest nesting the run admits. A text built by `JSON.stringify` or from a number counts too.
3. A constant at the budget took Lean about a minute on a loaded machine (1-minute load 55): keep the rows at the limit few.
4. Count the copies of a concatenation in the order it is emitted: one definition for both (`expr.ts#concatenated`, `joined`), and a row for 1200 parts of one byte read by a constant.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/constant-long-text.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows between 1200 bytes and the budget and a located refusal past it
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The weights of the budget (`BYTE_COST`, `KEY_COST`), measured by T-P6-222.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-362: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-26T22:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `model-run.ts` was split by T-P6-362. The task now names `model-run/costs.ts`, `model-run/values.ts`, `model-run/expr/str-concat.ts`; the table old name → new module is in the handoff of T-P6-362. The claim narrows or adds as the code asks.

### 2027-01-01T06:05Z · obj-O7 · claimed → review
- **What had become true meanwhile.** Instruction 1 was done by T-P6-227 (78569cbab): the equality of two texts goes along their units in a tail call, so no change of Lean is needed. Instructions 2 and 4 were open. One branch with T-P6-230. CCR-EL-817.
- **The limit is gone.** `TEXT_BUDGET` is the one bound. Every form of `constant-long-text.test.ts` was measured at 9900 bytes, those of two texts at 4900 each: all pass, at most 112 of the 200 thousand heartbeats of a declaration. Also a `length` of 9900 bytes at the bottom of a `map` of 2700, and texts of 7900 digits read as a number.
- **The copies** are counted by the emission's own code (`flat-chains.ts#concatenated`, `inAppendOrder`): 1200 parts of one byte are admitted. Lean passes them in 3.5 thousand heartbeats.
- **Found beside it, and repaired:** a concatenation counted as one operation put off, whatever its parts. In a loop of 100 turns, the first unit of a template of 32 parts was admitted on main at a depth of 2858, and Lean rejects it: `(kernel) deep recursion`. Each level counts now; the row is `manyParts` of T-P6-230's fixture, with Lean's rejection as the control.
- **Rows at the budget are few:** one text of each kind, an equality, digits, 1200 parts. The fixture `refused` stays at 2000 and 2400 bytes: no constant of these is refused now, and the test sets a smaller budget to see that each form counts its text. `constant-from-plain-object.test.ts` does the same. So no file `constant-text-limit.test.ts` was made; the criterion names the file that has the rows.
- **Comparison with Node, mutants, checks, what was not run:** in the handoff of T-P6-230.
- **Tree:** 54c912ad1b09b5641b82c67b060e3f666d1ff451. **Evidence:** commits a9110feae, b47ceec02, and the row `manyParts` after them
- **Flakes:** none

### 2027-01-01T09:10Z · obj-O7 · review → review (one budget, set by time; order of the coordinator)
- **Why again.** A gate was red: `throw-free` of `constant-long-text` took more than 300 s. I had not run it whole. The cause was not the fixture alone: a constant that reads 9980 bytes took Lean 80 thousand million instructions, 22 to 30 s on this machine.
- **Cheaper texts.** A text over 64 bytes is printed in pieces of 8 bytes where they were of 64 (`print.ts#TEXT_PIECE`): the same text takes 25 thousand million. The run counts a literal by what the kernel takes for it, half the square of its bytes and 8 a byte (`costs.ts#unfolding`), and a concatenation by its parts.
- **One budget.** `WORK_BUDGET` is 80000 steps, where it was 500000 and the texts had one of their own. It is set by the dearest form, a search in a text: 0.207 thousand million instructions for 1000 steps, so 18 at the budget with the start of Lean, about 5 s of processor. One text of 6657 bytes takes it all.
- **The price of the term is by time too** (`TERM_COST` 24 for 60, `TERM_BIND_COST` 1 for 2): 16 shapes of literals and of chains, each at one to four sizes. By the old prices, which were heartbeats, a sum of 200 numbers was over the new budget, and one of 190 takes 1.7 s. The largest record lists take more instructions than their steps say (480 records of 5 fields: 30 thousand million), in 4.0 s.
- **The message.** Past the budget: "has an initialiser that is too dear to check: Lean's kernel would take longer to compute it than the translator allows for one constant. This says nothing against its value; write the value, or compute it in a function". It is a verdict of its own (`dear`). The limit of the depth keeps its old text.
- **Who is refused now and was not:** no constant of `fixtures/generality`, of qadi (226 constants in 9 packages; the dearest takes 2964 steps) or of the corpus. luxon is refused as a project, before and after, so it says nothing. In the recordings (29648 declarations) only programs of our own tests: `constant-long-text`, `constant-kernel-budget`, `constant-from-plain-object#longRead`, `constant-loops-over-a-text#near` and four constants of `literal-of-many-elements`. Each rule keeps a smaller example.
- **What no row reaches any more:** the depth of a `map`, of a `for…of` over a text and of a text that is appended to, each alone: the budget comes before. The far controls that Lean rejects stay, and so do the rows of what the run counts.
- **Processor time of `throw-free --only`:** `constant-long-text` 38 s (more than 300 before), `constant-kernel-budget` 85 s (262 by the clock before). In `constant-loops-over-a-text` no function is compared.
- **Ran:** the whole files `constant-kernel-budget`, `constant-from-plain-object`, `constant-long-text`, `constant-depth`, `constant-loops-over-a-text` and `literal-of-many-elements`, with Lean; the rows without Lean of 286 files of the translator (3612 green, and the 12 red ones repaired and run again); 360 generated constants, of which the run admits 302, each Node's value in Lean; 13 mutants by hand, all killed; goldens and corpus, byte-identical.
- **Not run:** the whole suites of the translator, cli and drt. They come from the landing place.
- **Commits:** 5d29aefcf, 302efe180

### 2027-01-01T09:30Z · obj-O7 · review → review (repair of the review by a7fb9eca0ca867727)
- **The finding.** At 5c817322d every text over 64 bytes was in pieces of 8, also where no run reads it. Lean then fails at about 30000 bytes (`maximum recursion depth`), and a list of 1000 texts of 300 bytes took it 15.0 s where main takes 2.8 s. My checks had no long text outside of a run.
- **The repair.** A text is in pieces of 8 only where the run of some constant reads it (`model-run.ts#literalTerm`, `counters.ts#ReadTexts`). Every other long text is printed as on main, in pieces of 64. `read` charges for a text and records it after the charge, so what is counted in pieces of 8 is printed in them, and a text that is over the budget is not recorded. The budget bounds what one run adds: 6657 bytes, 833 pieces. All constants of the program run once before its first long literal is printed, because the one that reads a text can stand after it or in another module.
- **Rows** (`long-text-that-no-run-reads.test.ts`): with Lean, texts of 28000, 64000 and 200000 bytes as a constant, in a function and in a list, one in a comparison, 2000 texts of 300 to 359 bytes, a run that only touches such texts, and two runs that are refused for them. Without Lean, the size of the pieces where the reader is another constant, another module, a called function, a joined text or a set, and 64 beside each.
- **Mutants by hand:** 7 of 7 killed: always 8, always 64, no record, parts of a joined text not kept, not followed, the literal without the question, and the record before the charge (that one by Lean).
- **Measured by the reviewer, of 25 shapes at the budget:** at most 5.6 s of Lean's own time and 3.5 s of the system's. `WORK_BUDGET` says now which is which. The small tables that are refused now and were not stand in the CCR.
- **Ran:** 34 files of the translator and all guards, 1273 tests (the two red ones were the form of the new test file, repaired and run again); corpus and goldens, byte-identical. **Not run:** the whole suites of the translator, cli and drt.
- **Not of this task:** a text of 9000 units with a lone surrogate (`ofUnits`) fails in Lean on main too.
- **Known limit:** the name of a field, a tag, and the pattern of a regular expression are printed without a look at the program, so one of them over 64 bytes is always in pieces of 8. The count is right there; one of near 30000 bytes would fail in Lean.
- **Review:** yes by a7fb9eca0ca867727 at 713126aef, for the part from 2b842d945 on; the part before it by ab8aa09ce4c03d8c2.
- **After the review:** `source-readers` was red on 713126aef: `expr/lit.ts` imported `model-run.ts`, a cycle of value imports, and the new test was not in `SPAWNING_TESTS`. The literal asks `ctx.emit.text` now (`scope.ts#Emitters`), and nothing that is printed changes.

### 2027-01-01T10:59Z · obj-O6 · review → done (code head f39e00641, where the branch stands on main with three others)
- **Read:** ab8aa09ce4c03d8c2 read both tasks up to 2b842d945 and said yes. I read everything from there on: the one budget, the short pieces, the repair, 9a929bfbe (24289e7d6 in the tree of the place) and f39e00641. The twelve commits are the same in that tree (range-diff).
- **One finding, at 5c817322d, repaired from 713126aef on:** every text over 64 bytes was in pieces of 8, also where no run reads it. Lean rejected a plain text of 32000 bytes, and 1000 texts of 300 bytes took it 15.0 s where main took 2.8 s.
- **Own measurements at 5c817322d:** the largest constant that is admitted, for 25 shapes, each alone in Lean. The dearest takes 5.6 s of Lean's own time and 3.5 s of the system's. No shape went far over the budget.
- **Own programs at 713126aef:** a text of 40000 bytes in 14 more places; Lean accepts all that I could run, and one, a field, I only looked at. A plain text of 200000 bytes takes 2.6 s (2.5 s on main). Two lists of 1000 texts are emitted as on main. At 9a929bfbe the types are clean, and 15 programs are emitted as before that commit.
- **The gate was red in one test, repaired by f39e00641:** the budget refused `templateLength` in the nested form, which is the control of `concatenation-of-many-parts.test.ts`, so Lean was not asked. The budget is off in that form only, and the control still asks for `maximum recursion depth` at each name. I read it and did not run it; the author reports the file green, 10 of 10.
- **Gate of landing place 2 on 039dde16b (main ee4b98b33 with T-P6-487, 502, 728, 230 and 236), as the place reported it:** 25 checks green and one red, translate, in that one test only. Front 406 files, translate 464, cli 128, drt 51. `changed-built-in-table`, `cli/drt.test.ts` and `heavy-queue.test.ts` were red once and green when repeated (the first two by a time limit). The checks that come after a red one, `recorded-tsir` among them, did not run there; the place runs them on e55f11837 (main a670a5fed with the five tasks and f39e00641) and merges only when they are green. This entry was written before they ended.
- **Not run by me:** the test files, the mutants, goldens, corpus and the whole suites. Nobody ran `pnpm check` or mutation tests by Stryker.
- **Open:** the known limit above (a field's name, a tag or a pattern near 30000 bytes). One number about 2000 times in a `Set` took 21.4 thousand million instructions where the budget promises 18, measured on the base of T-P6-818; T-P6-820 is filed for it.
