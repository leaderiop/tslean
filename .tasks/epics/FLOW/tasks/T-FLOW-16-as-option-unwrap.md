---
id: T-FLOW-16
title: "Lower `x as T` from an option to its payload with the same total semantics as `x!` (model failure on none), instead of refusing it"
phase: FLOW
lane: translate
status: review
owner: impl-FLOW-16
claimed_at: 2026-10-08T11:33:09Z
size: M
priority: normal
depends_on: [T-FLOW-05, T-FLOW-06, T-OUT-08, T-FLOW-19]
human_gate: null
touches:
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/convert.test.ts"
  - "packages/translate/test/flow-conversions.test.ts"
  - "packages/translate/test/cast-option-unwrap.test.ts"
  - "packages/translate/test/fixtures/cast-option-unwrap/**"
  - "packages/translate/test/fixtures/flow-conversions/input.ts"
  - "packages/translate/test/fixtures/flow-conversions/unchecked/input.ts"
  - "packages/cli/test/cast-assumption-report.test.ts"
  - "vitest.config.ts"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-225
decision: [D-02]
findings: [C01.12]
fulfils: []
relates: [T-FLOW-05, T-FLOW-04, T-BLT-13, T-BLT-15, T-CLAIM-02]
---

# T-FLOW-16 — Lower `x as T` from an option to its payload like `x!`

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-FLOW-05 review (`[claude-filer8]`). T-FLOW-05's task file and branch are not touched (it is mid-fix); this task is ordered after it (V8: `convert.ts`, `expr.ts`). Normal priority: the shape is refused today with a located code (sound); this task turns a common refusal into a lowering.

## Goal
`xs[i] as number`, `m.get(k) as V`, `r as Rule` for `r: Rule | undefined`, and `(x as NonNullable<T>)` convert: the cast from `Option T` to `T` emits the same total unwrap as the non-null assertion (T-FLOW-05, C01.10: `.getDM (TsLean.failModel TsLean.ModelError.unsupported)`), so `none` is a model failure and the value otherwise is the payload. The result builds under `lake env lean` and agrees with Node on every input where the cast is in fact valid (the value is defined), and fails as a model failure where Node's value would be `undefined`. The cast keeps its recorded ASSUMED cast assumption id. Casts that are not an option-to-payload unwrap keep their current outcome (listed in the sweep, none changes silently).

## Why
- Before T-FLOW-05, `xs[i] as number` emitted ill-typed Lean (the `Option JsNum` was left where a `JsNum` is required). T-FLOW-05's conversion point refuses it (**TSL-E512**, located) because its `assumeCast` case converts only the non-null unwrap under an ASSUMED `nonNull` id; a general `as` between `Option T` and `T` has no conversion. That is sound but refuses a very common TypeScript idiom (`const v = xs[i] as number`, `map.get(k) as V`, `JSON`-free narrowing by assertion).
- The two assertions are the same construct in the model: spec 016 lists `AsExpression` as `modelled` ("`assumeCast` with a recorded cast assumption") and `NonNullExpression` as `modelled` ("`assumeCast` with a recorded nonNull assumption"). T-FLOW-05 decided the behaviour of `x!` on `none` is a total model failure "already specified" (no CCR). Whether the same sentence already covers `as` is a normative question this task settles, below.
- Not a duplicate: T-FLOW-05 owns `!` and refuses `as`; T-BLT-15 (nested option) and T-BLT-13 (bracket index) are index-read semantics; no open task lowers the `as` unwrap (`rg -n "as number|assumeCast" .tasks/epics/*/tasks`, checked at filing: T-FLOW-05 only).

## Findings addressed
- **C01.12** (new, `.tasks/FINDINGS.md`): closed in full by Deliverables 1 to 4.

