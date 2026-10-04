---
id: T-FLOW-09
title: "The SMT encoder checks sort agreement at every flow site"
phase: FLOW
lane: smt
status: done
owner: claude-impl-flow09
claimed_at: 2026-10-04T13:03Z
size: M
priority: critical-path
depends_on: [T-FLOW-03, T-VAL-04, T-PS-17]
human_gate: null
touches:
  - "packages/smt/src/encode.ts"
  - "packages/smt/test/encode-flows.test.ts"
  - "packages/smt/test/early-return.test.ts"
  - "packages/smt/test/plan.test.ts"
  - "packages/smt/test/replay-inputs.test.ts"
  - "packages/smt/test/review-soundness.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02, D-10]
findings: [C01.1]
fulfils: []
relates: []
---

# T-FLOW-09 — The SMT encoder checks sort agreement at every flow site

## Goal
`smt/src/encode.ts` reads `programFlows`. A site whose value sort differs from its target sort is reported unsupported instead of being checked only at `let`, `assign` and `return`, and a test at the encoder's interface covers every rule.

## Why
The SMT encoder is the third consumer of flow positions, and it keeps its own list (part of C01.1). It checks sort agreement only at:
- `let` (`encode.ts:520-523`, "initializer sort … differs");
- `assign` to a whole local (`:538-541`);
- `return` (`:553-556`).

It also has two expression-level checks: `cond` arms (~1080, "conditional expression with branches of different or unencoded types") and `assumeCast` (~1088).

Several flows are not checked at all:
- a record slot (`object` field);
- an array item;
- a logic operand;
- a same-program call argument;
- a lambda result;
- a thrown value.

Where such a sort mismatch goes unnoticed, the encoder builds a term of one sort where another is declared. That is either a Z3 sort error (a lost verdict) or, worse, a sound-looking query over the wrong value set, and so a false BOUNDED (ADR-EL-015). This task makes the encoder check agreement at every site of the one enumeration.

## Findings addressed
- **C01.1** (part): the SMT encoder's hand list of sort-checked positions is replaced by `programFlows` sites.

## Decision
- **D-02 Decision 3 / "Consumers":** "The SMT encoder checks sort agreement at every site instead of at `let`, `assign` and `return` only."
- **D-02 FLOW-09 row:** the ad hoc sort checks at `encode.ts` `let`, `assign` and `return` are deleted; tests go at the encoder's interface for each rule.
- **D-10 §8:** the `smt/src/encode.ts` order is T-PS-17 → VAL-04 → **FLOW-09** → BLT-07 → RUN-05. Spec 010 is not in this task's order, so this task changes no normative spec text; unsupported details are informative.

## Read first
- `packages/smt/src/encode.ts`:
  - `encodeFunction` (296–305) and `Encoder.run` (331–370);
  - `sortOf`/`sortFor` (151–190);
  - `reportUnsupported` (~446);
  - `exec` for `let`, `assign` and `return` (512–560);
  - the `cond` and `assumeCast` cases in `expr` (~1075–1095);
  - how `unsupported` turns into `(assert bound-exceeded)` (l. 359), so that an unsupported function never yields BOUNDED.
- `packages/tsir/src/flows.ts` (T-FLOW-03): `functionFlows`, `ProgramFlowContext`, `NO_LIBRARY_FACTS`, `FlowSite.rule`/`path`/`checkOnly`.
- `packages/smt/test/encode.test.ts` and `review-soundness.test.ts`: the existing assertion style on `unsupported` and on scripts.
- The in-flight `.plan` task T-PS-17 touches `smt/src/{encode,reify,solve}.ts` and `smt/test/**`. This task depends on it; re-read the merged file.

