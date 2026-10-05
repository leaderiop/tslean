---
id: T-VAL-05
title: "Lean codecs rendered from value forms; thrown values of every encodable type go through them"
phase: VAL
lane: translate
status: claimed
owner: impl-VAL-05
claimed_at: 2026-10-05T07:41Z
size: L
priority: normal
depends_on: [T-VAL-04, T-FLOW-05, T-RUN-01, T-P2-55]
human_gate: null
touches:
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/print.ts"
  - "packages/translate/src/translation.ts"
  - "packages/translate/src/refusal.ts"
  - "packages/translate/test/throw-values.test.ts"
  - "packages/translate/test/oracle.test.ts"
  - "lean/TsLean/Oracle.lean"
  - "lean/TsLeanCorpus/**"
  - ".reports/tsl/census/qadi-e2e.json"
  - "spec/components/009-drt-encoding.md"
  - "spec/components/008-tsl-diagnostics.md"
kpis: [TSL-S3, TSL-C1]
adrs: [ADR-EL-014, ADR-EL-013, ADR-EL-004]
evidence: []
ccr: CCR-EL-200
decision: [D-04, D-10, D-11]
findings: [C04.2, C04.5, C04.6]
fulfils: []
relates: [T-P2-39, T-P4-11]
---

# T-VAL-05 — Lean codecs rendered from value forms; thrown values of every encodable type go through them

## Goal

The translator stops deciding encodability. `oracle.ts` asks `codec.form(ty)` and only **renders** the resulting `ValueForm` into `TsLean.Oracle` combinator terms (`leanCodec(form, at)`).

**Codec placement.** Record and union codecs are emitted **in each module's own Lean file**, in namespace `<Module>.Codec`, after the module's types and before its functions:
- plain `def` outside a recursive type group;
- `partial def` inside a `mutual` block for a recursive group, per `@ts-lean/tsir` `groups.ts`.

The per-module oracle file references them and no longer defines them.

**Thrown values.** `stmt.ts#tslValueEncoder` is deleted. A thrown value under the opaque carrier is `(<form enc> v)` for every type with a form, so thrown records, unions and tuples encode instead of being refused. TSL-E509 narrows to "no form".

**One writer each.** The Lean number-literal writer and the Lean string writer exist once, in the printer.

**Conformance.** In real Lean, the generated decoders agree with `codec.inhabits` on sampled well-typed and ill-typed encodings.

**Corpus.** Regenerated deterministically. DRT `pr` stays at 0 divergences, and the PROVEN count does not drop.

## Why

- **C04.2 (the translator half).** `translate/src/oracle.ts:180` `codec()` and `translate/src/stmt.ts:392` `tslValueEncoder` are two encodability rules in one package, and they disagree:
  - `tslValueEncoder` refuses tuples, records and unions (TSL-E509) that `codec()` encodes;
  - the reason is that record and union codecs live in the per-module oracle file, which the corpus cannot import (T-P2-39).
- **C04.5.** Two writers are duplicated:
  - `oracle.ts:170` `numLiteral` duplicates `expr.ts:317` `numLit`;
  - `oracle.ts:62` `leanStr` is a second Lean string writer beside `print.ts:135/147`.
- **C04.6.** The TS codec and the generated Lean decoders agree only as far as `oracle.test.ts:593` checks, and that test covers only Set/Map keys. After this task both sides come from the same forms, and a conformance test samples the whole form language.

## Findings addressed

- **C04.2**, the translator consumers: `oracle.ts` codec generation and the thrown-value encoder. After T-VAL-06 closes the generator, no second encodability rule is left.
- **C04.5**, closed fully: `leanStr` and `numLiteral` are deleted.
- **C04.6**, the per-type codec half. T-VAL-02 closed the wire half.

## Decision