## Decision
- **D-02 (one conversion point):** the unwrap is a `convert.ts` case selected by the (from, to) types of the `assumeCast`, applied once by `emitExpr`'s `targetOf`. No second site.
- **Spec question (settled in this task, recorded in the handoff; a CCR iff normative text changes):** is `x as T` with `x: Option T` an *assumed cast* with the same observable semantics as `x!` (value if defined, model failure on none), or does the model refuse it (TypeScript's `as` is unsound by design: `undefined as number` is accepted at runtime and yields `undefined`, Node continues with it)? The default proposal is the first: the front already records an ASSUMED cast id, the claim level of any property depending on it is `ASSUMED` (never `PROVEN`/`TESTED` over the cast), and a model failure on `none` is the same conservative reading as for `!`. Check `spec/components/016-construct-coverage.md` rows `AsExpression` / `NonNullExpression` / `TypeAssertionExpression` and EL-COMP-005's cast-assumption text. If a normative sentence is added (for example "an `as` from an option to its payload is total with `ModelError.unsupported` on none, like `!`"), reserve the next free `CCR-EL-NNN` in the claim commit (PROTOCOL §8) and cite it outside `spec/README.md`; if the existing rows already cover it, record "no CCR" with the quoted sentence.

## Read first
- `packages/translate/src/convert.ts` (T-FLOW-05): the `assumeCast` non-null case, `NARROW_FAIL`, `missingOnWidening`, and where TSL-E512 is raised for a (from, to) pair with no conversion.
- `packages/translate/src/expr.ts` `case "assumeCast"` and `emitIndex` (the `idxNonNull` probes of T-FLOW-05).
- `packages/front/src/lower/expr.ts` `lowerAs`/`lowerNonNull` (what `from`, `to` and the assumption id of an `assumeCast` carry for `as`), and the assumption kinds (`cast`, `nonNull`) in spec 005 / `packages/tsir`.
- `spec/components/016-construct-coverage.md` (`AsExpression`, `NonNullExpression`, `TypeAssertionExpression`), spec 008 `TSL-E512` row (added by T-FLOW-05).
- `packages/translate/test/flow-conversions.test.ts` (T-FLOW-05, `done` before this task is claimed; V8 holds the order): the `qNonNull`, `idxNonNull*` probes and the `as` refusal row(s) this task changes the outcome of. The refusal row is re-pointed here (listed in the handoff); the other rows stay unchanged.

## Deliverables
1. **Spec decision** (above) recorded; CCR reserved at claim only if normative text changes.
2. **`convert.ts` / `expr.ts`:** the `assumeCast` case converts `Option T -> T` under a **cast** assumption id exactly like the `nonNull` one (same emission, comment keeps the cast id), through the one conversion point. Also covered (each a row): `Option Rule -> Rule` (record), `Option (Array T) -> Array T`, a cast over an index read (`xs[i] as number`, so the index-read option is the operand), over `Map#get`, and an `as` whose `to` is `NonNullable<…>`. A cast where `to` is itself an option (`x as number | undefined`) is a plain widening/identity: unchanged.
3. **Sweep of `as` shapes with a recorded outcome** (table in the handoff and rows in `cast-option-unwrap.test.ts`): option->payload (converts), payload->option (flow, unchanged), same type (identity), `as unknown as T` (refused as today, TSL-E101/E100 family), variant narrowing `u as Circle` (record the outcome; unchanged unless it is one line of the same conversion), `as const` (unchanged), array/element casts `xs as number[]` (unchanged), `as any`. No outcome changes except option->payload; each unchanged row pins its current code.
4. **Claim-level pin:** the report for a function using the cast lists the ASSUMED cast assumption (id and span) and its claim level is not above `ASSUMED`/`TESTED` for properties that depend on the value; asserted against the real `ts-lean verify`/report path through the existing assumption-register test pattern (`packages/front/test/assumption-lint.test.ts`, `packages/cli/test/verify.test.ts`), not re-implemented.
5. **Tests** (`cast-option-unwrap.test.ts` + fixtures, Node vs Lean): `okAt = (xs: number[], i: number) => xs[i] as number` (in range: agrees; out of range: Lean fails as a model failure, Node returns `undefined`, recorded as the documented, intended divergence class "assumed cast violated"), `getOr = (m: Map<string, number>, k: string) => (m.get(k) as number) + 1`, `recField = (r: Rule | undefined) => (r as Rule).condition`, `idx = (a: number[], xs: number[]) => a[xs[0] as number]` (no `Option` in the index), `nn = (x: number | undefined) => (x as NonNullable<typeof x>)`, plus the pre-change control (the E512 refusal on `main` after T-FLOW-05).

## Interface
```ts
// packages/translate/src/convert.ts (module-internal)
// conversion(assumeCast{ from: Option T, to: T, assumption: cast|nonNull }) => `<operand>.getDM (TsLean.failModel TsLean.ModelError.unsupported)`
// Invariant: x! and x as T (Option T -> T) emit the same unwrap; the assumption id is kept as a comment.
```

## Instructions
1. After T-FLOW-05 and T-OUT-08 are `done`: rebase on `main`; reproduce the refusal (`xs[i] as number` -> TSL-E512) and record it.
2. Settle the spec question (Decision). Write `cast-option-unwrap.test.ts` first; the unwrap rows must fail (refused) before the change.
3. Implement in the existing conversion point; run the new test, `convert.test.ts`, `flow-conversions.test.ts`, `pnpm exec vitest run packages/translate packages/front/test/assumption-lint.test.ts`.
4. `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check` (expected unchanged unless a corpus function has an `as` unwrap: list any), DRT `pr` (0 divergences), then `pnpm check` once.

## Tests replaced (deleted / moved)
- **New at the interface:** `cast-option-unwrap.test.ts`, new `convert.test.ts` rows.
- **Deleted:** none. A row that pins the TSL-E512 refusal of `as number` is rewritten to the converting outcome and listed in the handoff.
- **Kept unchanged (regression guards):** `flow-conversions.test.ts` rows other than the one above, the `x!` probes, corpus freshness.

## Acceptance criteria
- [x] `xs[i] as number` converts and agrees with Node for defined values: `pnpm exec vitest run packages/translate/test/cast-option-unwrap.test.ts` passes; on `main` it is refused TSL-E512 (control recorded).
- [x] On `none`, Lean fails as a model failure (asserted); the divergence class (Node continues with `undefined`) is documented in the test and the handoff.
- [x] Spec question settled and recorded (quoted sentence, or `CCR-EL-NNN` with the spec row changed and cited outside `spec/README.md`): if a CCR, `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0.
- [x] Mutation proof, recorded KILLED/SURVIVED: (M1) restore the E512 refusal for `cast` assumptions -> KILLED by the unwrap rows; (M2) emit the operand without the unwrap (comment only, as before T-FLOW-05) -> KILLED by Lean elaboration of `idx`; (M3) unwrap with a default (`getD 0`) instead of the model failure -> KILLED by the none row; (M4) apply the unwrap to a non-option cast -> KILLED by the sweep's unchanged rows.
- [x] Sweep table (Deliverable 3) in the handoff; every unchanged row's code asserted.
- [x] The cast assumption is listed ASSUMED in the report (Deliverable 4).
- [x] Corpus and TSIR goldens: `--check` byte-identical, or each change justified; DRT `pr` 0 divergences.
- [x] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

## Pitfalls
- **A second conversion site.** Do not special-case `as` in `emitExpr`; the unwrap is one `convert.ts` case keyed by (from, to), shared with `!` (the T-FLOW-07 guard counts conversion sites).
- **Unsoundness by default value.** `getD` hides the violated assumption; the model failure is the whole point (it is what makes the ASSUMED cast checkable by DRT).
- **Variant narrowing is not an option unwrap.** `u as Circle` projects a union arm; do not route it through the unwrap. Record its outcome only.
- **Nested option.** `(W | undefined)[]` reads are `Option (Option W)` (T-BLT-15 refuses them before they reach Lean); the cast over such a read inherits that refusal.

## Out of scope
- `x!` and the conversion point itself (T-FLOW-05); library callbacks (T-FLOW-06); emission throws (T-OUT-08).
- Making `as` between unrelated types sound (a refusal stays a refusal).
- Anything in `../qadi`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-08T14:40Z · impl-FLOW-16 · in-progress → review
- Did: `x as T` over an option (`xs[i] as number`, `m.get(k) as V`, `r as Rule` for `r: Rule | undefined`, `x as NonNullable<typeof x>`, an optional array, a `null` option) now lowers to the same total unwrap as `x!` instead of being refused TSL-E512. One conversion point (D-02): `emitExpr`'s `ConversionOverride`/`ConversionSite` field `nonNull` is renamed `assumed` and `expr.ts#assumeCast` passes the operand's assumption id for EVERY `assumeCast` (`a:nonNull.N` and `a:cast.N`); `convert.ts#conversion` unwraps `Option T -> T` (then converts the payload) whenever `site.assumed` is set. No second site, no `emitExpr` special case; the cast keeps its recorded cast id as the `-- assumeCast a:cast.N` comment. Files: `packages/translate/src/{convert,expr}.ts`; tests `packages/translate/test/cast-option-unwrap.test.ts` (+ fixtures `fixtures/cast-option-unwrap/**`), `convert.test.ts` (unwrap block now `describe.each` over `x!` and `x as T`, the E512 `as` row removed, a bare-flow control), `flow-conversions.test.ts` (+ both fixtures: `castOption` refusal test replaced by converting rows, `castPlain`/`castKept` unchecked-mode rows), `packages/cli/test/cast-assumption-report.test.ts` (claim-level pin, Deliverable 4); `vitest.config.ts` (two SPAWNING_TESTS lines); spec 008 rev 1.38, 016 rev 1.5, README rev 1.225.
- Spec decision (Deliverable 1): NORMATIVE TEXT CHANGES, so a CCR: **CCR-EL-225** (reserved in the claim commit). Reason: spec 008's `TSL-E512` paragraph said the unwrap is "of an `assumeCast` whose assumption is `nonNull`" and its example column listed "an `assumeCast` (`as`) from `T | undefined` to `T` (only the non-null assertion `x!` unwraps)" as a refusal; spec 016's rows (`AsExpression`: "assumeCast with a recorded cast assumption") did not state the semantics. Now: 008 says `x!` and `x as T` are one construct taking the same total unwrap (model failure on none), the example is removed; 016 `AsExpression` row states the payload-or-model-failure semantics and the ASSUMED cast. The divergence class is "assumed cast violated": where the value is `undefined`, Node continues with `undefined` (or throws on its use) and Lean fails as `ModelError.unsupported`. `node spec/scripts/check-registries.mjs && check-links.mjs && check-ccr.mjs` exit 0 (221 registered, 221 cited).
- Control (pre-change, base tree, via `git apply -R` of the src diff): `okAt, cast, nn, castOption` refused `TSL-E512 self at body[0].value.arg: num | undefined -> num has no conversion`; `getOr`: `...args[0].arg`; `idx`: `...index.arg`; `recField`: `...obj.arg: Rule | undefined -> Rule`; `arr`: `num[] | undefined -> num[]`; `recDrop`: `NotedRule | undefined -> NotedRule`. With the change reverted `cast-option-unwrap.test.ts` fails 3 of 5 tests (sweep, Lean probe, same-unwrap), the 2 controls pass. In-test controls: (a) the same `Option -> T` flow with the `assumeCast` removed from `cast`'s TSIR is still refused E512 (the unwrap belongs to the assertion; kills "unwrap everywhere"); (b) a guard asserting `.ok` for the violated `okAt([1], 5)` is rejected by Lean.
- Sweep table (Deliverable 3; asserted in `cast-option-unwrap.test.ts` SWEEP/CONVERTING; Node-vs-Lean for every emitted row):
  | shape | function | outcome |
  |---|---|---|
  | option -> payload, index read | `okAt`, `idx`, `arrElem`, `nested` (`(number\|undefined)[]`), `strCast` | CONVERTS (was E512) |
  | option -> payload, `Map#get` | `getOr`, `retCast`, `lam` (callback result) | CONVERTS |
  | option record -> record; `NonNullable<typeof x>`; optional array; `null` option; optional chain; call arg; local init; conditional arm; double cast | `recField`, `nn`, `arr`, `nullCast`, `chain`, `arg`, `letCast`, `cond`, `dbl` | CONVERTS |
  | option record -> another record declaration (payload rebuilt, drops `note`) | `recDrop` | CONVERTS |
  | option union -> its union | `unionCast` | CONVERTS (emit + Lean elaboration only; no Node row) |
  | payload -> option (`x as number \| undefined`) | `widen` | flow, `some`, unchanged |
  | option -> same option | `keep` | identity, unchanged |
  | same type | `same` | identity, unchanged |
  | cast fills an optional field (`r as NotedRule`, `r as RA` into `Tag`) | `widenFill`, `injectCast` | refused at the front, TSL-E305 (R-Exact, as for `r!`), unchanged |
  | `as unknown as T` | `viaUnknown` | refused TSL-E101, unchanged |
  | `as any` | `toAny` | refused TSL-E100, unchanged |
  | `<number>x` | `angle` | refused TSL-E214, unchanged (see Open, gap 1) |
  | thrown `e as Error` | `thrown` | refused TSL-E116, unchanged |
  | variant narrowing `u as Circle` | `variant` | extracted, translator-refused TSL-E512 `Shape -> ShapeCircle has no conversion`, UNCHANGED (a union-arm projection is not an option unwrap; Pitfall) |
  | `as const` | `literal` | emitted, unchanged |
  | array `xs as number[]` | `arrSame` | emitted, unchanged |
- Node vs real Lean (`lean(...)` probes, 62 `#guard` rows in `cast-option-unwrap.test.ts` + 6 in `flow-conversions.test.ts`): every defined value agrees; every violated cast (index out of range, negative, fractional, empty array, absent map key, `undefined` record/array/`NonNullable`, `null`, string index out of range, holey optional-array element, optional chain on `undefined`) is NOT `.ok` in Lean (model failure), with Node's outcome asserted beside it (`undefined`, `NaN` through arithmetic, `null`, a throw, or a holey result) = the documented divergence class. `x!` and `x as T` bodies are asserted identical modulo the assumption id and the fresh name (`bang` vs `cast`).
- Claim level (Deliverable 4): `cast-assumption-report.test.ts` runs the real `extractProgram` + `leanCorpusTranslation` + `assembleReport`/`validateReport` over a one-file project: the function using the cast is translated (not refused), the register lists `a:cast.N` (kind `cast`, level `ASSUMED`, decl, source line 2), a theorem about the function lists it under `assumptions`, a theorem about a cast-free function does not, and `validateReport` rejects the entry at `PROVEN`/`TESTED` ("level is not ASSUMED") and a theorem naming an unregistered cast. (Same pattern as `verify.test.ts`'s register block; the test is in SPAWNING_TESTS because `verify.ts` reaches the toolchain module, rule (d).)
- Acceptance (real exit codes, final tree): `pnpm exec vitest run packages/translate/test/cast-option-unwrap.test.ts` 0 (5 tests); `convert.test.ts` + `flow-conversions.test.ts` + `cast-assumption-report.test.ts` 0; `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-translate-imports.mjs` 0; `node scripts/check-builtin-ids.mjs` 0; `node scripts/check-plan.mjs` 0 (479 tasks; the two stale-tracker warnings are the branch's, by design); `gen-tsir-goldens --check` 0 (48 byte-identical), `gen-corpus-lean --check` 0 (129 byte-identical), `gen-loop-examples --check` 0, `gen-lean-grids --check` 0, `gen-lean-tokens --check` 0; spec registries/links/ccr 0; **full `pnpm check` exit 0** (run on 7219b34b, code-identical to the final tree) with exactly the 3 KNOWN-FAILURE lines (evaluate-decision differential), 269/270 files, 8961 passed + 3 known failed, step 80 `drt --profile pr`: 86 functions, 16603 cases, divergences 0, flaky 0, harness 0. A first full run failed `tests/vitest-projects.test.ts` rule (d) because `cast-assumption-report.test.ts` reaches `packages/cli/src/lean/toolchain.ts`; fixed by adding it to SPAWNING_TESTS (the 2nd run, killed by me mid-way to add two test rows, and the 3rd, green).
- Tree: base `7f8bd566`+claim `d6048394`; branch tsl/T-FLOW-16-as-option-unwrap, code HEAD `7219b34b` (+ this handoff commit); tree of 7219b34b `5e8b97bd`.
- Baseline-only: yes (3 known evaluate-decision failures; no other).
- Probes (14 mutations, all KILLED, runner re-applies each over `cast-option-unwrap`, `convert`, `flow-conversions`, `cast-assumption-report`): M1 restore the E512 refusal for `cast` ids (cast-option-unwrap + flow-conversions); M2 emit the operand without the unwrap (+ T-FLOW-19 rows); M3 `.getD default` instead of the model failure; M4 unwrap applied to every site, not only assumeCast (the bare-flow control); M5 payload conversion dropped after the unwrap (convert.test); M6 assumption comment dropped; M7 another `ModelError`; M8 unwrap `absent` forgotten (exactness parity, convert.test); M9 unwrap skipped for a record target (convert.test); M10 unwrap gated on `a:nonNull.` ids only (string test); M11 front records `as` as `nonNull` (cast-assumption-report + cast-option-unwrap); M12 `emitIndex` unwraps an already-optional read twice (Lean elaboration); M13 bind without `getDM`; M14 option guard dropped so a non-option source unwraps. Survivors: none. (The `src.k === "option"` and `!isOptionType(to)` guards in `conversion` are defence in depth: `plan` returns first for every pair they would exclude, so M4's variants of them are unreachable, not survivors; M14 is the reachable form.)
- Regenerated artifacts: unchanged. TSIR goldens and the Lean corpus are byte-identical (no corpus function has an option `as` cast; none changes), so the corpus digest cannot move (its inputs are goldens, corpus, proofs, register); the digest generator was not run, `verify.test.ts` (digest equality) is green in the full run. DRT pr: reports not moved (corpus unchanged), 0 divergences in step 80. Census cmp not required: no change under `packages/front` or `packages/tsir`.
- Flakes: none (the full run was at load 14 to 30).
- Evidence: commits 346f80e1 (change, spec, tests), 7b3f75fa (touches), 50effcbb (SPAWNING), 7219b34b (unchecked rows) on tsl/T-FLOW-16-as-option-unwrap; mutation runner output in the report; control outputs above.
- Deviations: (1) `touches` amended (PROTOCOL §6.3): `vitest.config.ts`, `spec/README.md`, `spec/components/008-tsl-diagnostics.md`, `spec/components/016-construct-coverage.md` (the CCR), `packages/translate/test/fixtures/flow-conversions/input.ts` and `.../unchecked/input.ts` (the re-pointed `castOption` fixture and the unchecked rows), `packages/cli/test/cast-assumption-report.test.ts` (Deliverable 4 needs the report path, which lives in the cli package). No other open task lists any of these (V8/V9 raised nothing). (2) Deliverable 2 text says "`ConversionSite.nonNull`" is unchanged by name; it is renamed `assumed` because it now carries either assertion's id (module-internal; one grep of the tree shows no other user). (3) The sweep's `variant` row stays refused E512 (task: record only; Pitfall: not an option unwrap). (4) Deliverable 4 uses `assembleReport` over a really extracted/translated project rather than a `ts-lean verify` subprocess: same assembler the command calls (`reportOf`), no Lean build needed.
- Open: (gap 1) `TypeAssertionExpression` (`<number>x`) is `modelled` in spec 016 ("`assumeCast` (cast assumption recorded)") but `lowerExpr` has no case for it: it is refused TSL-E214 (pinned by `angle` in the sweep). Either lower it through `lowerAsCast` (one case in `packages/front/src/lower/expr.ts`, plus the unchecked `stripValueWrappers` already treats it as a wrapper) or change the 016 row; needs filing (FLOW/front, normal priority). (gap 2) The translator-refused `u as Circle` (variant narrowing) is a very common idiom and is `extracted` by the front and then refused at the translator with E512 `Shape -> ShapeCircle has no conversion`: a union-arm projection (`tsAs_Circle` already exists in the emitted union) with the same total-unwrap semantics would be the natural conversion; needs filing (normal, FLOW translate). (note) T-FLOW-17 (callee option unwrap) and later chain tasks can now rely on `ConversionSite.assumed` as the single selector for assertion unwraps.
- Next: reviewer: rebase on main (touches: `vitest.config.ts` SPAWNING_TESTS lines and the three spec Change History cells are append-style, expect trivial conflicts; keep both CCR rows, README revision 1.225 may need renumbering; CCR-EL-225 itself is reserved in the claim commit); re-run the three generators `--check`, the spec checks, `pnpm check`; merge; regenerate both trackers; remove the worktree `../tsl-T-FLOW-16`.