## Deliverables
- **`packages/smt/src/encode.ts`:**
  - `Encoder.run` computes `functionFlows(fn, context, NO_LIBRARY_FACTS)`. The context is built from the module: a `typeTable` over `tsir.types`, and signatures of the module's functions by id.
  - Before the body is executed, `checkFlowSorts(flows)` runs. For every site with a defined sort on both sides, `sortOf(site.value.type) !== sortOf(site.to)` reports `flow ${site.rule} at ${site.path}: value sort ${a} differs from ${b}`.
  - A site whose value or target type is outside the encoded subset (`sortOf` → `undefined`) is left to the existing "outside the encoded subset" handling where the value is used, and is not double-reported.
  - **Deleted:** the sort-difference checks at `let` (keep `define`/`env` handling), at local `assign` (keep the heap-mutation refusal for field and index places) and at `return` (keep the `result` assertion and the "outside the encoded subset" report).
  - The `cond` arms and `assumeCast` checks are replaced by their sites (`self`, and `castTo` with `checkOnly`), keeping only the "unencoded" (`s === ""`) guard at the expression, which is not a flow property.
- **`packages/smt/test/encode-flows.test.ts`** (new): one test per `FlowRule` at the encoder's interface (`encodeFunction` on a synthetic module). A mismatched sort at that site appears in `EncodeResult.unsupported` with its rule and path, and the matched control does not. It also includes an end-to-end guard: a function whose only defect is a mismatched record slot or array item (previously unchecked) yields `unsupported` non-empty, and so the script asserts `bound-exceeded`, which means no BOUNDED verdict.

## Interface
```ts
// packages/smt/src/encode.ts: no external interface change
export function encodeFunction(tsir: TsirModule, fnName: string, depth: number, specs?: EncodeSpecs): EncodeResult
// behaviour: EncodeResult.unsupported gains "flow <rule> at <path>: value sort <a> differs from <b>" entries;
// the three statement-level sort messages disappear (their cases are now flow entries).
```

## Instructions
1. **Check prerequisites.** Check that T-FLOW-03, T-VAL-04 and T-PS-17 are `done`, and re-read `encode.ts` as merged.
2. **Record the red state on `main`.** Write `encode-flows.test.ts` first. Its per-rule mismatch cases must fail for the rules the encoder does not check today: `slot`, `element`, `parameter`, `result` from a lambda, `thrown`, and `self` on `logic` operands. Record the failing list in the handoff.
3. **Implement `checkFlowSorts`**, then delete the ad hoc statement checks one at a time. After each deletion, run `pnpm vitest run packages/smt`. The existing tests that asserted the old message texts are updated to the new flow message, since that is the same property.
4. **Keep existing behaviour.**
   - The heap-mutation refusal for field and index `assign` places stays: the value-sorted model still cannot follow aliases.
   - Under that refusal, the flow check for an `assign` to a field or index place is informational: the function is already unsupported.
5. **Run the bench and analyze tests** that exercise real corpus functions (`pnpm vitest run packages/cli/test/analyze.test.ts`). Every verdict must be unchanged, or become `unsupported` where a mismatched sort was previously encoded. List any such function in the handoff with the site.
6. Run `pnpm check`.

## Tests replaced (deleted / moved)
- **New at the interface:** `packages/smt/test/encode-flows.test.ts` (per rule; mismatch versus control; the no-BOUNDED end-to-end case).
- **Deleted (waste):** assertions in `encode.test.ts` that pinned the three old statement-level message strings. They are replaced by the flow messages in the new file; list them in the handoff.
- **Kept unchanged (regression guards):**
  - `review-soundness.test.ts`;
  - `early-return.test.ts`;
  - `precision.test.ts`;
  - `check-isolation.test.ts`;
  - `packages/cli/test/analyze.test.ts` verdicts, except those justified to become unsupported.

## Acceptance criteria
- [x] Red recorded — the handoff lists the per-rule cases that failed on `main`
- [x] Every rule checked — `pnpm vitest run packages/smt/test/encode-flows.test.ts` → all pass
- [x] Old checks gone — `rg -n "initializer sort|assignment changes the sort|return value sort" packages/smt/src` → no match
- [x] No verdict regression — `pnpm vitest run packages/smt packages/cli/test/analyze.test.ts` → all pass; any verdict that became `unsupported` is listed with its site
- [x] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0

