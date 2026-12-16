---
id: T-P0-76
title: "Narrowed reads of the `unknown` carrier are a match on its constructor, not `(asX v).getDM failModel`"
phase: P0
lane: translate
status: done
owner: wf77-impl-T-P0-76
claimed_at: 2026-12-15T21:28Z
size: M
priority: normal
depends_on: [T-P0-45, T-P0-79]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/scope.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/unknown-match.ts"
  - "packages/translate/test/unknown-inspection.test.ts"
  - "packages/translate/test/unknown-holder-loop.test.ts"
  - "packages/translate/test/unknown-constructor-match*.test.ts"
  - "packages/translate/test/fixtures/unknown-constructor-match*/**"
  - "lean/TsLeanCorpus/**"
  - "proof/TsLeanProofs/JsonDepthGuard.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
kpis: [TSL-S2]
adrs: [ADR-EL-005, ADR-EL-001]
evidence: []
ccr: null
---

# T-P0-76 — Constructor-match narrowing of the `unknown` carrier

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Found by:** wf46-impl-T-P0-45 (2026-12-11), T-P0-45 deviation (1), filed on the reviewer's finding F5 (wf46-rev-T-P0-45).

## Goal

The H-14 plan amendment of T-P0-45 (2026-12-01) says narrowing by `typeof`, `Array.isArray`, `=== null` / `=== undefined` and `in` is lowered to a **match on the constructor** of `TsLean.Unknown`. T-P0-45 emits a narrowed read as `(TsLean.Unknown.asStr|asNum|asBool|asArr|asNull|asUndef x).getDM failModel` instead: sound (a wrong narrowing is a model failure, never a wrong value), but the guard's control flow is not threaded into the emitted term, so a proof (T-P2-23) has to discharge the `getDM` failure branch with `asX_isSome` lemmas instead of reading the match. Emit the narrowed branch as a `match` on the constructor where the guard is a test of the same local (`if (typeof v === "string") … v …`), and keep `getDM` only where no match can be written (a user predicate, a narrowing that flows through `&&`).

## Read first

- T-P0-45's handoff (deviation 1, design decisions), `packages/translate/src/expr.ts` (`unknownExtractor`, `narrow`), `lean/TsLean/Value.lean` (`asX`, `asX_isSome`).

## Acceptance criteria

- [x] a `typeof` / `Array.isArray` / `=== null` / `=== undefined` guard of an `unknown` local, whose branch reads that local, is emitted as a `match` on the carrier's constructor; a test pins the emitted text and a `#guard`-against-Node test (`packages/translate/test/unknown-inspection.test.ts`) still passes
- [x] the `getDM` fallback stays for every narrowing no match expresses (a user predicate), with a test; an implementer mutation that drops it shows a failure
- [x] `lake build TsLeanCorpus` exits 0; regenerated Lean corpus → digest (R3), claims-part changes justified
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12T11:52Z · wf53-impl-T-P0-76 · claimed → todo (claim released)
- Released: §3 rule 4. T-P0-79 (claimed by wf52-impl-T-P0-79 at 2026-12-12T11:45:34Z, before this claim) lists `packages/translate/src/**`, `packages/translate/test/**`, `lean/TsLeanCorpus/**` and the digest, which overlap every touch of this task (`node scripts/check-plan.mjs` warning: active touch overlap T-P0-76 / T-P0-79). The narrowing code (`packages/translate/src/expr.ts`) is the same area T-P0-79 changes for the stored-`unknown` read.
- No code changed, no branch or worktree created.
- Next: claimable once T-P0-79 is done (or a plan commit adds `depends_on: [T-P0-79]` to order them).