- **D-04 Decision 5.**
  - `oracle.ts` renders each `ValueForm` to `TsLean.Oracle` combinators. The Lean primitives (`encNum`/`decNum` …, `KeyKind`) stay hand-written and are pinned by the golden corpus.
  - Per-declaration record and union codecs are emitted in the module's own file (`<Module>.Codec`), as `def`, or `partial def` only inside a recursive group.
  - `tslValueEncoder` is deleted.
  - TSL-E509 narrows to: `null`, `bigint`, a function, an option whose `none` is `null`, an alias-only cycle, and a declaration whose own codec is refused.
- **D-04 Consequences, "VAL-04".** D-10 §12 renames it T-VAL-05. It covers `throw-values.test.ts` record/union/tuple throws compared with Node, and the conformance test against `codec.inhabits`.
- **D-10 §6 (translator column).** This task comes after T-FLOW-05 and before T-CHK-06. T-OUT-01's `translation.ts` owns module-file assembly, so the codec block is placed there.
- **D-05 hand-off (C04.5).** The literal writers are consolidated here against whatever printer API T-OUT-01/T-NAME-01 left.

## Read first

- `.tasks/decisions/D-04-tsl-value-codec.md`: Decision 5, Consequences "VAL-04", Migration path 4, Open risks (proofs over throw paths, stale oracle).
- `.tasks/decisions/D-10-reconciliation-and-task-graph.md` §6.
- The translator as T-OUT-01, T-FLOW-05 and T-RUN-01 left it:
  - `packages/translate/src/translation.ts` (module file assembly, `DeclarationScope`);
  - `oracle.ts`: on `main` @ 87316129, `:62` `leanStr`, `:99–257` `CodecContext`/`keyKind`/`resolveAlias`/`numLiteral`/`codec`/`tupleCodec`, `:258–350` `declCodec`/`refusedDeclarations`/`declCodecLines`, `:521` `argumentDecoder`, `:526` `renderModuleOracle`;
  - `stmt.ts:370–430` (`throwValue`, `tslValueEncoder`);
  - `expr.ts:317` `numLit`; `print.ts:135–150`; `refusal.ts:26`.
- `packages/tsir/src/value.ts` (`ValueCodec`, `ValueForm`, `KeyForm`), `packages/tsir/src/groups.ts` (recursive type groups).
- `lean/TsLean/Oracle.lean`, the whole file, especially `:153–255` (key kinds, records, `optEnc`).
- `lean/TsLeanCorpus/Apps/*/Oracle.lean`: the generated record and union codecs as they look today, e.g. `PermissionProvenance/Oracle.lean:12–31`.
- `packages/translate/test/throw-values.test.ts` (`:53–100`) and `oracle.test.ts` (`:593–645`, the T-P4-11 key test being consolidated).
- `spec/components/009-drt-encoding.md` §7.3; `spec/components/008-tsl-diagnostics.md` (TSL-E509 row).

## Deliverables

- **`packages/translate/src/oracle.ts`:**
  - `codec`, `tupleCodec`, `keyKind`, `resolveAlias`, `numLiteral`, `leanStr` and `CodecContext.aliases` are deleted.
  - `leanCodec(form: ValueForm, at: ModulePath): { enc, dec }` renders forms, and `leanKeyKind(key: KeyForm)` renders key kinds.
  - `refusedDeclarations` becomes `codec.recordForm`/`unionForm` refusals, closed over references as today.
  - `declCodec` renders from `recordForm`/`unionForm` and is **called by `translation.ts`**, not by the oracle renderer.
  - Oracle entries reference `<Module>.Codec.enc_<decl>`/`dec_<decl>`.
  - A declaration refusal's reason text is the codec's `refused` text, byte-equal (T-VAL-06 depends on this).
- **`packages/translate/src/translation.ts`:** each module file gains, between its types and its functions, a `namespace <Module>.Codec` block:
  - records and unions outside a recursive group are plain `def`s in dependency order;
  - each recursive group (`groups.ts`) is one `mutual … end` block of `partial def`s;
  - a refused declaration gets a `-- no codec for <name>: <reason>` comment line, as today.
