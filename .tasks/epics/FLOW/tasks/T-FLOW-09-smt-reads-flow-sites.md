---
id: T-FLOW-09
title: "The SMT encoder checks sort agreement at every flow site"
phase: FLOW
lane: smt
status: in-progress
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
- [ ] Red recorded — the handoff lists the per-rule cases that failed on `main`
- [ ] Every rule checked — `pnpm vitest run packages/smt/test/encode-flows.test.ts` → all pass
- [ ] Old checks gone — `rg -n "initializer sort|assignment changes the sort|return value sort" packages/smt/src` → no match
- [ ] No verdict regression — `pnpm vitest run packages/smt packages/cli/test/analyze.test.ts` → all pass; any verdict that became `unsupported` is listed with its site
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0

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