## Pitfalls
- **Double reporting.** A value outside the subset (`sortOf` undefined) is already reported where it is used. Checking its site again would duplicate entries, and some tests count them.
- **Library calls stay opaque in SMT.** Use `NO_LIBRARY_FACTS`: the encoder models a few library calls itself (`ROUNDING`, …) and treats the rest as unsupported. Library `parameter` sites are therefore opaque, and T-BLT-07 later switches the encoder to emit by form.
- **`result` for the spec binding.** `__result` and `RESULT_BINDINGS` are specs, not flows. Do not treat an `ensures` expression as a function body. T-RUN-05 owns the `__result` contract.
- **Soundness direction.** A new unsupported entry only moves a verdict from BOUNDED to "unsupported", never the other way. If any verdict becomes stronger, stop: that is a bug.

## Out of scope
- The spec 010 text (verdict ladder): T-RUN-03 and T-CLAIM-03 (D-10 §8).
- Emitting library calls by form in SMT: T-BLT-07.
- The encoder–replay wire contract (`__result`, parameter binding by id): T-RUN-05.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T15:45Z · claude-impl-flow09 · in-progress → review
- Did:
  - `packages/smt/src/encode.ts`: `Encoder.checkFlowSorts(fn)` runs before the body. It calls `functionFlows(fn, context, NO_LIBRARY_FACTS)`; the context is built from the module (`typeTable` over the module, signatures of its functions and `fn`-typed constants by id, variant tags). For every site with a sort on both sides, `sortOf(site.value.type) !== sortOf(site.to)` reports `flow <rule> at <path>: value sort <a> differs from <b>`.
  - Second half of the same check (my addition, not in the Deliverables): `expr()` compares the sort of the term it actually built with the sort of every site its value lands at. It reports the same entry, deduplicated by `rule@path`. This closes the case where a node's declared `type` disagrees with its encoded term (the fixtures did exactly that); checking only the declared types would have let such a term reach `(= result …)` ill-sorted.
  - If `functionFlows` throws (an internal error on a body it cannot type, or a node shared by two positions with different targets) the function is `unsupported` with "flow enumeration failed: …" and so asserts `bound-exceeded`: never a silently unchecked body.
  - Deleted: the sort-difference checks at `let` ("initializer sort … differs"), at local `assign` ("assignment changes the sort") and at `return` ("return value sort … differs"); the `return` branch now builds the `result` equation only when the sorts agree. The `cond` arm check and the `assumeCast` sort check are replaced by their `self`/`castTo` sites. What stays at those two expressions is not a flow property: a branch or operand outside the encoded subset (`s === ""`) and, because no `ite`/cast term exists for them, two arm sorts under a conditional whose own type has no sort ("conditional expression with branches of different sorts and a type outside the encoded subset"), and a cast whose target type has no sort ("type assertion outside the encoded subset"). Without these two guards a change from the old checks would move a case from unsupported to silently OPAQUE. The `logic` operand-sort guard (needed for the `ite` term) and merge-time sort guard are untouched.
  - `packages/smt/test/encode-flows.test.ts` (new, 22 tests): one mismatch/control pair per `FlowRule` (all 9, checked against `FLOW_RULES`), plus logic operands (`l`/`r`, `and`/`or`), lambda result, nested slot+element, unsorted sites not reported, term-sort check, two sites of one rule, the well-sorted `result` script, enumeration failure, the two kept guards, and the end-to-end guard (a function whose only defect is a mismatched record slot or array item, ensures `__result === 1`: `unsupported` non-empty, script asserts `bound-exceeded`, `solveQueries` never returns `bounded`; the matched `let` control IS `bounded`).
  - Fixture corrections (replace, don't layer) in `early-return`, `replay-inputs`, `review-soundness` and `plan` tests: their `op()`/`numOp()` helpers typed every arithmetic node `bool` (or had no `type` at all), so a returned `x % b` was a `bool` flowing into a `num` result. The new check rightly reported them. The helpers now type comparison ops `bool` and the rest `num`; the `plan.test.ts` fixtures gained `type` (they were built without ExprMeta). No assertion changed.
  - Task graph: `touches` gained those four test files; that made T-RUN-01 / T-RUN-02 overlap them (V8), so T-RUN-01 now `depends_on` T-FLOW-09 (T-RUN-02 follows through T-RUN-01). Filed T-FLOW-14 (below) and ordered it before T-BLT-07 and under T-FLOW-EXIT.
- Red (on `main`'s `encode.ts`, new test file against it): 15 of 18 tests failed at the time (the 3 passing were the FLOW_RULES-coverage check, the "no sort on either side" case and the controls that report nothing). Every rule's mismatch case failed. In the OLD encoder only `declared`, `place`, `result`, `self` (cond arms) and `castTo` (as the cast message) produced any sort entry; `slot`, `element`, `parameter`, `thrown` and a lambda `result` produced no sort entry at all (their expressions were separately unsupported as "object literal", "call", "lambda", "throw statement", which is why no BOUNDED slipped through, but only by that accident). `self` on logic operands had only the old whole-expression message.
- Mutation testing (each mutant applied to `encode.ts`, `encode-flows.test.ts` re-run, then restored): disable all reports (16 fail), no up-front check (6), no term-sort check in `expr` (1), skip `checkOnly` sites (1), skip rule slot (3) / element (3) / parameter (1) / thrown (1) / self (2) / result (4) / declared+place (4), dedupe by rule only (1), report sites with no target sort (1), swallow the enumeration failure (1), build the `result` equation on a sort mismatch (1), cond guard silent (1), cast guard dropped (1). 3 initial survivors (dedupe key, enumeration failure, return equation) got tests and were killed.
- Acceptance:
  - Red recorded: see above.
  - `pnpm vitest run packages/smt/test/encode-flows.test.ts` → 22 passed.
  - `rg -n -e "initializer sort|assignment changes the sort|return value sort" packages/smt/src` → no match (exit 1).
  - `pnpm vitest run packages/smt packages/cli/test/analyze.test.ts` → 15 files, 196 passed; also `packages/cli/test/smt-differential.test.ts` → 99 passed. No verdict changed; no corpus function became unsupported (no SMT bench or analyze report is checked in; none changed).
  - `pnpm check` in the worktree (log: scratchpad `flow09-check.log`) → exit 1 with ONLY the known baseline failure (`tests/differential/evaluate-decision.differential.test.ts`, 3 tests, environment: ../qadi has effect@4.0.0); 6468 passed. check-plan, typecheck and all legacy steps passed up to the vitest stage. The later `scripts/check-steps/{49..82}` modules, run individually (they follow the vitest stage and so did not run): all 20 GREEN, including 60-typecheck-packages, 72-tsir-goldens, 74-corpus-lean, 77-regeneration, 80-drt-pr, 80-lake-oracle.
  - `node scripts/check-plan.mjs` → 280 tasks valid. `node .tasks/tracker.mjs` exits 0 once TRACKER is regenerated on `main` (`--write`); the branch's TRACKER is deliberately not edited (PROTOCOL §2), so it reports stale until the merger regenerates it.
- Evidence: branch `tsl/T-FLOW-09-smt-flow-sites`; no generated artifact changed (no TSIR goldens, Lean corpus, digest touched).
- Deviations:
  - The term-sort check in `expr()` and the "enumeration failed" report are additions beyond the Deliverables (soundness: the declared type is not proof of the encoded sort; an unenumerable body must not be unchecked).
  - Two expression guards kept (cond arms under a sortless type, cast to a sortless type) beyond "keep only the `s === ""` guard", because dropping them would turn "unsupported" into a silent OPAQUE: strictly weaker than before.
  - The context builder is duplicated in the encoder (as the Deliverables instruct; `flows.ts` is held by T-FLOW-12): filed T-FLOW-14 to export one builder.
  - Four existing test files were edited (fixture typing only) and listed in `touches`; T-RUN-01 gained `depends_on: T-FLOW-09` for the V8 overlap.
  - Static check ranges over the whole body including code after a `return`, which the old statement checks never lowered. Only moves toward unsupported.
- Open: T-FLOW-14 (one `programFlowContext` exported from tsir; encoder uses it). Sites of `libCall`/`extCall` arguments are opaque (`NO_LIBRARY_FACTS`) until T-BLT-07. A shared TSIR node reached at two positions with different targets makes `functionFlows` throw: the encoder reports it unsupported (tested); TSIR from `load.ts` is a tree so it does not arise in production.
- Next: reviewer regenerates `.tasks/TRACKER.md` on `main` at merge (new T-FLOW-14, T-RUN-01/T-BLT-07/T-FLOW-EXIT edges, status). BLT-07 should switch `NO_LIBRARY_FACTS` for the catalogue facts and rely on `checkFlowSorts` for `parameter` sites.

### 2026-10-04T16:35Z · claude-rev-flow09 · review → done
- Verdict: APPROVED. Independent review; no code changes requested.
- Red on main: restored `df5a2da8:encode.ts` under the new test file → 18 of 22 failed (all 9 rules' mismatch cases, lambda result, logic operands, term-sort, enumeration failure, end-to-end no-BOUNDED, old statement checks); the 4 passing are controls and the FLOW_RULES coverage check.
- Own mutation set against `encode.ts` (each run over `packages/smt`): drop rule slot (3 killed) / element (3) / thrown (1) / castTo (1) / self (2) / parameter (1) / declared (3) / place (1) / result (5) / lambda result (1); skip `checkOnly` (1); skip term-sort check in `expr` (1); skip dedupe (9); ignore enumeration failure (1); weaken the `return` equation guard (1); silence the cond guard (1); disable the type check (85). All killed. Two survivors, non-blocking: the term-sort check restricted to the first or only the last site of a multi-site value (`assumeCast.arg` is the only such value; its mismatch still surfaces through the type check and the OPAQUE return). A test with a cast operand whose term sort lies would close it.
- No verdict regression: `ts-lean analyze --bench` old vs new `encode.ts` → byte-identical reports (96 functions unknown, 4 bench bugs confirmed). Wider probe: `encodeFunction` old vs new over every function of fixtures/tsconfig.json (96) and the three generality projects (4) → 93 identical scripts and unsupported lists; 7 differ only in unsupported text, all already unsupported before (6 only reword "conditional expression with an unencoded branch"; `withStoredReceipt` gains `flow element at …items[1]: RecordPaymentIdReceipt differs from PaymentRecord`, a real variant-vs-union sort mismatch). No function went from supported to unsupported.
- Fixture typing fixes: diff of the four test files has no changed `expect`/assertion line; only `op()`/`numOp()`/`cond` typing. Real lowering types arithmetic from the checker (`lower/expr.ts` 780-812), and the corpus probe shows no spurious flow entries from real TSIR, so no front-end mis-typing is hidden.
- Acceptance re-run on the final rebase (main 9e6ed830, which includes T-FLOW-04 and T-CHK-03): `pnpm vitest run packages/smt packages/tsir packages/cli/test/analyze.test.ts` → 31 files, 1751 passed; earlier `packages/smt` + analyze + `smt-differential.test.ts` → 295 passed; `rg` for the old messages → no match; `pnpm typecheck:packages` → exit 0; `node scripts/check-plan.mjs` → valid; `pnpm check` (rebased onto 16869ec7 + CHK-03) → only the baseline `evaluate-decision.differential.test.ts` (3 tests) fails, 6483 passed; all `scripts/check-steps/49..82` run individually → exit 0. The later rebase onto 9e6ed830 touched front/tsir/spec/plan files, none in `smt`; smt + tsir tests and typecheck re-run green.
- V8: no other open task touches `smt/src/encode.ts` or the four test files outside the BLT-07 → BLT-08 / RUN-05 and RUN-01 → RUN-02 chains, all after T-FLOW-09.
- ID COLLISION handled: T-FLOW-04 merged first and filed its own T-FLOW-13 (stale list pointer). This task's filed task is renumbered T-FLOW-14 (file, id, title, T-FLOW-09 handoff references, T-BLT-07 depends_on, T-FLOW-EXIT depends_on now lists T-FLOW-13 and T-FLOW-14).
- Open: T-FLOW-14 (single `programFlowContext`). Deviations accepted: term-sort check, enumeration failure = unsupported, two kept non-flow guards, static check over dead code (all only move toward unsupported).