- **`packages/translate/src/stmt.ts`:** `tslValueEncoder` and `ORACLE` are deleted.
  - `throwValue` under the opaque carrier asks `codec.form(type)`.
  - `raw` passes through; a form renders `(<leanCodec(form).enc> v)`; no form is `refuse("TSL-E509", <the form's refused text>)`.
- **`packages/translate/src/print.ts`:** the one Lean string-literal writer and the one `JsNum` literal writer.
  - `expr.ts#numLit` and the oracle import them.
  - `expr.ts` loses its private copy if the printer now owns it.
- **`packages/translate/src/refusal.ts`:** the TSL-E509 message reads "A thrown value's type has no `tsl-value/0` form (null, bigint, a function, an option of null, an alias-only cycle, or a refused declaration)."
- **`lean/TsLean/Oracle.lean`:** unchanged unless rendering needs one more primitive, such as a tuple combinator, if `tupleCodec`'s inline lambdas become a library `encTuple2`/`decTuple2` family. Any addition gets a `#guard` in `lean/TsLean/Tests/Oracle.lean`.
- **`lean/TsLeanCorpus/**`:** regenerated with `node scripts/gen-corpus-lean.mjs`. The two expected diffs are D-04 Migration path 4:
  - (a) codecs move from `<Module>/Oracle.lean` into the module file;
  - (b) throws of records, unions and tuples under the opaque carrier become encodings instead of refusals.
- **`packages/translate/test/throw-values.test.ts`:**
  - Record, union and tuple throws are compared with Node's capture (`toJson(codec.encodeUntyped(e))`).
  - `recordListThrower` turns from a TSL-E509 refusal into an agreeing throw.
  - `nullThrower` stays refused, with the new reason.
- **`packages/translate/test/oracle.test.ts`:** the `:593` key test becomes the **decoder conformance test**. Over the corpus's declarations and the key-form types:
  - (a) 200 well-typed samples: `drt.arbitraryFor(ty)` values encoded with `codec.encode`;
  - (b) 200 ill-typed samples: each a single-point mutation of a well-typed encoding (drop a required field, add an undeclared one, wrong tag, non-member enum string, duplicate key after SameValueZero, int ↔ string);
  - each is decoded in real Lean with `argumentDecoder(ty, …)`;
  - the test asserts `ok` if and only if `codec.inhabits(v, ty) === null`, and "outside" exactly for the two-`frac`-keys case.
- **`.reports/tsl/census/qadi-e2e.json`:** regenerated with `node scripts/tsl-census.mjs --translate` when the qadi checkout is available. It records the TSL-E509 drop. When the checkout is absent, record that in the handoff, and the planner re-runs it at T-VAL-EXIT.
- **`spec/components/009-drt-encoding.md` §7.3:** codecs are rendered from value forms (`@ts-lean/tsir` `ValueCodec.form`), emitted in the module file, and used by both the oracle and thrown values. Revision bumped; CCR.
- **`spec/components/008-tsl-diagnostics.md`:** the TSL-E509 row is narrowed (an append-only file, so keep both entries on a rebase conflict).
- **Review gaps (filed 2026-10-05, PROTOCOL §6.5, from the T-VAL-05 review; amendment, same task):**
  - **Opaque-throw union key order.** Pin that the key order of the codec union for an opaque thrown value is deterministic and matches the order `leanCodec` renders from the form (a test that permutes declaration order and expects identical output); mutation: sort keys differently.
  - **`<m>/codec.ts` namespace clash.** Pin and decide what happens when a module's own declaration or a user file path produces the same `<Module>.Codec` namespace (or a `codec.ts` module) as the generated block: either a refusal with a diagnostic or a collision-free spelling; add the fixture and the regression test.
  - **`leanStr` acceptance grep.** The acceptance below names `function leanStr`; also assert no other definition or import of `leanStr` remains (`rg -n '\bleanStr\b' packages/translate/src` -> no match).

## Interface