### 2026-12-15T22:01Z · wf77-impl-T-P0-76 · claimed → in-progress → review
- Claim: plan commit `210eb1695` on `main` (fresh claim from current `main`, per the orchestrator's "NEW CLAIM"; the 2026-12-12 claim had been released). `packages/translate/test/**` was narrowed in the claim to `unknown-inspection`, `unknown-holder-loop` and `unknown-constructor-match*` files (disjoint from T-P0-46's `unknown-passthrough-params*`). D-19's migration (`0316d43bd`, orchestrator) then narrowed `packages/translate/src/**` on `main` to `expr.ts`, `scope.ts`, `stmt.ts`, `unknown-match.ts` and published `proof/TsLeanProofs/JsonDepthGuard.lean`; the branch was rebased onto `main` and its `touches` block is `main`'s. Hub `packages/translate/src/expr.ts` shared 2/2 with T-P2-143.
- Did:
  - `packages/translate/src/unknown-match.ts` (new): `carrierGuard` recognises a constructor test of an `unknown` local (`typeof v === "string" | "number" | "boolean" | "undefined"`, `Array.isArray(v)`, `v === null` / `null === v`, `v === undefined` against a nil constant); `matchable` admits only a local declared `unknown` that the declaration never writes (no `assign` rooted at it anywhere in `names.source`, not `writtenBack`); `readsNarrowed` asks whether the branch reads the local at the guard's kind; `withMatched` binds the arm's payload (`v_kind_N`, nothing for `.null` / `.undef`) for the branch and restores an enclosing match of the same local; `matchedRead` is what `narrow` returns inside the arm. `unknownExtractor` moved there from `expr.ts`.
  - `stmt.ts` `if`: `match v with | .str v_kind_N => <then> | _ => <else or pure ()>`; `expr.ts` `cond`: `(match v with | .num k => k | _ => d)` when no arm binds, else `let cond_N ← match v with | … => do … | _ => do …`; `narrow`: the payload inside an arm, `getDM` otherwise; `scope.ts`: `DeclarationScope.matched` (shared with lambda scopes, so a closure in the arm reads the payload).
  - Kept as `(TsLean.Unknown.asX v).getDM failModel`: a user predicate, a narrowing through `&&` / `||`, a negated test (its narrowing reaches the code after the `if`), a local the function writes, a comparison with an operand only typed `undefined` (a call, whose binding is kept), an `else if` ladder of `FLAT_CHAIN_MIN` rungs or more (flat form, unchanged). A branch that never reads the local narrowed keeps the plain `if`.
  - Equivalence: inside the arm the carrier is `.str v_kind_N`, so `(asStr v).getDM f` is `pure v_kind_N` there; the match computes the same value as the extraction on every input (the Node-agreement probes below check it on every constructor and `other` tag).
  - `proof/TsLeanProofs/JsonDepthGuard.lean`: `exceedsJsonDepthRec.eq_1` is now the array arm's own equation; `rec_arr` is `rw [exceedsJsonDepthRec.eq_1]` (no `asArr` lemma), the other unfoldings use `eq_def`; module doc updated. 775 theorems still PROVEN.
  - Tests: `packages/translate/test/unknown-constructor-match.test.ts` + fixture `fixtures/unknown-constructor-match/` (21 functions: one per constructor test, `else if` ladder, pure and monadic conditional, closure in the arm, two locals, the same test nested, and the 6 kept forms), pinned text, `#guard` vs Node on 26 values (every constructor, every `other` tag, a class instance, a Date) and a Lean control; added to `SPAWNING_TESTS` (membership only). `unknown-inspection.test.ts` pins updated to the match forms (`match value with | .arr`, `.null`, `.undef`) plus the kept `(asArr xs).getDM` (`&&`) and `(asStr v).getDM` (user predicate).
