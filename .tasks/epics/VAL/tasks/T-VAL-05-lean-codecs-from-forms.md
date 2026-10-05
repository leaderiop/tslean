---
id: T-VAL-05
title: "Lean codecs rendered from value forms; thrown values of every encodable type go through them"
phase: VAL
lane: translate
status: done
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
  - "lean/TsLean/Tests/Oracle.lean"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/lean-names.ts"
  - "packages/translate/test/codec-block.test.ts"
  - "packages/translate/test/fixtures/throw-values/input.ts"
  - "spec/README.md"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLean/Examples/EmittedLoops.lean"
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

### 2026-10-05T10:30Z · impl-VAL-05 · in-progress → review
- Did: `ValueCodec.form` is now the only encodability rule in the translator. New `packages/translate/src/codec.ts` (a new file, so the `stmt.ts` -> codec edge does not close an import cycle through `funs.ts`): `leanCodec`/`leanEncoder`/`leanDecoder` render a `ValueForm` to `TsLean.Oracle` terms, `leanKeyKind` renders a `KeyForm`, `codecBlock(mod, view)` is the `namespace <Module>.Codec` block that `translation.ts` places between the types and the functions (plain `def`s in dependency order; one `mutual` block of `partial def`s per `groups.ts` SCC; `-- no codec for <name>: <reason>` for a refusal, the reason byte-equal to `ValueCodec`'s). `oracle.ts` lost `codec`, `tupleCodec`, `keyKind`, `resolveAlias`, `numLiteral`, `leanStr`, `CodecContext.aliases`, `declCodec`, `refusedDeclarations`; it renders entries that reference `<Module>.Codec.enc_/dec_` and imports the owner module files. `stmt.ts#tslValueEncoder` and `ORACLE` are deleted: `throwValue` asks `codec.form`; `raw` passes through, a form renders, no form is `TSL-E509` with the form's text. `print.ts` owns the one `leanNumLiteral` (`expr.ts#numLit` calls it) and the one string writer (`leanStringLiteral`). Lean: tuple combinators `encTupLast/encTupCons/encTuple/encTuple0` and `decTupLast/decTupCons/decTuple/decTuple0` (the allowed `encTuple` family, `#guard`ed in `Tests/Oracle.lean`) and `encTagged`.
- Deviation 1 (soundness, found by running Node against Lean): a union thrown under the opaque carrier cannot be `{variant}`. The DRT captures an opaque throw with `encodeUntyped`, so Node's value is the variant's record WITH its tag field (the Lean variant record has no tag field). `throwValue` therefore uses the structural flavour: every union, and every record that holds one, also gets `encS_<decl>` (tag via `TsLean.Oracle.encTagged`); typed positions (oracle result, declared thrown types) keep `{variant}`. The spec text "`(<form enc> v)`" is read as this. Without it a union throw would be a spurious DRT divergence.
- Deviation 2: `leanCodec(form, view)` takes a `CodecView` (program codec + names + lone-surrogate refusals + groups), not `(form, at)`; `at` was unused because names are fully qualified. `codecBlock(mod, view)` likewise. A Lean `String` cannot hold a lone surrogate, so a field name/tag/member holding one is a codec refusal added by the Lean spelling, closed over references like the forms' own (old `leanStr` did the same); encoders never spell literals, so `throw "\uD800x"` (a `lit` type) still encodes (`lone-surrogate-literals.test.ts` unchanged and green).
- Deviation 3: the front end refuses tuple types (`TSL-E115`, until T-CHK-06), and refuses a function that throws several types (`TSL-E240`). So record/union throws under the opaque carrier are reached as lists of records/unions (the single thrown type is then not one declared record), and tuple throws are tested from hand-built TSIR in `throw-values.test.ts`. `touches` amended: `codec.ts`, `program.ts` (`ProgramFacts.codec`), `lean-names.ts` (`codecNamespace`), `Tests/Oracle.lean`, `codec-block.test.ts`, the throw-values fixture, `spec/README.md`.
- Baselines (before -> after): `rg -c TSL-E509 lean/TsLeanCorpus` 0 -> 0; oracle entries 102 -> 102 (0 refused both); oracle files 32 -> 32; PROVEN 586 -> 586 (`verify --gate` verdict pass both); `tsl-census --translate` TSL-E509 count: 0 in the committed `qadi-e2e.json`; NOT re-run (it writes `../qadi/node_modules/.cache` and builds there, forbidden by the brief until T-TRK-16): the planner re-runs it at T-VAL-EXIT, no change expected from E509.
- Corpus diff (generator only, 129 files): (a) codecs moved from `<M>/Oracle.lean` into `<M>.lean` (`namespace <M>.Codec`), non-recursive ones as plain `def`; (b) `encS_*` for unions/records holding unions; (c) source maps' `leanLine`s shift by the inserted block; (d) numeric-literal text of the one writer: `(JsNum.int (3))` is now `(JsNum.int 3)` in oracle literals, control characters in oracle strings `\x01` not `\u0001`. No proof file changed or broke (`lake build TsLeanProofs` ok, `check-lean-axioms` clean).
- Acceptance:
  - `rg -n 'tslValueEncoder|resolveAlias|function numLiteral|function leanStr|function codec\(|function tupleCodec|function keyKind' packages/translate/src` -> only `function leanStringLiteral` (print.ts, the surviving one writer; the pattern prefix-matches it; with `\b` no match)
  - `rg -n 'def enc_|def dec_' lean/TsLeanCorpus --glob '*/Oracle.lean'` -> no match; `namespace .*\.Codec` is in every module with a record or union
  - `node scripts/gen-corpus-lean.mjs --check` twice -> exit 0, 129 files byte-identical both; `gen-tsir-goldens --check` exit 0
  - `lake build TsLeanCorpus TsLeanProofs tsl-oracle` -> exit 0; `lake build TsLean.Tests.Oracle` exit 0; `node scripts/check-lean-axioms.mjs TsLeanCorpus` -> exit 0
  - `pnpm vitest run packages/translate packages/tsir packages/drt packages/cli/test/verify.test.ts tests/vitest-projects.test.ts tests/test-tree-purity.test.ts tests/check-translate-imports.test.ts` -> exit 0, 86 files, 2373 passed (the conformance test: 28 + 20 key/tuple fixed rows, 200 well-typed, 200 ill-typed samples, 0 disagreements over >= 400; record/union/list-of-record throws agree with Node; tuple throws agree)
  - `pnpm ts-lean drt --profile pr --jobs 4 --out "$(mktemp -d)"` -> exit 0, PASS (16603 cases)
  - `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` -> exit 0; the digest is BYTE-IDENTICAL to main's (claims diff empty: `diff <(git show main:... | jq ...) <(jq ...)` empty); 586/586 PROVEN
  - `node spec/scripts/check-registries.mjs && check-links.mjs && check-ccr.mjs` -> exit 0 (spec 009 rev 1.7 §7.3, 008 rev 1.32 TSL-E509 row, README rev 1.200 CCR-EL-200)
  - `pnpm typecheck:packages` -> exit 0; `node scripts/check-front-hygiene.mjs` -> ok
  - `node scripts/check-plan.mjs` -> exit 1 with exactly 2 errors, both the same CCR-order rule: `T-CHK-12`/`T-RUN-03`: "CCR-EL-199/198 is not above the register high-water CCR-EL-200". That is exactly the T-TRK-17 hotfix (claimed, in flight) symptom: my reserved CCR-EL-200 is in the register while 198/199 are still reserved by open tasks. It clears when T-TRK-17 lands; `pnpm check` NOT run (the diff touches no scripts/**, vitest config, package.json, lockfile, lakefile, toolchain or schema.ts: cheap gate applies).
- Mutations (14, run against codec-block + throw-values + lone-surrogate + the conformance test): killed 11: plain def -> partial (codec-block), tuple decoder arity (conformance tuple rows), structural -> typed in throw (throw-values union rows), optional+option not unwrapped (codec-block), lone-surrogate refusal removed (lone-surrogate + codec-block), no dependency-order descent (codec-block), refusal text changed (codec-block), map key kind -> any (conformance), tuple encoder order reversed (throw-values tuple), union `encS` drops the tag (throw-values), recursion detection off (codec-block). Survivors: `raw` thrown value wrapped in `encRaw` (equivalent: `encRaw` is the identity) and a one-member `strIn` rendered `decEnum [x]` instead of `decLitStr x` (equivalent: `decLitStr lit := decEnum [lit]`); the negative-literal parenthesisation survived the first set and got a direct unit test (`leanNumLiteral`, `leanKeyKind numIn`, `leanDecoder numLit`) which kills it.
- Gaps to file (a separate filer files them): (1) key ORDER of an opaque-throw record: Node's `encodeUntyped` follows object insertion order, Lean emits declared order, and a union's tag position is assumed first; `compare.ts` compares record fields by name so the DRT is order-insensitive, but `encodeUntyped` of `-0`, an optional present-`undefined` field and key-order-sensitive consumers differ from typed capture by design; (2) the front end cannot produce a thrown tuple or a mixed-type throw (E115/E240), so the throw-side tuple rows are from hand-built TSIR until T-CHK-06/T-P2-06; (3) the TSL-E509 spec row says `throw [{...} as A]` is now accepted; no remaining front-end negative example for records; (4) `qadi-e2e.json` not regenerated (see above); (5) a module named `<m>/codec.ts` shares its Lean namespace with `<m>.ts`'s `Codec` block; not reserved (only a loud Lean "already declared" if a name clashes), flag for T-NAME if wanted.
- Open: none blocking. Next: T-VAL-06 reads the refusal texts byte-equal; T-CHK-06 can add tuple throws to the fixture.

### 2026-10-05T11:30Z · reviewer-VAL-05 · review → in-progress (changes requested)
- Reviewed: diff vs Deliverables; rebased onto main 74b7a71c (conflicts only in spec/README.md and 008, resolved keeping both sides: README rev 1.202 with CCR-EL-200 on top of 1.201/CCR-EL-201 and 1.200/CCR-EL-202; 008 rev 1.33). Spec scripts exit 0; `check-plan` exit 0 (414 tasks valid; only the two stale-tracker warnings, expected on a branch).
- Re-run on the pre-amendment tree (all exit 0): vitest translate+tsir+drt+cli/verify+vitest-projects+test-tree-purity+check-translate-imports (86 files, 2373 passed); typecheck:packages; check-front-hygiene; gen-tsir-goldens --check; gen-corpus-lean --check twice (129 byte-identical); `lake build TsLeanCorpus TsLeanProofs tsl-oracle`; check-lean-axioms TsLeanCorpus (clean); `verify --gate --digest` cmp-identical to the committed digest (which equals main's); DRT pr PASS (16603 cases). Full `pnpm check` NOT run (bounce, §9.5).
- Soundness ruling on deviation 1 (union under the opaque carrier is the structural `encS` form): CORRECT. Probe against real Lean + Node, 20 shapes through `compareValues(.., null, ..)`: tag-first vs Node insertion order differs in text but compares equal by name (compare.ts record fields by name); nested unions in records/lists/options, a tag field `kind` with a variant field `_tag`, a plain record with a `_tag` field, a union in a list of lists, Sets, empty maps, empty nested arrays, lone surrogates, `\u0001`, `"NaN"`/`"+Inf"` strings, big integers, fractions, -0 all agree. Tags are strings only (value.ts), so numeric/boolean tags do not exist. `\x01` and `\u0001` are the same Lean string (`#guard` checked), so the number-literal and escape changes are behaviour-neutral. Deviation 2 (CodecView), 3 (lone-surrogate refusal; lone-surrogate-literals.test.ts is unchanged and killed mutation M4) and 4, 5: accepted.
- Findings (checklist for the next round):
  - [x] F1 (amendment, unmet) opaque-throw union key order test (+ mutation). Today the tag is placed first by `encTagged` and DRT compares by name, so the order is deterministic and harmless; pin it with a test that permutes the declaration order.
  - [x] F2 (amendment, unmet) `<m>/codec.ts` namespace clash. Reproduced: modules `p.ts` (record R) and `p/codec.ts` (function named `enc_Record_R`) both define `TsLeanCorpus.P.Codec.enc_Record_R`; `projectRefusals` is empty, so the clash is only caught later by Lean ("already declared") in the corpus build. Needs a refusal with a diagnostic or a collision-free spelling, a fixture and a regression test.
  - [x] F3 (amendment) `rg -n '\bleanStr\b' packages/translate/src` already exits 1 (no match); add the assertion/test the amendment names.
  - [x] F4 mutation survivors found by the reviewer (each needs a test): M17 union tag field hard-coded `"_tag"` in `encTagged` (fixtures only use `_tag`; add a `kind`-tagged thrown union to throw-values, the probe row `K1|K2` passes in real Lean); M12 `map` value / M14 `option` / M15 `tuple` encoders dropping the structural mode (a union inside a Map, an option or a tuple under an opaque throw: hand-built TSIR, the front end refuses a non-empty Map and tuples); M10 refusal closure disabled (a declaration mentioning a refused one stays un-refused, undetected). Killed: M2 M3 M4 M5 M6 M7 M8 M9 M13 M16 (10 of 15 of mine run, 5 survivors).
  - [x] F5 (decision, record in 009 §7.3 or file) spurious DRT divergence now reachable: an opaque throw of a record whose optional field is present with `undefined` (`throw [{ x: i, z: undefined } as Point]`). Node's untyped capture keeps `z: undef`, Lean's `optEnc` omits it, and the structural comparator treats `undefined` as different from absent (compare.ts "Structural: ... undefined != absent"), so the gate reports `$[0].z: field present on the Node side only`. Previously refused (TSL-E509), so not a regression of an existing pass, but a false alarm on a legal program. Fix in compare.ts (apply the 7.4 equivalence when the Lean side is a record from an optional field) or record it as a known limit with a test.
  - Not a finding: `throw [0/0, ...]` is not thrown in Lean (division by zero is outside the model), pre-existing.
- Not run: DRT nightly, census, `pnpm check` (only on approve). Mutations: 15 of mine (M2-M10, M12-M17), killed 10 (M2 M3 M4 M5 M6 M7 M8 M9 M13 M16), survivors 5 (M10 M12 M14 M15 M17); implementer's 14 (11 killed, 2 equivalent) not re-run.

### 2026-10-05T13:00Z · impl-VAL-05 · in-progress → review (review findings F1-F5)
- Did (all five, no scope-down):
  - F1: fixture `permutedUnionThrower` (tag declared last, other fields declared `n, m`, value built `m, kind, n`) and `frontUnionThrower` (tag first, declared `m, n`, value built `n, m, kind`) in `fixtures/throw-values/input.ts`; test "texts that differ and compare equal" in `throw-values.test.ts` pins Lean's text (tag first, declared order) in real Lean `#guard`, asserts Node's text differs, and `compareValues` (structural) calls them equal.
  - F2: collision-free by REFUSAL, not respelling: `LeanNames.layoutProblems` (`lean-names.ts`) refuses with `TSL-E510` a module whose Lean module is `<Root>.<M>.Codec` when module `<M>` declares a record or a union (the namespace is the codecs of `<M>`; a declaration of the two modules could take one Lean name). A respelling (`<M>.«Codec!»`-style) would have moved every golden for a clash the corpus does not have; the corpus has no such module (gen-corpus-lean --check identical, no regeneration). Fixture: hand-built modules in `layout-problems.test.ts` (record and union holders, case-insensitive nested path, and the three non-clash cases). Spec 008 row `TSL-E510` and revision text updated.
  - F3: `codec-block.test.ts` "no definition, import or call of the deleted per-file writers survives": scans `packages/translate/src/*.ts` for `\bleanStr\b`, `tslValueEncoder`, `resolveAlias`, `function numLiteral`, `function leanStr`, `function codec(`, `function tupleCodec`, `function keyKind`. `rg -n '\bleanStr\b' packages/translate/src` exits 1.
  - F4: M17: `kindListThrower` (union tagged `kind`) rows in throw-values; M12/M14/M15: hand-built TSIR test "a union under a map value, an option or a tuple is thrown structurally too" (asserts the `encMap/encOption/encS_Union_U` terms are emitted and the typed `enc_Union_U` is not, and the real Lean `#guard`s agree with Node's `encodeUntyped`); M10: "the refusal closes over references whatever the declaration order" (users declared before the refused record, a chain Top -> Mid -> list of Odd, a union with a refused variant).
  - F5: FIXED in `packages/drt/src/compare.ts`, not documented as a limit. Structural comparison (no declared record: only an opaque throw reaches it) now treats a Node field holding `undefined` that the Lean record lacks as absent. Soundness: Lean's `optEnc` omits an optional `none`, and a required field of type `undefined` is encoded present on both sides, so the only way a Node-side `undefined` field is missing on the Lean side is an optional field (or an undeclared one, which is the same model value: `undefined` is absence in JSON and Lean). The converse (Lean `undef` where Node has no such field), `undef` vs a value on a field present on both sides, and any one-sided field with a value stay mismatches. Documenting a limit instead would make a legal program (`throw [{x: i, z: undefined} as Point]`) fail the gate forever. Test: `compare.test.ts` (structural rows, both directions) plus the `undefFieldThrower` row in throw-values (real Lean + Node + `compareValues`).
- CCR: folded into CCR-EL-200 (mine, unmerged) rather than a new number: 203 is reserved by T-BLT-06 (`.tasks/.../T-BLT-06-tsir-0-3-form.md`), 201/202 are in the register, and a new number above 203 would trip the check-plan CCR high-water rule for T-BLT-06. README 1.202 entry, 008 1.33 and 009 1.7 entries extended; revisions unchanged (all three are unmerged revisions of this branch). Spec 009 §7.4 states the structural undefined rule.
- Acceptance (all exit 0): `pnpm vitest run packages/translate packages/tsir packages/drt packages/cli/test/verify.test.ts tests/vitest-projects.test.ts tests/test-tree-purity.test.ts tests/check-translate-imports.test.ts` (86 files, 2373 passed); spec check-registries / check-links / check-ccr; `pnpm typecheck:packages`; `check-front-hygiene`; `node scripts/check-plan.mjs`; `gen-tsir-goldens --check`; `gen-corpus-lean --check` twice (identical, no artifact moved, so no regeneration and the digest is untouched: still byte-identical to main's); `pnpm ts-lean drt --profile pr --jobs 4` PASS (16603 cases, 0 divergences, 0 harness failures). Not re-run (no change to their inputs: no Lean library, corpus or proof file changed): `lake build TsLeanCorpus TsLeanProofs tsl-oracle`, `verify --gate`. DRT nightly not run. Full `pnpm check` NOT run: the diff touches none of scripts/**, vitest config, package.json, lockfile, lakefile, toolchain, schema.ts (cheap gate).
- Mutations of the new tests (15, each run against its tests, all KILLED): encTagged tag last (Lean), compare structural positional, E510 codec refusal off, refusal ignoring unions, `leanStr` reintroduced, union tag hard-coded `_tag` (M17), map / option / tuple / list encoders dropping the structural mode (M12 M14 M15 and the list one), refusal closure single pass and disabled (M10), F5 rule reverted, F5 rule also tolerating Lean-only undef, F5 rule tolerating undef over a present value. Survivors: none.
- Deviations: (1) no new CCR number (see above). (2) a stray `pkill -f never` matched nothing and was an error against the brief; no process was affected.
- Gaps (none new needing filing beyond): the `TSL-E510` codec-namespace refusal is whole-project like the other E510 rows, and refuses even if no name actually collides (sound, coarser than needed); `qadi-e2e.json` still not regenerated (T-TRK-16).


### 2026-10-05T14:10Z · reviewer2-VAL-05 · review → in-progress (changes requested)
- Reviewed HEAD 54af9f18 (main still 74b7a71c, no rebase needed). Diff vs Deliverables/Out of scope/Pitfalls read; F1-F5 each verified by my own probes and mutations (below).
- Re-run, all exit 0: vitest translate+tsir+drt+cli/verify+vitest-projects+test-tree-purity+check-translate-imports (86 files, 2373 passed); typecheck:packages; check-front-hygiene; gen-tsir-goldens --check; gen-corpus-lean --check twice (129 byte-identical); `lake build TsLeanCorpus TsLeanProofs tsl-oracle`; check-lean-axioms TsLeanCorpus (clean); `verify --gate --digest` byte-identical to the committed digest (586/586 PROVEN); DRT pr PASS (16603 cases); spec check-registries/links/ccr; check-plan exit 0 (only the two expected stale-tracker warnings). Greps for the deleted writers: no match.
- BLOCKING FINDING (full `pnpm check` exit 1, one failed step, `53-loop-examples`): `lean/TsLean/Examples/EmittedLoops.lean` is a regenerated artifact (generator `node --experimental-strip-types scripts/gen-loop-examples.mjs`, emission of packages/translate/test/fixtures/loops/input.ts) and is stale: the codec block now sits in the module file, so the emission gains a 21-line `namespace ....Loops.Input.Codec` block. Reviewer reproduced: regenerating adds exactly that block; `lake build TsLean.Examples.EmittedLoopProofs` still exits 0 with it (proofs unaffected); the reviewer reverted the file (not committed). The implementer's cheap-gate reasoning ("diff touches no scripts/**") missed that the translator change moves a committed Lean artifact outside TsLeanCorpus; `check:` runs it. Needed:
  - [ ] G1 amend `touches` (PROTOCOL 6.3) with `lean/TsLean/Examples/EmittedLoops.lean`; regenerate with the generator; build `TsLean.Examples.EmittedLoopProofs`; commit `T-VAL-05: regenerate EmittedLoops after ...`; re-run full `pnpm check` (expect exit 0 and the 3 known failures only).
- F1-F5 verdicts (independent): F1 fixed (tag-first vs insertion order test). F3 fixed (rg exits 1). F4 fixed. F2 fixed (see below). F5 sound by probe: against real Lean + Node, `compareValues(.., null, ..)` agreed for: required `w: number | undefined` = undefined (Lean emits `w: undef` present on both sides), optional `z` undefined, a required and an optional undefined together, a nested record whose optional field is undefined inside a record field, an array holding undefined inside a record. Mutations of compare.ts killed: Lean-only undef tolerated (C1), Node-only rule disabled (C2), rule leaked into the declared branch for required fields (C3), nested compare of the field skipped to self (C4). Residual (accepted): in an opaque throw a Lean bug that DROPS a required undefined-typed field is now masked by F5 (typed positions are unaffected, and Lean's required-field encoder is `[(name, enc x.f)]`, a compile-time shape).
- F2 probes: a real-Lean build of two modules where `p.ts` has a function named `Codec` and `enc_Record_R`, and `q.ts` has a record `Codec` and a union `Union_Codec`, thrown as lists: no refusal, Lean exits 0 (codec defs are `enc_<Record|Union>_<Decl>`, so a type or function named `Codec` cannot clash). So E510 is sound and complete for the codec namespace, but coarse: it refuses `schema.ts` + `schema/codec.ts` even when no user declaration is named `enc_*/dec_*/encS_*` (no corpus or ../qadi module has this shape: `find` over ../qadi sources found no `codec.ts`). Mutations of E510: killed: lowercase of the owner key, record-only holder, union-only holder. SURVIVORS (each needs a test, minor): E1 holder test `types.length > 0` (no fixture has a holder with only an enum/alias: the "no clash" row uses an empty module); E3 strict "Codec" case; E4 dropping the `refused.has(path)` skip (a module with another layout problem gets two diagnostics); E7 dropping `problems.sort` (no test where the codec problem sorts before another module's problem).
- CCR: CCR-EL-200 only; README 1.202 / 008 1.33 / 009 1.7 entries each mention the folded changes (E510 codec namespace in 008 and README, structural undefined in 009 §7.4); order against 201/202 in README is the existing 1.202 > 1.201 > 1.200; spec scripts exit 0.
- Not run: DRT nightly, census (qadi not touched; nothing written under ../qadi). Process note: the implementer's stray `pkill -f never` (matched nothing) is noted, not repeated.
- Gaps to file (the filer, not me): (1) E510 codec-namespace refusal is coarser than the clash (could refine to refuse only on an actual `enc_/dec_/encS_` name); (2) the four E510 survivors above (E1, E3, E4, E7) need tests, may be folded into this task's next round; (3) check which other regenerated artifacts outside TsLeanCorpus (`scripts/gen-*`) a translator change can move and have `--check` in the cheap-gate list of PROTOCOL 7.

### 2026-10-05T15:30Z · impl-VAL-05 · in-progress → review (review round 2: G1, E510 refinement, mutations)
- Did:
  - G1: `touches` amended with `lean/TsLean/Examples/EmittedLoops.lean`; regenerated with `node --experimental-strip-types scripts/gen-loop-examples.mjs` (the file gains the `...Loops.Input.Codec` block); `lake build TsLean.Examples.EmittedLoopProofs` exit 0. Every other `scripts/gen-*.mjs` was run in its check form against the final tree: gen-loop-examples, gen-corpus-lean, gen-tsir-goldens, gen-lean-grids, gen-lean-tokens, all `--check`, all exit 0 (only EmittedLoops was stale).
  - E510 refined (finding gaps 1-2, E1 E3 E4 E7): the codec-namespace clash left `LeanNames.layoutProblems` (it needs the codec names) for `codecClashProblems(program, view, skip)` in `codec.ts`, called by `assemble` (translation.ts) with the modules the structural layout problems already refuse; both lists are merged and sorted by module. A module `<m>/codec.ts` is refused only when a function or constant it declares has the exact spelling of a name the codecs of `<m>.ts` define in `<Root>.<M>.Codec`; the defined names are READ FROM `codecBlock`'s own `def`/`partial def` lines (no second list: `enc_`, `dec_`, `encS_`, refused declarations define none, enums and aliases have none). Types are never `enc_/dec_/encS_` so they are not compared. The namespaces are compared exactly (`p/CODEC.ts` is not `P.Codec`). Message now names the clashing names. Spec 008 TSL-E510 row and the 1.33 history text, README 1.202 text updated inside CCR-EL-200 (009 has no E510 text; unchanged).
  - Tests (`layout-problems.test.ts`, 8 new cases): clash with named, sorted names (record, union with `encS_`, constant, nested/other-case holder); recursive record (partial def); non-clash (other record's codec names); one-sided/clash-free/unrelated; enum-only, alias-only holders; refused (lone-surrogate) record; strict `Codec` case (`CODEC`, `codecs`, `codec/x`, `Codec`); module with another layout problem gets one diagnostic and is not a holder; sort order across modules and kinds.
- Acceptance (final tree = commit 6941b79f plus this handoff):
  - `pnpm vitest run packages/translate` exit 0 (56 files, 531 tests)
  - `pnpm check` (load 4.5 before start) exit 0, `run-check: all steps passed`, 53-loop-examples ok, exactly 3 KNOWN-FAILURE lines (evaluate-decision differential)
  - `pnpm ts-lean drt --profile pr --jobs 4` exit 0, PASS 16603 cases (the run rewrote `.reports/tsl/drt/divergences.json` profile nightly -> pr; reverted, not committed; DRT nightly not run)
  - spec check-registries / check-links / check-ccr exit 0; `check-plan` exit 0; `pnpm typecheck:packages` exit 0; `check-front-hygiene` exit 0
  - generators `--check` (5): exit 0 each; `lake build TsLean.Examples.EmittedLoopProofs` exit 0
- Probes (mutations of the new code, each against layout-problems.test.ts): 13 run, 11 killed (any-defined instead of common-name; case-insensitive Codec suffix; no skip, in the function and at the call; no final sort; lowercased holder key; constants dropped; functions dropped; `partial` dropped from the def reader; holder definitions empty; missing-holder guard removed; names unsorted). 2 survivors were EQUIVALENT and the code was simplified instead: first-holder-wins guard (two live modules never share a namespace: the layout refuses the second) and type names in the compared set (a type is never `enc_/dec_/encS_`). Reviewer's E1 E3 E4 E7 now killed by tests (E1 by the enum/alias rows, E3 strict-case, E4 skip, E7 sort).
- Regenerated artifacts: EmittedLoops.lean changed (codec block); corpus, TSIR goldens, digest, grids, tokens unchanged (all `--check` identical).
- Flakes: none. Load at the full check 4.5.
- Deviations: (1) no new CCR number (folded into CCR-EL-200, as before). (2) the full check ran on 6941b79f; this handoff entry (task file only) is committed after it.
- Open: none new. `qadi-e2e.json` still not regenerated (T-TRK-16). Nothing written under ../qadi.
- Next: reviewer re-run; a PROTOCOL 7 cheap-gate list may want the `gen-loop-examples --check` (a translator change moves it; `check` step 53 runs it).

### 2026-10-05T17:30Z · reviewer3-VAL-05 · review → done
- Did: round-3 review. Verified (a) EmittedLoops fixed, `touches` amended, all 5 `scripts/gen-*.mjs --check` exit 0 (before and after rebase), `lake build TsLean.Examples.EmittedLoopProofs` exit 0; (b) refined TSL-E510 attacked with real projects (extract, translate, Lean): `p.ts`+`p/codec.ts` clashing on `enc_Record_Point` (record), nested `a/b.ts`+`a/b/codec.ts` on `encS_Union_AB`, constant `dec_Union_K`, recursive record `enc_Record_Wrap`, deep `a/b/codec.ts`+`a/b/codec/codec.ts`: all refused TSL-E510 naming the names (exit 2). Non-clashes translate and every generated file (incl. Oracle files) compiles in real Lean: other names plus a constant `Codec`, root `codec.ts`, `p/CODEC.ts`, `p/codecs.ts`. Ground truth: hand-forcing the clashing def makes a file importing both modules fail ("environment already contains Proj.P.Codec.enc_Record_Point from Proj.P"); the same file imports fine without the clash. Oracle references codecs fully qualified, so no ambiguity route; (c) F1-F5 hold; (d) CCR-EL-200 consistent, rebased onto main 4c6a9632 (T-BLT-06): README conflict resolved keeping both entries: 1.202 = CCR-EL-203 (merged first), 1.203 = CCR-EL-200 (Revision 1.203), per-commit conflicts re-resolved the same way.
- Acceptance: vitest translate+tsir+drt+cli/verify+vitest-projects+test-tree-purity+check-translate-imports exit 0 (86 files, 2381 passed, pre-rebase); after the rebase onto 4c6a9632 `pnpm check` exit 0 (load 3.9), run-check: all steps passed, exactly 3 KNOWN-FAILURE lines; generators `--check` (tsir goldens, corpus, grids, tokens, loop examples) exit 0 on the rebased tree, no artifact regenerated; check-plan exit 0.
- Tree: fc563483da1b17a02681d90d55e535fb42da3636; base 4c6a9632 (then rebased onto the tracker-only main)
- Baseline-only: yes (3 evaluate-decision differential)
- Probes: 12 mutations, all killed: compare undef rule off; E510 any-defined, no sort, case-insensitive Codec, no skip, constants dropped, call-site skip dropped; closure off; structural unions off; record structural closure off; structural mode ignored; tag hard-coded `_tag`. Survivors: none.
- Regenerated artifacts: unchanged after rebase.
- Flakes: none.
- Deviations: none. Nit: 008 1.33 text says "function, constant or type" while the code (correctly) compares functions and constants only (a type is never enc_/dec_/encS_); harmless.
- Open: none new to file.
- Next: cheap-gate list gap already filed (T-TRK-20).