```ts
// packages/translate/src/oracle.ts — rendering only (translator knowledge)
function leanCodec(form: ValueForm, at: ModulePath): { readonly enc: string; readonly dec: string }
function leanKeyKind(key: KeyForm): string
/** The `<Module>.Codec` block of a module file (called by translation.ts). */
export function codecBlock(mod: TsirModule, codec: ValueCodec, groups: TypeGroups): readonly string[]
// stmt.ts throwValue: raw → e; form → `(${leanCodec(form, at).enc} ${e})`; refused → TSL-E509 with the form's text
```

**Invariant.** For every TSIR type `T` and value `v`, the generated `dec` accepts `v` if and only if `codec.inhabits(v, T) === null`. The conformance test samples this.

## Instructions

1. Claim this task when T-VAL-04, T-FLOW-05, T-RUN-01 and T-P2-55 are `done`, and T-OUT-01 is `done` (via T-FLOW-05). Rebase onto `main`.
2. **Record the baseline** in the handoff:
   - `rg -c "TSL-E509" lean/TsLeanCorpus`;
   - the oracle entry count (`translate()`'s oracle table length);
   - the PROVEN count from `pnpm ts-lean verify --gate --report /tmp/v0.json`;
   - the `tsl-census --translate` TSL-E509 count, if the qadi checkout is available.
3. Replace `codec()` with `codec.form` + `leanCodec`. Delete `resolveAlias`, `keyKind`, `numLiteral` and `leanStr`, and route literals through `print.ts`. Keep the generated text identical wherever the form is unchanged, to minimise the corpus diff.
4. Move `declCodec` emission into `translation.ts`'s module assembly. Use `groups.ts` for recursive groups: `def` outside them, `mutual`/`partial def` inside. Point the oracle renderer at `<Module>.Codec.*`.
5. Delete `tslValueEncoder` and route `throwValue` through `codec.form` + `leanCodec`.
6. **Regenerate and build:**
   - `node scripts/gen-corpus-lean.mjs`, then `node scripts/gen-corpus-lean.mjs --check` **twice** (byte-identical);
   - `lake build TsLeanCorpus TsLeanProofs tsl-oracle` (through the toolchain module);
   - `node scripts/check-lean-axioms.mjs TsLeanCorpus`.
7. **Gates:**
   - DRT `pr`: `pnpm ts-lean drt --profile pr --jobs 4 --out "$(mktemp -d)"` → 0 divergences, 0 harness failures.
   - `pnpm ts-lean verify --gate --report /tmp/v1.json` → PROVEN ≥ baseline.
   - Regenerate `packages/cli/test/golden/corpus.report.digest.json` and run the claims comparison (Acceptance, D-11 R3).
8. Update the tests (Deliverables), then the spec, then run `pnpm check` and `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)

- **New at the interface:**
  - the decoder conformance test in `translate/test/oracle.test.ts`: generated Lean decoders against `codec.inhabits`, 400 samples;
  - record, union and tuple thrown-value rows in `throw-values.test.ts`, compared with Node in real Lean.
- **Deleted as waste:**
  - the T-P4-11 key-only test at `oracle.test.ts:593–645`. It is subsumed: its 40 rows are kept as fixed rows inside the conformance test, and its `encodingInhabits` oracle becomes `codec.inhabits`;
  - the `recordListThrower` TSL-E509 expectation.
- **Kept unchanged (regression guards):**
  - `lean/TsLean/Tests/Oracle.lean`;
  - the golden corpus;
  - the DRT `pr` gate;
  - `gen-corpus-lean --check`;
  - T-BUG-03's and T-VAL-02's wire tests;
  - `translate/test/lone-surrogate-literals.test.ts`.

## Acceptance criteria

- [ ] `rg -n 'tslValueEncoder|resolveAlias|function numLiteral|function leanStr|function codec\(|function tupleCodec|function keyKind' packages/translate/src` → no match
- [ ] `rg -n 'def enc_|def dec_' lean/TsLeanCorpus --glob '*/Oracle.lean'` → no match (codecs live in module files); `rg -n 'namespace .*\.Codec' lean/TsLeanCorpus` lists every module with a record or union
- [ ] `node scripts/gen-corpus-lean.mjs --check` passes twice in a row, byte-identical
- [ ] `lake build TsLeanCorpus TsLeanProofs tsl-oracle` → exit 0; `node scripts/check-lean-axioms.mjs TsLeanCorpus` → exit 0
- [ ] `pnpm vitest run packages/translate/test/oracle.test.ts packages/translate/test/throw-values.test.ts` → the conformance test reports 0 disagreements over ≥ 400 samples; record/union/tuple throws agree with Node
- [ ] `pnpm ts-lean drt --profile pr --jobs 4 --out "$(mktemp -d)"` → 0 divergences, 0 harness failures
- [ ] `pnpm ts-lean verify --gate` → PROVEN count ≥ the baseline recorded in the handoff; TSL-E509 count in the corpus ≤ baseline (recorded)
- [ ] Spec 009 §7.3 and the TSL-E509 row updated; spec scripts → exit 0
- [ ] Regenerated artifacts (D-11 R2/R3): after the TSIR and Lean generators, `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, and `pnpm vitest run packages/cli/test/verify.test.ts` passes. Claims comparison: `diff <(git show main:packages/cli/test/golden/corpus.report.digest.json | jq '{verdict, steps, summary, register, theorems}') <(jq '{verdict, steps, summary, register, theorems}' packages/cli/test/golden/corpus.report.digest.json)` → empty, or every changed line is listed and justified in the handoff. A theorem leaving `PROVEN`, a verdict or step-status change, or a removed register id blocks the merge unless this task names it as expected. Reviewer (PROTOCOL §9, D-11 R4): after rebasing, re-run the generators in order (TSIR goldens → Lean corpus → digest) and repeat the comparison against the rebased `main`.
- [ ] `rg -n '\bleanStr\b' packages/translate/src` -> no match (no definition, import or call survives)
- [ ] The opaque-throw union key order and the `<m>/codec.ts` namespace-clash tests exist in `packages/translate/test/throw-values.test.ts` / `oracle.test.ts`, and their recorded mutations fail them
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0

## Pitfalls

- **Proofs over throw paths** (D-04 Open risks). A theorem that unfolds a thrown record's value now meets `Codec.enc_R`.
  - Plain `def` (not `partial`) outside recursive groups keeps `enc_R` unfoldable.
  - Re-run `lake build TsLeanProofs` and the axiom audit. Any proof that breaks is fixed in this task (same touches under `proof/…`, after a PROTOCOL §6.3 touches amendment), never by marking the codec `@[irreducible]`.
- **The generated layout is shared with the whole translator column** (D-10 §6). Rebase onto the latest of T-FLOW-05 and T-OUT-01; T-CHK-06 and T-BLT-07 come after you on the same files.
- **Stale `tsl-oracle`.** Build the oracle in the same `lake build` before the DRT gate.
- **Refusal texts must stay byte-equal** to `codec.form(...).refused`. T-VAL-06's "not run" reasons rely on them, and a test in T-VAL-03 pins the spellings.
- **The corpus report digest is a regenerated artifact (D-11).** Regenerating the corpus changes the verify report, so this task regenerates `packages/cli/test/golden/corpus.report.digest.json` (in `touches`) with `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json`. Regenerated artifacts need no ordering edge; every other task that changes the corpus lists the digest too, and the reviewer regenerates it after rebasing (D-11 R4). The planner also added `T-CLAIM-02 depends_on T-VAL-05`, because CLAIM-02 changes the report format on top of this task's codecs. The claims part (`verdict`, `steps`, `summary`, `register`, `theorems`) must not change except where the handoff justifies it (thrown records, unions and tuples no longer refused with TSL-E509 may add PROVEN theorems; none may leave PROVEN).

## Out of scope

- The DRT generator reading forms: T-VAL-06.
- Choosing whether `translate()` exposes the codec to consumers: T-OUT-02.
- Library-call facades: T-BLT-07.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