- Acceptance:
  - match emission pinned + Node agreement: `npx vitest run packages/translate/test/unknown-constructor-match.test.ts packages/translate/test/unknown-inspection.test.ts` → exit 0, 2 files, 7 tests passed (the Lean probes ran; the control guard is rejected)
  - `getDM` fallback with a test: "every narrowing no match expresses keeps the extraction (`getDM`)" (predLen, andLen, notStr, written; callNil keeps its call); mutation M0 (narrow's `getDM` extraction replaced by the raw carrier) → KILLED by that test, the Node-agreement probe and unknown-inspection's
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs` → 3 corpus modules change (`Apps/JsonDepthGuard`, `Apps/JsonParse`, `Apps/JsonPredicates` + source maps): 6 `if isArray/typeOf … getDM` become matches; a second run is byte-identical. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 75-lake-corpus` (`lake build TsLeanCorpus`) → exit 0
  - R3: `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, 775/775 PROVEN, TSL-C3 68.13 % (unchanged); `jq -S '{verdict, steps, summary, register, theorems}'` of `main`'s digest vs the branch's → identical (no claims change). Report-only changes: line numbers of the JsonDepthGuard theorems, kernel replay 2226 → 2235 declarations (the new matchers), and one new row edge `v:apps/json-predicates.ts#lengthOf` deps += `containsValue`: Lean shares the matcher `containsValue.match_1` with `lengthOf`, and the introspection closure counts it as a dependency (an over-approximation, sound). Filed as T-P2-157 (plan commit `9d9f4952b`, depends on T-P0-76).
  - `pnpm check` exits 0: deferred to §9 step 5 (or the train)
- Pre-review gate (§7):
  - `npx vitest run packages/translate` → exit 0, 183 files, 3216 tests passed
  - `npx vitest run packages/cli` (the digest) → exit 0, 35 files, 885 tests passed
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` for 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 78-lean-determinism, 79-source-maps → each exit 0 (run one at a time, after the rebase onto `9d9f4952b`). TSIR goldens/assumptions/census are inputs this diff does not change (translator-only).
  - `npx vitest run tests/vitest-projects.test.ts` → passed (SPAWNING_TESTS rule (d))
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0 (warnings: active overlaps of other tasks, T-P0-76/T-P2-143 on the hub `expr.ts`, tracker stale on a branch by design); `node scripts/check-lean-axioms.mjs TsLeanProofs` → clean.
- Diff inside `touches` on `main`: `git diff --name-only main...HEAD` = the task file, the 4 `translate/src` files, the new test + fixture, `unknown-inspection.test.ts`, 3 corpus modules + source maps, `JsonDepthGuard.lean`, digest, report, and `vitest.config.ts` (the `SPAWNING_TESTS` hunk only, counted inside, §8). No tracker change.
- Hub: `packages/translate/src/expr.ts`: clean — `git merge-tree --write-tree --name-only tsl/T-P2-143-record-map-reads HEAD` → exit 0, no conflicted path (T-P2-143 had no commits yet). Edits are local: a new function (`matchedConditional`), a new early branch in `cond` and in `narrow`, `unknownExtractor` moved to `unknown-match.ts` (same signature, now imported).
- Implementer mutations (`mutation -> killing test`, runner script in the scratch dir; tests = unknown-constructor-match + unknown-inspection):
  - M0 getDM fallback dropped -> "keeps the extraction" + both Node probes
  - M1 stmt match path dropped -> "every guard … is a match" (+ inspection pins)
  - M2 cond match path dropped -> "every guard … is a match"
  - M3 payload substitution in `narrow` dropped -> "every guard … is a match"
  - M4 written-local check dropped -> "keeps the extraction" (`written`)
  - M6 declared-`unknown` check dropped -> unknown-inspection "every row agrees with Node" (Lean error)
  - M7 / M7b `readsNarrowed` forced true (stmt / cond) -> "keeps the extraction" (`isStrFlag` / `strFlag`)
  - M8a-d each `typeof` row dropped (string, number, boolean, undefined) -> "every guard … is a match"; M8e `.str` swapped to `.num` -> both Node probes
  - M9 `Array.isArray` dropped -> "every guard … is a match" + inspection pins
  - M12 `eq` branch dropped, M13 `undefined` constant dropped, M20 null/undefined swapped -> "every guard … is a match" + inspection pins
  - M15 enclosing match not restored -> "every guard … is a match" (`twice`)
  - M18 inline pure conditional dropped -> "every guard … is a match" (`numOr`)
  - M19 one-nil-operand check dropped -> "keeps the extraction" (`callNil`)
  - M21 then block emitted outside the arm's binding -> all three
  - Survivors, each equivalent on every reachable input: M5 (`writtenBack` check dropped): a write-back or rebinding of an `unknown` local needs a mutation of the narrowed array, which the front refuses (probed: `v.push(1)` / `v.reverse()` under `Array.isArray(v)` → TSL-E313); kept as a guard against a future admission. M14 (`!negate` dropped): the `then` block of `v !== null` never reads `v` at `null` (the checker narrows it away), so `readsNarrowed` is false and no match is written. M16 (`matchedRead` kind check) and M17 (`readsNarrowed` kind check): inside the arm the checker types every narrowed read of the local at the guard's kind or a literal of it, which has the same extractor; kept so a read typed otherwise falls back to the extraction, never to a wrong payload.
  - Removed as unreachable after probing: the `typeTest` `isNull` / `isUndef` guards (the front lowers `v === null` / `v === undefined` to `eq`, never to those ops: mutations M10/M11 survived) and the both-absent `(none : T)` ascription in the matched conditional (no input reaches it: `v === undefined ? v : undefined` folds before the translator; probed).
- Deviations: none from the Goal. Touches: `proof/TsLeanProofs/JsonDepthGuard.lean` added (the proof read `eq_1` as the whole body; now published on `main` by D-19's migration `0316d43bd`).
- Load during gates: 1-min load 9-21 (`cat /proc/loadavg`); no flaky re-runs needed.
- Open: T-P2-157 (shared-matcher dependency edges in the verify report). Next: T-P0-77 (after T-P0-46 and this task); T-P2-23-style proofs can now read the arms.

### 2026-12-15T23:30Z · wf77-rev-T-P0-76 · review → in-progress (changes requested)
- §9.1 diff: every path inside `main`'s `touches` (checked by hand; `check-plan --touches-diff` is not implemented); `vitest.config.ts` is the `SPAWNING_TESTS` membership hunk only; tracker diff empty. Deliverables met; hub `packages/translate/src/expr.ts` edits are local (new function, new early branches, `unknownExtractor` moved with its signature).
- §9.2 acceptance re-run: `npx vitest run packages/translate/test/unknown-constructor-match.test.ts packages/translate/test/unknown-inspection.test.ts` → exit 0, 7 passed; `gen-corpus-lean.mjs --check` → 148 files byte-identical; digest claims part (`jq -S '{verdict, steps, summary, register, theorems}'`) `main` vs branch → identical.
- §9.3 probes: a throwaway fixture (loops, `while`, a `break` in the arm inside a `for`, `try`/`catch`, `switch`, a mutable outer local, a stored closure, a lambda parameter shadowing the local, nested conditionals, `else` ladders of conditionals) emitted as matches and agreed with Node on 208 `#guard` rows in real Lean. Pre-existing, not this task (reproduced with `main`'s `translate/src`): `const v: unknown = input[0]; if (typeof v === "number") return v` emits `let v_some_2 ← v.getDM …; return v_some_2` with `v_some_2 : Unknown` where `JsNum` is expected (Lean type error).
- Reviewer mutations (killed by the task's tests unless noted): R1 payload name dropped from the pattern → killed; R5 `writes` not descending into arrays → killed; R6 term-conditional arms swapped → killed; R8 stmt `readsNarrowed` on the `else` block → killed; R11 `Array.isArray` → `.obj` → killed; R12 monadic conditional `_` arm given the `then` emission → killed; R13 two non-nil operands accepted → killed. **Survivors (non-equivalent, reachable):** R2 stmt `else` block emitted inside `withMatched`; R10 `withMatched` never deletes the entry when no enclosing match existed (`finally` delete removed); R14 `matchedConditional` `else` arm emitted inside `withMatched`. Each emits the arm's payload name outside its arm on a reachable input (Lean "unknown identifier"), and my probe killed each with:
  - `elsePred`: `if (typeof v === "string") { return v.length } else { if (isStr(v)) return v.length + 1 }; return 0` (kills R2)
  - `afterIf`: `if (typeof v === "string") { if (v.length > 5) return 1 }; if (isStr(v)) return v.length + 2; return 0` (kills R10)
  - `condElsePred`: `typeof v === "string" ? v.length : isStr(v) ? v.length + 1 : 0` (kills R14)
- §9.4 cheap gates: `pnpm typecheck:packages` → 0; `check-front-hygiene` → ok; `check-plan` → 0; `check-lean-axioms TsLeanProofs` → clean.
- Findings (checklist):
  - [x] F1 (§7 implementer mutations): the arm scope of the payload (`withMatched`'s `finally` delete, and the `else` branch / `else` arm emitted outside the binding in `stmt.ts` `if` and `expr.ts` `matchedConditional`) has no killing test. Add the three functions above (or equivalents: a user-predicate re-narrowing of the matched local in the `else` branch, after the `if`, and in the conditional's `else` arm) to `fixtures/unknown-constructor-match/input.ts`, the Node-agreement rows and, if useful, a text pin (no payload name outside its arm); record R2/R10/R14-style mutations → killing test in the handoff.
- Load: 1-min 36-46 during the review (`cat /proc/loadavg`); no re-runs needed.

### 2026-12-15T23:35Z · wf77-impl-T-P0-76 · in-progress → review
- Fixed F1: `fixtures/unknown-constructor-match/input.ts` gains `elsePred` (a user-predicate re-narrowing of the matched local in the `else` branch), `afterIf` (the same after the `if`) and `condElsePred` (the same in the conditional's `else` arm), each in `RESULTS` and in the Node-agreement rows (26 values each, 78 new `#guard` rows). Text pin added to "every narrowing no match expresses keeps the extraction": each of the three is a `match v with | .str v_kind_N` whose re-narrowing is the extraction `(asStr v).getDM`, and the arm's payload name never appears from the `| _ =>` arm on. No `translate/src` change (the code already scoped the payload correctly; the gap was the tests).
- Mutations (runner `mutate-fix.sh` in the scratch dir; tests = unknown-constructor-match + unknown-inspection; source restored after each, `git status` clean on `src`):
  - R2 stmt `if`: `else` block emitted inside `withMatched` -> KILLED by "keeps the extraction" (`elsePred`) and "every row agrees with Node" (Lean: 26 rows cannot evaluate, payload outside its arm)
  - R10 `withMatched`: `finally` delete removed when no enclosing match existed -> KILLED by "keeps the extraction" (`elsePred`, `afterIf`) and "every row agrees with Node" (78 rows)
  - R14 `matchedConditional`: `else` arm emitted inside `withMatched` -> KILLED by "keeps the extraction" (`condElsePred`) and "every row agrees with Node" (26 rows)
- Acceptance re-run: `npx vitest run packages/translate/test/unknown-constructor-match.test.ts packages/translate/test/unknown-inspection.test.ts` → exit 0, 2 files, 7 tests passed.
- Pre-review gate (§7): `npx vitest run packages/translate` → exit 0, 183 files, 3216 tests passed. The diff is test-only (fixture + test file): no corpus, digest or report input changes, so no check-step re-run.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0; `npx vitest run tests/vitest-projects.test.ts` → 7 passed.
- `pnpm check` exits 0: deferred to §9 step 5 (or the train).
- Load: 1-min 43-47 (`cat /proc/loadavg`); no flaky re-runs needed.

### 2026-12-15T23:59Z · wf77-rev-T-P0-76 · review (approved (train))
- Re-review of F1 (commit `2be36835e`, test-only: fixture `elsePred` / `afterIf` / `condElsePred`, their `RESULTS` and Node rows, the arm-scope text pin). §9.1: every path inside `main`'s `touches`; `vitest.config.ts` is the `SPAWNING_TESTS` membership hunk only (not §7 exception (b)); tracker diff empty. F1 closed.
- §9.2 acceptance re-run: `npx vitest run packages/translate/test/unknown-constructor-match.test.ts packages/translate/test/unknown-inspection.test.ts` → exit 0, 7 passed (Lean probes ran).
- §9.3 reviewer mutations (own runner, tests = the two files above), each restored after: R2 stmt `else` block emitted inside `withMatched` → KILLED ("keeps the extraction" + "every row agrees with Node"); R10 `finally` delete removed → KILLED (same two); R14 `matchedConditional` `else` arm inside `withMatched` → KILLED (same two); R16 `finally` re-sets the entry instead of deleting it → KILLED (same two). Survivors: none. The new pin and the Node probe kill each independently of the other's assertions (both fail on every mutation).
- §9.4 cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0; `node scripts/check-lean-axioms.mjs TsLeanProofs` → clean; `npx vitest run tests/vitest-projects.test.ts` → 7 passed.
- §9.5 rebased onto `main` `5dbeb987f` (3 new commits, plan-only). R4: `gen-corpus-lean.mjs --check` → 148 files byte-identical; `pnpm ts-lean verify --gate --report … --digest …` → exit 0, verdict pass, 775/775 PROVEN, TSL-C3 68.13 %, no file changed; digest claims part vs `main` → identical (the implementer's report-only changes stand: JsonDepthGuard line numbers, kernel replay 2235, the `lengthOf` deps edge filed as T-P2-157).
- Pre-merge gate: `npx vitest run packages/translate` → exit 0, 183 files, 3216 passed; `npx vitest run packages/cli` → exit 0, 35 files, 885 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 78-lean-determinism, 79-source-maps → each exit 0 (one at a time).
- Hub `packages/translate/src/expr.ts`: clean — `git merge-tree --write-tree --name-only tsl/T-P2-143-record-map-reads HEAD` → exit 0, no conflicted path.
- `pnpm check` exits 0: left to the merge train (§9.1). baseline-only: n/a (no full run by the reviewer).
- Load: 1-min 23-43 (`cat /proc/loadavg`, last 48.36); no re-runs needed.
- Verdict: approved (train)
- train: ready

### 2026-12-16T01:05Z · wf77-train-5 · review → done
- Train wf77-train-5 (§9.1): carried T-P0-76 alone. Stacked on `main` `1541df812` (cherry-pick, clean); R4 on the top of the stack: `gen-corpus-lean.mjs` → 148 files, no change; `pnpm ts-lean verify --gate --report … --digest …` → exit 0, verdict pass, 775/775 PROVEN, TSL-C3 68.13 %, no file changed (no regeneration commit).
- Full gate on that top (detached, `pnpm check`, started at 1-min load 20.82): exit 1; vitest 16655 tests, 3 KNOWN-FAILURE (evaluate-decision.differential, baseline) and 1 unexpected: `tests/mutation-runner.test.ts > … > jobProblem and parseJobs` ("the committed spool of this repository is a valid, empty spool": `.plan/mutation-jobs.json` holds 10 jobs). Not the train's (§11 rule 10): re-run alone, it fails the same way on `main` `1541df812` alone (T-P0-76 touches neither the test nor the spool; load 1-min 22.40); it passes on `main` `ac3b16720` (T-P4-27 landed during the gate). test-time-budget (step 68): 13420 tests judged, 0 over budget, OK. Every other step ok.
- Main moved during the gate (`1541df812` → `ac3b16720`, T-P4-27: `scripts/mutation-runner.mjs`, `tests/mutation-runner.test.ts`, plan files; no package the train touches): §9 step 3 rule applied — restacked on `ac3b16720` (clean), re-ran `npx vitest run tests/mutation-runner.test.ts` → 97 passed and `node scripts/check-plan.mjs` → 0 on the restacked top (load 1-min 27.47).
- full gate: train wf77-train-5, pnpm check exit 1 baseline-only (3 KNOWN-FAILURE evaluate-decision.differential + mutation-runner spool test reproducing on main alone, fixed on main by T-P4-27; green after restack on ac3b16720)
