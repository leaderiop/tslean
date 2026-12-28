# Invariants

> **Document Control**
>
> | Property       | Value |
> | -------------- | ----- |
> | Document ID    | EL-INV |
> | Revision       | 1.27 |
> | Effective Date | 2026-09-22 |
> | Status         | Effective |
> | Author         | Effect Lean Engineering |
> | Classification | Functional Specification |
> | Change History | 1.27 (2026-12-28): CCR-EL-468 — T-P6-432 (EL-BEH-007 revision 1.9): INV-EL-021's closed list of core seams gains `packages/front/src/no-prototype.ts` (the way of an object without a prototype follows a function an Effect row only calls, and the channels of a computation). |
> | Change History | 1.26 (2026-12-27): CCR-EL-431 — T-P6-322 (EL-COMP-007 revision 1.50): INV-EL-015 counts nine realm assumptions; the ninth is about the greatest sizes of the engine. |
> | Change History | 1.25 (2026-12-27): CCR-EL-428 — T-P6-361 (EL-BEH-007 revision 1.8): INV-EL-021's closed list of core seams names the seven modules `packages/front/src/lower/expr.ts` was split into that reach the adapter, `expr/call.ts`, `expr/field.ts`, `expr/index-read.ts`, `expr/union-key.ts`, `expr/var.ts`, `expr/wider-record.ts` and `expr/yield-star.ts`, in the place of that file. Nothing else reaches it, and no statement changes. The sources of the capture checks and of the implicit ToString name their modules, `expr/lambda.ts` and `expr/to-string.ts`. |
> | Change History | 1.24 (2026-12-27): CCR-EL-430 — T-P6-372 (EL-BEH-007 revision 1.7): INV-EL-021's adapter gains `packages/translate/src/effect-types.ts`: what the translator's adapter says of a type or of a row, with no emission of an expression, moved out of `packages/translate/src/effect.ts` so that the conversions do not import the emission. The twenty-five core seams are the same files; `convert.ts`, `held-types.ts`, `stmt.ts` and `expr/ext-call.ts` reach the new module instead of `effect.ts`. |
> | Change History | 1.23 (2026-12-27): CCR-EL-427 — T-P6-360 (EL-BEH-007 revision 1.6): INV-EL-021's closed list of core seams names the four modules `packages/translate/src/expr.ts` was split into that reach the adapter, `expr/call.ts`, `expr/emit.ts`, `expr/ext-call.ts` and `expr/lib-call.ts`, in the place of that file. Nothing else reaches it, and no statement changes: twenty-five seams. |
> | Change History | 1.22 (2026-12-26): CCR-EL-405 — T-P6-225 (EL-BEH-007 revision 1.5): INV-EL-021's closed list of core seams gains `packages/translate/src/held-types.ts` (the pass that gives each value the type it is held at asks the Effect adapter for the channels of a computation and for the value a row hands to its callback). |
> | Change History | 1.21 (2026-12-19): CCR-EL-314 — T-P6-54 (H-17 / D-17, realm.8; EL-COMP-007 revision 1.32 §10): INV-EL-015's count becomes eight, `a:realm.1` … `a:realm.8`; the eighth assumption is that a run's local-time operations read one host time-zone offset function, unchanged during the run, with LocalTime and UTC as ECMA-262 §21.4.1.25-26 specify, and a local-time member call of `Date` records a located `a:realm.8.<name>.<n>`. |
> | Change History | 1.20 (2026-12-18): CCR-EL-341 — T-P5-17 (ADR-EL-016; EL-BEH-007 revision 1.4): INV-EL-021's closed list of core seams gains `packages/front/src/extract.ts` (it collects the Effect adapter's located sequential-only assumption `a:effect.sequential.<name>`, `effectAssumptions`, EL-COMP-011 §7). |
> | Change History | 1.19 (2026-12-18): CCR-EL-312 — T-P6-52 (H-17 / D-17, realm.7; EL-COMP-007 revision 1.28 §10): INV-EL-015's count becomes seven, `a:realm.1` … `a:realm.7`; the seventh assumption is a value typed `Date` (by origin, the ES-lib `Date`) has a [[DateValue]] slot and this realm's %Date.prototype% on its chain, and a member call on a `Date` that is not a fresh `new Date(…)` records a located `a:realm.7.<name>.<n>`. |
> | Change History | 1.18 (2026-12-18): CCR-EL-337 — T-P5-12 (ADR-EL-016, ADR-EL-014): INV-EL-021's closed list of core seams gains `packages/front/src/index.ts` (the front end's package barrel re-exports the adapter's `schemaInputDomains`, so the CLI records each schema input domain). |
> | Change History | 1.17 (2026-12-18): CCR-EL-336 — T-P5-15: INV-EL-022 holds the governed version range of EL-COMP-001: a declaration of an `effect` package outside the registry entries' `packageRange` (`4.x`) is never matched to a row and is refused `TSL-E408`, located; its **Source** names `packages/front/src/registry/index.ts` (`admitsPackageVersion`) and `origin.ts#declarationPackage`, and its **Enforcement** gains `packages/front/test/t-p5-15-effect-version-policy.test.ts`. |
> | Change History | 1.16 (2026-12-17): CCR-EL-334 — T-P5-11 (ADR-EL-014, ADR-EL-016): INV-EL-021's adapter gains `packages/drt/src/effect-gate.ts` (the DRT gate of an Effect run: port-reply sampling, channel capture, classification) and its closed list of core seams gains `packages/drt/src/run.ts` (an Effect function's cases are run through that gate), nineteen seams in all; `tests/t-p5-08-adapter-boundary.test.ts` holds both lists. |
> | Change History | 1.15 (2026-12-17): CCR-EL-330 — T-P5-08: INV-EL-021, INV-EL-022 and INV-EL-023 give ADR-EL-016 its enforced invariants (the core models no library and reaches the Effect adapter only at a closed list of eighteen core seams, each calling the adapter or reading an Effect model id, none recognising a source name; an Effect construct is lowered by an adapter row matched by origin, or refused, located, never an opaque external; an exception raised while an Effect runs is a defect, never a typed failure), each naming its source and its enforcing gate: the new boundary test `tests/t-p5-08-adapter-boundary.test.ts`, the adapter's vitest suites, check-steps 50, 51 and 72, and REQ-EL-011 BDD-S40, BDD-S66, BDD-S67. INV-EL-022 states the version-range check it does not yet hold (T-P5-15). |
> | Change History | 1.14 (2026-12-10): CCR-EL-286 — T-PS-25: INV-EL-011 states its limit. The judges re-derive every level from the facts a document records and cannot authenticate the facts; one recorded fact is itself a level word: an `smt-analyze/4` row for a `spec` query whose replay returned records its confirmation only as its verdict (`recordedConfirmation`, `packages/cli/src/claims.ts`), because that confirmation rests on the ensures clauses the document does not carry. Such a row relabelled `unconfirmed` → `REFUTED` with its summary re-summed passes `claimInvariants`; the defence is check-step 90's fresh pipeline. Every other replayed row's confirmation is re-derived from its facts (a replay that threw confirms; a returned `no-fail` replay confirms iff its result is not a safe integer) and a disagreeing verdict word is a violation naming the row. The "no level from a producer's own label" sentence is narrowed to that exception; no format change (D-10 §8 allows no further `smt-analyze` bump). |
> | Change History | 1.13 (2026-12-01): CCR-EL-274 — T-P2-61: INV-EL-016's lowering citation drops `loopWrites` (the `Loop.run`-loop refusal of `TSL-E505` is gone: a loop in a carrying `try` runs at its error type) and names `iterationTag`. |
> | Change History | 1.12 (2026-12-01): CCR-EL-269 — T-P4-09: INV-EL-018, INV-EL-019 and INV-EL-020 give ADR-EL-014 its enforced invariants (a DRT case passes only when both sides agree through `tsl-value/0`, outside the model counted and held to the pin; `tsl-value/0` has one canonical document per value and both sides decode it alike; DRT evidence is reproducible from its seed), each naming its source, the defect class it forecloses and its enforcement (check-step 80-drt-pr, the vitest phase, `scripts/drt-mutation.mjs`, REQ-EL-014 BDD-S62..S65). |
> | Change History | 1.11 (2026-12-01): CCR-EL-267 — T-P2-17: INV-EL-016 and INV-EL-017 give ADR-EL-010 and ADR-EL-013 their enforced invariants (a translated loop keeps its JavaScript control flow or is refused; regeneration never overwrites a hand-written file and the generated tree is reproducible), with the lowering and the tree writer that enforce them, the vitest phase, check-steps 53, 74 and 77, and REQ-EL-012 scenarios BDD-S57..S60; the axiom half of ADR-EL-013 is INV-EL-003's, whose **Related** line now names BEH-EL-020 and ADR-EL-013 (BDD-S61).<br>1.10 (2026-12-01): CCR-EL-263 — T-P3-09: INV-EL-013..015 give ADR-EL-012 its enforced invariants (no translated mutation observable through another reference; no object identity and no inexact reflection modelled; every extracted module states the realm it assumes), with the passes that enforce them, the vitest phase and step 72, and REQ-EL-011 scenarios BDD-S52..S56.<br>1.9 (2026-12-01): CCR-EL-257 — T-PS-24: INV-EL-011 and INV-EL-012 **Enforcement** name their acceptance scenarios, REQ-EL-013 BDD-S46..S51 (`features/ts_lean_analyze.feature`, the real `ts-lean analyze` and `ts-lean report` on `fixtures/analyze-claims/`), replacing the T-PS-24 pointer.<br>1.8 (2026-11-30): CCR-EL-255 — T-PS-09: INV-EL-011/012 give ADR-EL-015 its enforced invariants (every recorded claim level re-derivable from its evidence, PROVEN only from the kernel; a solver answer never stronger than its replay and its bound), with the merge gate (check-step 90) and the tests that enforce them. |
> | Change History | 1.7 (2026-10-06): CCR-EL-210 — T-OUT-06 deletes `packages/translate/test/load.test.ts` with its subject `loadProgram` (no production caller); INV-EL-008's enforcement citation now names `packages/tsir/test/version.test.ts`, which pins the same schema-version refusals and the strict decode. |
> | Change History | 1.6 (2026-10-04): CCR-EL-187 — T-PIPE-02: the kernel audit program behind INV-EL-003 lives in `packages/cli/src/lean/kernel-audit.ts` (the Lean toolchain module, D-07/D-12) and `scripts/check-lean-axioms.mjs` prints the findings of `auditLibrary`; no invariant changed. |
> | Change History | 1.5 (2026-09-30): CCR-EL-170 — T-P2-43 closes GAP-EXTRACT-PROJECT-ERRORS under INV-EL-010: `ts-lean extract` and `ts-lean verify` extract through `extractTypeValid` (`packages/cli/src/corpus.ts`), which refuses the project on the front loader's project errors (TSL-E001, TSL-E002) before anything is lowered: exit 2 with the located diagnostics, nothing written (BDD-S38/S39 now assert the contract). |
> | Change History | 1.4 (2026-09-30): INV-EL-003 is decided by the kernel, not the text: every declaration outside the toolchain is replayed through the kernel (read from its own module's `.olean`, re-declarations of another module's constant refused, identical theorem copies each replayed, the copies' name prefix `_tslAuditCopy` reserved), axioms are collected from all of them, and compiler overrides and elaboration-time user code are refused; the source scan follows Lean's lexer (interpolated strings) and reads every module outside the toolchain the library imports; the lakefile check refuses option, native-code, target and root keys under any spelling and follows `[[require]]` dependencies, which must pass it too; the trusted base (the toolchain on disk) and what is out of scope (build-time IO, `LEAN_PATH`/elan overrides) are stated; it now covers every audited library, `TsLeanProofs` included (T-P2-45, CCR-EL-169). |
> | Change History | 1.3 (2026-09-30): INV-EL-008 names the TSIR version range (`tsir/0.1` written, `tsir/0.1` and `tsir/0` read) and the refusal of unknown keys (EL-COMP-005 §8, CCR-EL-161). |
> | Change History | 1.2 (2026-09-28): INV-EL-006..010 give ADR-EL-002/003/004/005/006 their enforced invariants — workspace boundaries, the single TypeScript API import surface, TSIR validation/determinism, origin-only recognition, and type-valid extracted input — with the merge gates that enforce them (CCR-EL-127). |
> | Change History | 1.1 (2026-09-27): INV-EL-001..005 give ADR-EL-007/008/009/011 their enforced invariants — Node grid agreement, fault-channel distinguishability, axiom hygiene, and the monotone-combinator registration — with the Lean gates that enforce them (CCR-EL-108). |
> | Change History | 1.0 (2026-09-22): Initial scaffold — zero invariants, format contract declared (CCR-EL-001). |

---

An invariant is a property that holds for **every execution**, stated together with the mechanism that enforces it. An invariant nobody enforces is a wish (qadi precedent); a bare property statement without **Enforcement** is an inspection defect (Fagan type: omission).

## Entry format

```markdown
## INV-EL-0NN: <property name>
<One-line property statement.>
**Source**: <file + mechanism that structurally enforces it>
**Implication**: <the defect class it forecloses>
**Enforcement**: <test / property / REQ-EL scenario / gate script>
**Related**: [BEH-EL-0NN](./behaviors/NN-*.md), [ADR-EL-0NN](./decisions/NNN-*.md)
```

## Invariants

## INV-EL-001: Grid rows agree with Node
Every committed JsNum, JsString, Array, and collections grid row equals the JavaScript result Node computes for that row at generation time.
**Source**: `lean/TsLean/Tests/Grid*.lean`, generated by `scripts/gen-lean-grids.mjs` from the normative rows of EL-COMP-006/012/014/015
**Implication**: Forecloses silent drift between the verified model and real JavaScript semantics (the EV-04 class of model/program divergence)
**Enforcement**: `pnpm check` steps 49 (`gen-lean-grids --check`) and 51 (`lake build TsLean.Tests`) — a stale or disagreeing grid fails the build
**Related**: [BEH-EL-002](./behaviors/001-tslean-foundation.md), [BEH-EL-003](./behaviors/001-tslean-foundation.md), [ADR-EL-008](./decisions/008-jsnum-checked-safe-integers.md), [ADR-EL-009](./decisions/009-jsstring-utf16-code-units.md)

## INV-EL-002: Array and collections rows agree with Node
Every committed Array, Map, Set, Math, and Object grid row equals the JavaScript result Node computes for that row at generation time.
**Source**: `lean/TsLean/Tests/GridArray.lean`, `lean/TsLean/Tests/GridCollections.lean`, generated from EL-COMP-014/015
**Implication**: Forecloses insertion-order, SameValueZero, and comparator-semantics drift in the collection models
**Enforcement**: `pnpm check` steps 49 and 51, as for INV-EL-001
**Related**: [BEH-EL-001](./behaviors/001-tslean-foundation.md), [ADR-EL-012](./decisions/012-tier1-ownership.md)

## INV-EL-003: Axiom hygiene of the Lean libraries
The audited Lean libraries (`TsLean`, `TsLean.Examples`, `TsLeanCorpus`, `TsLeanCorpus.Oracle`, `TsLeanProofs`) contain no `axiom`, `sorry`, `admit`, `native_decide` or other compiler trust, no declaration the kernel rejects when it is replayed into an environment holding only the Lean toolchain, no axiom declared outside the toolchain, no compiler override (`implemented_by`, `extern`, `export`, `csimp`) and no user code run while they are elaborated or imported; every declaration's axiom basis is within `propext`, `Classical.choice`, `Quot.sound`.
**Source**: `scripts/check-lean-axioms.mjs`: a metaprogram over the BUILT library (`packages/cli/src/lean/kernel-audit.ts`, run by `auditLibrary`) that imports it without running its code, reads every constant from its declaring module's own `.olean` data (a module that re-declares a constant the environment attributes to another module is refused: the import accepts a theorem re-declaring an axiom of the same statement and keeps the first module as owner; identical theorem copies, such as equation lemmas several modules realize, are accepted and each copy is replayed under a fresh name under the reserved prefix `_tslAuditCopy`, and a constant of the library under that prefix is refused), replays every declaration outside the toolchain through the kernel, and collects axioms from all of them; then a source scan (file and line) of the library's files and of every module outside the toolchain the library imports, lexed as Lean lexes (interpolated-string bodies are code, recursively; a string literal whose extent depends on the grammar is scanned under both readings; a file the scan cannot delimit is refused), and a check of `lakefile.toml` that refuses, under any spelling (sub-table, dotted, quoted or escaped key), the keys that pass options or arguments to Lean, load native code, add build targets, change the library's roots; a dependency is allowed only as a `[[require]]` table whose package is located and is itself configured by a `lakefile.toml` passing the same check (a Lean lakefile runs code at configuration time), and its modules are audited and scanned like the package's own
**Implication**: Forecloses unverified claims entering the library and untrusted evaluation masquerading as proof
**Enforcement**: `pnpm check` steps 51, 52, 75, 76 and 80 run the audit after each library's build; any finding fails the gate. A declaration added without kernel checking (`set_option debug.skipKernelTC true`, `addDecl` from a `run_cmd`) is named by the replay. Scope: the trusted base is the Lean toolchain as it is on disk (the running `lean` and the `.olean` files under its `lib/lean`) when the audit runs; code that runs at build time in any module (refused in the scanned sources, but a module is elaborated before it is audited) could alter those files or the built `.olean` files, and the audit sees only the result. The toolchain the gate runs is the one elan resolves for `lean-toolchain`; an overridden `LEAN_PATH`, elan toolchain or `lake` binary is outside this invariant
**Related**: [BEH-EL-004](./behaviors/001-tslean-foundation.md), [ADR-EL-011](./decisions/011-tslean-spec-facade.md), [BEH-EL-020](./behaviors/005-p2-translation.md), [ADR-EL-013](./decisions/013-generated-external-proof-files.md) (REQ-EL-012 BDD-S43, BDD-S61: a proof resting on `sorry` or on a declared axiom is UNPROVEN and fails the audit)

## INV-EL-004: Fault channels are distinguishable
Normal completion (`.ok`), catchable JavaScript exceptions (`.thrown`), uncatchable model failures (`.model`), and divergence (`none`) are four distinct, observable outcomes of `JsResult`, and `tryCatch` catches only `.thrown`.
**Source**: `lean/TsLean/Result.lean` (`JsFault`, `throwJs`, `failModel`, `tryCatch`, `run`)
**Implication**: Forecloses model failures leaking into catchable positions (unsound `try`/`catch`) or exceptions hiding proof obligations
**Enforcement**: `lean/TsLean/Tests/Result.lean` guards (fault distinction, catch soundness, divergence), built by `pnpm check` step 51
**Related**: [BEH-EL-001](./behaviors/001-tslean-foundation.md), [ADR-EL-007](./decisions/007-jsresult-carrier.md)

## INV-EL-005: Monadic combinators are monotone-registered
Every monadic collection combinator that translated recursion may appear inside carries a `@[partial_fixpoint_monotone]` lemma, so a `partial_fixpoint` definition recursing through it compiles.
**Source**: `lean/TsLean/Array.lean` (monotone lemmas), `lean/TsLean/Map.lean`/`Set.lean` (combinators built on registered core surfaces)
**Implication**: Forecloses translated output that fails to compile because a higher-order combinator lacked its monotonicity registration
**Enforcement**: `lean/TsLean/Tests/Array.lean` compiles two `partial_fixpoint` definitions recursing inside `mapM`/`filterM`, built by `pnpm check` step 51; `TsLean.Examples` (step 52) compiles the facade's worked proofs
**Related**: [BEH-EL-001](./behaviors/001-tslean-foundation.md), [BEH-EL-004](./behaviors/001-tslean-foundation.md), [ADR-EL-007](./decisions/007-jsresult-carrier.md), [ADR-EL-011](./decisions/011-tslean-spec-facade.md)

## INV-EL-006: Workspace boundaries hold

Packages depend on each other only through declared `workspace:*`
dependencies, and the Lean libraries import nothing from any package.
**Source**: root `pnpm-workspace.yaml`, per-package `package.json`, the
Lean libraries' own `lakefile.toml`.
**Implication**: forecloses hidden stage coupling that would make the
strangler-fig steps order-dependent (the defect ADR-EL-002 exists to
prevent).
**Enforcement**: `pnpm check` step 60 (`pnpm typecheck:packages` — a
package's files type-check against only its declared deps) and step 10
(`check-plan` workspace lints).
**Related**: [BEH-EL-005](./behaviors/002-p0-extract-pipeline.md), [ADR-EL-002](./decisions/002-workspace-package-layout.md)

## INV-EL-007: One TypeScript API import surface

The unstable `typescript` / `typescript/unstable/*` modules are imported
only by `packages/front/src/tsapi.ts` and the workspace's ambient `*.d.ts`
stubs; the checker is reachable only through `withApi`/`withProject`.
**Source**: `packages/front/src/tsapi.ts` (the adapter's doc comment pins
the rule); the stub `.d.ts` files merge into the compilation instead of
`@types/node`.
**Implication**: forecloses tsgo API drift leaking into front-end modules
and checker-handle lifetime bugs outside the release fences.
**Enforcement**: `pnpm check` step 70 (`check-front-hygiene`, merge-gate
24) and step 60 (the workspace type-checks against the tiny stubs — any
other unstable import fails resolution).
**Related**: [BEH-EL-006](./behaviors/002-p0-extract-pipeline.md), [ADR-EL-003](./decisions/003-ts7-checker-front-end.md)

## INV-EL-008: TSIR artifacts validate and are deterministic

Every TSIR artifact validates against the Effect Schema
(`schemaVersion: "tsir/0.1"`; readers accept `tsir/0.1` and `tsir/0` and
refuse unknown versions and unknown keys, EL-COMP-005 §8), and extraction plus canonical serialization
are byte-identical across processes.
**Source**: `packages/tsir/src/schema.ts` (`decodeTsirProgram`); the
serializer's canonical encoding (sorted keys, 2-space indent, trailing
newline).
**Implication**: forecloses silent contract drift between the front-end
and the translator, and non-reproducible artifacts that would make golden
diffs meaningless.
**Enforcement**: `pnpm check` steps 71 (two-process determinism,
merge-gate 25) and 72 (golden freshness, merge-gate 27); schema rejections
are unit-tested in `packages/front/test/write.test.ts` and
`packages/tsir/test/version.test.ts`.
**Related**: [BEH-EL-007](./behaviors/002-p0-extract-pipeline.md), [ADR-EL-004](./decisions/004-tsir-versioned-contract.md)

## INV-EL-009: Recognition flows only through origin

Library recognition resolves a reference to its declaration origin and
consults the library registry through that Origin; identifier text, import
spellings and idiom names are never recognition inputs. A renamed import
resolves to the same Origin.
**Source**: `packages/front/src/origin.ts` (`resolveOrigin`) +
`packages/front/src/registry/index.ts` (`lookup(origin)`).
**Implication**: forecloses idiom-name recognition re-entering the new
pipeline (the failure mode ADR-EL-001 bans; review I-series).
**Enforcement**: `pnpm check` step 70 (`check-front-hygiene`
no-text-based-recognition rules, merge-gate 24);
`packages/front/test/origin.test.ts`; REQ-EL-011 scenario BDD-S40 (a
renamed Effect import resolves through origin via `ts-lean extract`).
**Related**: [BEH-EL-008](./behaviors/002-p0-extract-pipeline.md), [ADR-EL-005](./decisions/005-recognize-by-declaration-origin.md)

## INV-EL-010: Extracted input is type-valid

Error-category TypeScript diagnostics refuse the affected input, the
fixture type baseline stays empty, `strict` is required in every verified
project, and advisory diagnostics never enter recorded artifacts.
**Source**: `packages/front/src/project.ts` (`strictOptionError`,
`errorFromTypeScript`, the empty `fixtures/type-baseline.json`); the
golden manifest's advisory exclusion (T-P0-14, review I4).
**Implication**: forecloses verifying ill-typed programs and advisory
churn destabilizing goldens.
**Enforcement**: `pnpm check` step 12 (`check-fixture-types`, merge-gate
14 — baseline must stay empty) and step 72 (goldens exclude advisories,
merge-gate 27). The CLI refuses a project with project errors: `ts-lean
extract` and `ts-lean verify` extract through `extractTypeValid`
(`packages/cli/src/corpus.ts`), which throws on `loaded.errors` (TSL-E001,
TSL-E002) before anything is lowered, so the command exits 2 with the
located diagnostics and writes nothing (REQ-EL-011 BDD-S38/S39,
`packages/cli/test/extract.test.ts`, `verify.test.ts`). The gap recorded as
GAP-EXTRACT-PROJECT-ERRORS (T-P0-16, 2026-09-28) is closed by T-P2-43
(CCR-EL-170).
**Related**: [BEH-EL-009](./behaviors/002-p0-extract-pipeline.md), [ADR-EL-006](./decisions/006-type-valid-input-only.md)

## INV-EL-011: Every recorded claim level is re-derivable from its evidence

Every claim level an evidence document records (`tsl-report/1`,
`smt-analyze/4`, `tsl-drt-report/2`, `tsl-claims/1`) equals the level the
judges of `packages/cli/src/claims.ts` derive from the evidence the document
records; PROVEN is derived only from a kernel-checked theorem whose axioms are
within {propext, Classical.choice, Quot.sound}, and no level is derived from a
producer's own label, apart from the one recorded fact that is a level word,
stated below.
The limit (T-PS-25, CCR-EL-286): the judges re-derive levels from the facts a
document records; they cannot authenticate the facts themselves. A forged
fact (a replay record, a kernel or axiom record, a DRT count) is outside this
invariant's scope, and so is one fact that IS a level word: the confirmation
of an `smt-analyze/4` row for a `spec` query whose replay returned, recorded
only as its verdict, `REFUTED` versus `unconfirmed` (`recordedConfirmation`
in `claims.ts`). That confirmation rests on the function's ensures clauses,
which the document does not carry, so no recorded fact can check the word,
and a fact added for it (the violated clause, say) would be one more producer
label. Such a row relabelled `unconfirmed` → `REFUTED` whose summary is
re-summed therefore passes `claimInvariants`, and `ts-lean report` headlines
it REFUTED (and fails its verdict). Every other replayed row's confirmation
is re-derived from its recorded facts, the way the replay decided it, and a
verdict word that disagrees is a violation naming the row: a replay that
threw (`replayStatus` `thrown`) confirms, and a returned `no-fail` replay
confirms iff its recorded result is not a safe integer (`result.actual` is
neither an `{int}` within ±(2^53 − 1) nor `{negZero: true}`: `-0` is a safe
integer, as `Number.isSafeInteger` in the replay judges it). What the judges also bind around the
word: the replay record a REFUTED row needs (input and result), a
`replayStatus` that ran (`ok` or `thrown`) and every summary count. The
defence against a forged fact is re-running the producer: check-step 90's
no-argument mode builds the combined report from a fresh `verify`, `analyze`
and `drt` run, never from a document it was given.
**Source**: `packages/cli/src/claims.ts` (`judgeTheorem`, `judgeSpec`,
`judgeFidelity`, `judgeAssumption`, `headline`, `claimInvariants`), the only
module that names a level; `ts-lean verify` (`validateReport`), `ts-lean
analyze` and `ts-lean report` run `claimInvariants` on their document and
write nothing when it fails.
**Implication**: forecloses a false claim level: a PROVEN over `sorryAx` or an
unreplayed kernel, a REFUTED without a replay record that ran or
against what its recorded `thrown` or `no-fail` replay re-derives (the
confirmation word of a returned `spec` replay is the limit above), a Z3 or DRT
result reported as PROVEN, a forged row status or summary count, a stale
module presented as current, and a contradiction resolved silently.
**Enforcement**: `pnpm check` step 90 (`scripts/check-report-claims.mjs`:
builds the corpus's combined `tsl-claims/1` report from verify, analyze and
drt and re-judges every level); `packages/cli/test/claims.test.ts` (the judges
as evidence tables and the tampering rows), `packages/cli/test/verify.test.ts`
(a theorem hand-edited to PROVEN over `sorryAx` is refused), `packages/cli/test/report.test.ts`;
REQ-EL-012 scenarios BDD-S41 (PROVEN), BDD-S43 (`sorry` is UNPROVEN) and
BDD-S45 (no proof, no claim); REQ-EL-013 scenario BDD-S51 (`ts-lean report`
fails an `smt-analyze/4` whose summary counts an unconfirmed function as
REFUTED, naming the re-judged count, and keeps the re-derived `unconfirmed`);
the limit and the re-derivations are pinned by
`packages/cli/test/claims.test.ts` ("a row relabelled unconfirmed -> REFUTED
(T-PS-25)", "a row whose replay facts decide its confirmation (T-PS-25)").
**Related**: [BEH-EL-010](./behaviors/003-claim-levels.md), [BEH-EL-012](./behaviors/003-claim-levels.md), [ADR-EL-015](./decisions/015-claim-levels-and-untrusted-z3.md)

## INV-EL-012: A solver answer is never stronger than its replay and its bound

A solver counterexample is REFUTED only when its replay on the real
TypeScript confirmed it (the TS side `ok` or `thrown`, the requires satisfied);
an `unsat` answer is at most BOUNDED(N) at its depth; a timeout, an `unknown`
answer, an unsupported form or an unhonoured bound is `unknown`; the Lean
oracle's answer on a replay never changes the solver query's level (a TS/Lean
disagreement makes the declaration's fidelity REFUTED instead, witness source
`smt-replay-oracle`, through `judgeFidelity`).
**Source**: `packages/smt/src/reify.ts` (`replayCounterexample` behind the
`ReplayTarget` port: decoding, the requires check, `confirmed` read from the
TS side's status); `packages/cli/src/claims.ts` (`judgeSpec`: REFUTED only from
a confirmed replay record, BOUNDED only when every query is bounded);
`packages/cli/src/commands/analyze.ts` (`queryEvidence` maps the solver's
facts to evidence with no level).
**Implication**: forecloses Z3 acting as a proof or a refutation authority: a
spurious counterexample of an over-approximating encoding reported as a bug,
a solver timeout reported as a bound, and a bounded result reported as a
theorem.
**Enforcement**: `packages/smt/test/replay-rules.test.ts` (the confirmation
rules over a scripted target), `packages/cli/test/analyze.test.ts` (the bench
entry verdicts, a record saying `confirmed` with a status that did not run
never confirms), `packages/cli/test/claims.test.ts` (`judgeSpec`); `pnpm
check` step 90 re-judges the corpus's `smt-analyze/4` rows, including the
intended refutation of `fixtures/apps/spec-claims.ts`; REQ-EL-013 scenarios
(`features/ts_lean_analyze.feature`, the real `ts-lean analyze` on
`fixtures/analyze-claims/`) BDD-S46 (a replay-confirmed counterexample is
REFUTED with its witness), BDD-S47 (an unreproduced havoc counterexample is
`unconfirmed`, never REFUTED or BOUNDED), BDD-S48 (every planned query `unsat`:
BOUNDED at the depth; the judged BOUNDED(3) headline is asserted in BDD-S51), BDD-S49 (a solver timeout is `unknown`, never BOUNDED)
and BDD-S50 (a reachable model escape is `unknown`).
**Related**: [BEH-EL-011](./behaviors/003-claim-levels.md), [ADR-EL-015](./decisions/015-claim-levels-and-untrusted-z3.md)

## INV-EL-013: No translated mutation is observable through another reference

Every update an extracted declaration performs is to a place its function
uniquely owns: an unescaped local allocation rebound by its one owner, or a
parameter of a backward function proven uniquely owned at every call site
whose post-state the caller rebinds on both the normal and the throw channel;
every other mutation (after escape or move, of a shared or borrowed value, of
a captured local, of an array inside its own loop, by a receiver-mutating
built-in on non-fresh storage, by an interior assignment other names may see)
leaves its declaration refused with a located `TSL-E3xx` diagnostic.
**Source**: the lowering's refusals — `packages/front/src/lower/receiver-mutation.ts`
(`TSL-E313`, `TSL-E314`), `packages/front/src/lower/expr/lambda.ts` (the capture
checks of the lambda lowering, `TSL-E302`: `lateCapturedWrite` and
`assignedIdentifiers` from `packages/front/src/ownership/captures.ts`, then
`foreignWrite` over the lowered body); the ownership
passes `extractProgram` runs to a fixpoint (EL-COMP-007 §13) —
`packages/front/src/ownership/local.ts` (`analyzeLocalMutation`: `TSL-E300`,
`TSL-E306`) and `packages/front/src/ownership/params.ts`
(`analyzeParamOwnership`: `TSL-E301`, `TSL-E307`); the translator's
`packages/translate/src/backward-mode.ts`, which emits a parameter-writing
function only in backward mode and refuses any other (`TSL-E501`).
**Implication**: forecloses the stale alias: a functional update that rebinds
one name while another name, an element, a closure or the caller keeps the
value from before (spec 007 §3, §4, §4a, §7–§9 counterexamples), and a
partial mutation dropped on the throw path.
**Enforcement**: the vitest phase of `pnpm check`:
`packages/front/test/ownership-corpus.test.ts` (one negative fixture per
counterexample of `fixtures/ownership/`, its exact codes in production
extraction and with the lowering refusals off, and a safe variant per rule
that extracts), `ownership-local.test.ts`, `ownership-params.test.ts`,
`ownership-integration.test.ts`, `receiver-mutation.test.ts`,
`capture-read.test.ts`, `block-lambda.test.ts`;
`packages/translate/test/backward-mode.test.ts` (backward emission, the
throw-channel post-state, and `TSL-E501` for a written parameter not proven
uniquely owned); REQ-EL-011 scenarios BDD-S52 (an interior assignment to a
record another local holds is `TSL-E314`, the unaliased local update
extracts) and BDD-S53 (a callback incrementing a captured counter is
`TSL-E302`, a fold extracts).
**Related**: [BEH-EL-013](./behaviors/004-tier1-ownership.md), [ADR-EL-012](./decisions/012-tier1-ownership.md)

## INV-EL-014: No object identity and no inexact reflection is modelled

No extracted declaration compares non-primitive operands with `===`/`!==`,
keys a `Map` or a `Set` by a non-primitive type, or searches for a
non-primitive value with `includes`/`indexOf`/`lastIndexOf`; and no extracted
declaration reflects (`Object.keys`/`entries`/`values`, spread, `JSON.stringify`,
`for…in`) over a value whose runtime key set is not provably its static type,
unless the parameter is a declared exact boundary recorded as the ASSUMED
`a:exact.<fn>.<param>` or the spread's reliance on realm assumption 6 is
recorded as `a:realm.6.<name>.<n>`.
**Source**: `packages/front/src/ownership/identity.ts`
(`isPrimitiveIdentityType`, `checkIdentityEquality`: `TSL-E303` at the
lowering; `checkIdentityKey`), `packages/front/src/ownership/integrate.ts`
(`identityKeyViolations`: `TSL-E304`), `packages/front/src/ownership/exact.ts`
(`analyzeExactness`, `nonRecordFlow`, `missingOnWidening`: `TSL-E305`, produced
on every program), `packages/front/src/specs.ts` (`collectExactBoundaries`).
**Implication**: forecloses the flipped observation: two equal records equal in
the model and distinct in JavaScript (or one alias distinct after a copy), a
`Set` of records deduplicated structurally, and a key count, entry list or
serialisation that misses an excess runtime key.
**Enforcement**: the vitest phase of `pnpm check`:
`packages/front/test/ownership-corpus.test.ts` (the E303, E304 and E305
fixtures and their safe variants), `ownership-identity.test.ts`,
`ownership-exact.test.ts`, `reflective-reads.test.ts`; REQ-EL-011 scenarios
BDD-S54 (record `===` is `TSL-E303`, record `includes` is `TSL-E304`, a
primitive field comparison extracts) and BDD-S55 (`Object.keys` of a record
parameter is `TSL-E305`, a field read extracts).
**Related**: [BEH-EL-014](./behaviors/004-tier1-ownership.md), [BEH-EL-015](./behaviors/004-tier1-ownership.md), [ADR-EL-012](./decisions/012-tier1-ownership.md)

## INV-EL-015: Every extracted module states the realm it assumes

Every TSIR module carries the nine realm assumptions `a:realm.1` … `a:realm.9`
(kind `realm`) with the verbatim notes of EL-COMP-007 §10, the verification
report's assumption register lists them, and every structurally enforceable
realm violation (a reflected realm operation, an accessor, `valueOf`,
`toString` or `[Symbol.toPrimitive]` member of a data type, the implicit
ToString of a non-primitive operand, shared mutable state across `await`)
refuses its declaration instead of being modelled.
**Source**: `packages/front/src/extract.ts` (`extractProgram` pushes
`realmAssumptions(span)` into every module's assumptions),
`packages/front/src/ownership/realm.ts` (`REALM_ASSUMPTIONS`,
`realmAssumptions`, `realmOperationRefusal`, `accessorRefusal`:
`TSL-E310`), `packages/front/src/lower/expr/to-string.ts` (`refuseImplicitToString`:
`TSL-E219`), `packages/front/src/adapters/async.ts`
(`crossAwaitStateRefusal`: `TSL-E308`); `packages/cli/src/commands/verify.ts`
(the assumption register: realm rows of kind `realm`).
**Implication**: forecloses a verdict that silently depends on the realm: a
proof about a model that a patched built-in, a Proxy, a getter or an
interleaved `await` would contradict, with nothing in the report saying so.
**Enforcement**: `pnpm check` step 72 (the TSIR goldens carry the nine
assumptions of every module) and the vitest phase:
`packages/front/test/ownership-realm.test.ts` (the nine notes equal the
verbatim list of spec 007 §10, stable ids, the reflected operations and
accessor members refused), `ownership-corpus.test.ts` (the E308 and E310
fixtures), `adapter-async.test.ts`, `lower-expr.test.ts` (`TSL-E219`),
`packages/cli/test/verify.test.ts` (realm, realm-6, realm-7 and realm-8 reliance rows of the
register); REQ-EL-011 scenario BDD-S56 (`Reflect.get` is `TSL-E310`, and the
written `program.tsir.json` states the nine assumptions verbatim, in order).
**Related**: [BEH-EL-016](./behaviors/004-tier1-ownership.md), [ADR-EL-012](./decisions/012-tier1-ownership.md)

## INV-EL-016: A translated loop keeps its JavaScript control flow, or is refused

Every loop the translator emits computes what the JavaScript loop computes:
a `for…of` over a collection it lists exactly (today an array or a set) is a
Lean `for` over its elements, in JavaScript iteration order; every
other loop is one `TsLean.Loop.run` call whose non-termination is `none`,
never a value; a `return`, `break` or `continue` that leaves an iteration or a
`try` block reaches its JavaScript target as an outcome; and the control flow
no lowering preserves (a jump out of `finally`, a `try` the carried state
cannot carry, an unrestructurable `switch` `break`, live iteration over an
array the body mutates, a `for…of` over a value it cannot list) refuses its
declaration instead of being approximated.
**Source**: `packages/translate/src/stmt.ts` (`emitForOf`: the Lean `for`, or
`Loop.run` over the rest of the list when a labelled jump from a nested loop
leaves it; `emitLoop` and `runLoop`: `while`/`do…while`/`for (;;)` as
`TsLean.Loop.run` over the carried locals; `jumpLines` and `dispatch`: the
outcome of a jump and its re-dispatch, with the `TSL-E504` and `TSL-E506`
refusals; `emitTry`, `carriedTry`, `iterationTag`: the carried `try`, a
`Loop.run` loop inside it, and `TSL-E505`), `packages/translate/src/expr.ts` (`iterableList`: the listed
collections, `TSL-E500` for any other `for…of` iterable),
`packages/translate/src/funs.ts` (recursion as `partial_fixpoint`, no
termination synthesis), `lean/TsLean/Loop.lean` (`run`, `Step`, `Ctl`,
`monotone_run`, `run_eq_none_of_invariant`), and
`packages/front/src/ownership/local.ts` (`analyzeLocalMutation`: `TSL-E306`).
**Implication**: forecloses a proof about a loop that does not exist in the
program: a dropped or re-ordered iteration, a jump that lands in the wrong
frame, a carried local lost on the throw path, a non-terminating loop given a
value, or a live iteration modelled as a snapshot.
**Enforcement**: the vitest phase of `pnpm check`:
`packages/translate/test/loops.test.ts` (every loop shape of the T-P2-32 and
T-P2-33 fixtures built by the real Lean compiler and agreeing with a fresh
Node run, `forever(1)` proved `none`, and the pre-fix answers rejected by the
same probe), `packages/translate/test/stmt.test.ts` (the `Loop.run` and Lean
`for` shapes, outcome re-dispatch, `TSL-E504`/`TSL-E505` refusals),
`packages/translate/test/funs.test.ts` (`partial_fixpoint`),
`packages/front/test/ownership-local.test.ts` and `ownership-corpus.test.ts`
(`TSL-E306`); `pnpm check` step 53 (the emitted loop examples equal the
translator's output and Node agrees with their proved statements,
`lean/TsLean/Examples/EmittedLoopProofs.lean`) and steps 74/75 (the corpus
loops regenerate and build); REQ-EL-012 scenarios BDD-S57 (a `for…of` is a
Lean `for`, a theorem about it PROVEN), BDD-S58 (a `while` is a
`TsLean.Loop.run` whose divergence is PROVEN) and BDD-S59 (`TSL-E504` refuses
only its declaration).
**Related**: [BEH-EL-017](./behaviors/005-p2-translation.md), [BEH-EL-018](./behaviors/005-p2-translation.md), [ADR-EL-010](./decisions/010-loop-lowering.md)

## INV-EL-017: Regeneration never overwrites a hand-written file, and the generated tree is reproducible

A write of a generated Lean tree changes only files the translator generates:
a hand-written file, a hand-written root module or a symbolic link on a path
it would write or remove refuses the whole write before anything is written;
`ts-lean verify` never reuses a workspace whose Lake configuration it did not
generate; proofs live in a separate library the translator never writes; and
the committed corpus Lean equals a fresh translation of the committed TSIR
goldens, byte for byte.
**Source**: `packages/cli/src/corpus.ts` (`writeLeanTree`, with
`generatedShape`, `generatedRootShape` and `GENERATED_LEAN_MARKER`: the
ownership test and the refusal; `compareTree`: the orphans it may remove),
`packages/cli/src/lean/workspace.ts` (`checkWorkspace`,
`WORKSPACE_LAKEFILE_HEADER`), `packages/cli/src/pipeline/target.ts` (verify's
`translate` step writes through `writeLeanTree` and fails on its refusal),
`packages/cli/src/commands/translate.ts` (`ts-lean translate --out`, the same
writer), `scripts/gen-corpus-lean.mjs` and `scripts/check-regeneration.mjs`
(the byte-compare).
**Implication**: forecloses the loss of reviewed hand-written work to a
regeneration, a hand edit of a generated file surviving unnoticed, and a
stale generated file that no longer matches its TSIR.
**Enforcement**: `pnpm check` steps 74 and 77 (`gen-corpus-lean.mjs --check`:
the committed `lean/TsLeanCorpus/**` equals a fresh translation, an orphan or
a hand edit fails) and the vitest phase: `packages/cli/test/verify.test.ts`
("ts-lean translate beyond the corpus": a hand-written module, an edited
generated file, a file claiming "do not edit", a hand-written root module and
a symbolic link are each refused with nothing written; orphans removed),
`packages/cli/test/pipeline.test.ts` (a workspace verify did not generate is
refused); REQ-EL-012 scenario BDD-S60 (a hand-written
`TsLeanProject/Notes.lean` in the workspace fails `translate`, skips the rest,
and is unchanged).
**Related**: [BEH-EL-019](./behaviors/005-p2-translation.md), [ADR-EL-013](./decisions/013-generated-external-proof-files.md)

## INV-EL-018: A DRT case passes only when both sides agree through `tsl-value/0`

A case of the DRT gate counts as agreement only when Node (the real
TypeScript) and `tsl-oracle` (the generated Lean) completed the same way with
values, and declared post-state, equal under the `tsl-value/0` comparison;
every other case is outside the model (counted by reason, never a pass, held
to the outside pin), a divergence, or a harness failure, and the gate fails
on any divergence, flaky divergence, harness failure, outside drift or stale
pin.
**Source**: `packages/drt/src/run.ts` (`runDrt`, `classifyCase`: one bucket
per case; the re-run of a timed-out or crashed case with six times the
budget; `finalizeReport`: the verdict; `outsideDrift`: the pin),
`packages/drt/src/compare.ts` (`classify`, `compareValues`: the outcome pair,
the value and post-state comparison, the Node-side observations),
`packages/drt/src/tsrunner.ts` (the Node capture, runner faults),
`packages/drt/src/arbitrary.ts` (`argumentsArbitrary`: inputs that inhabit
the declared types, with the §8.7 generator power), and
`packages/cli/src/commands/drt.ts` (`ts-lean drt`: exit 1 on a failed gate,
`--pin`).
**Implication**: forecloses a translation or built-in model that computes
something other than the TypeScript on a reachable input passing the gate:
an unequal value, a thrown-versus-returned mismatch, an unequal post-state, a
Node value the model erases, a protocol fault silently paired, and a defect
whose only effect is a model failure where the translator used to answer.
**Enforcement**: `pnpm check` step 80 (`80-drt-pr`: `ts-lean drt --profile
pr --pin .reports/tsl/drt/pr.json` over every exported corpus declaration,
merge-gate 36) and the vitest phase: `packages/drt/test/run.test.ts` and
`compare.test.ts` (the buckets and comparison rules on a fake oracle),
`packages/cli/test/drt-gate.test.ts` (the real oracle behind a mutating
proxy: a wrong integer, a flipped boolean, a dropped element each fail the
gate; model failures are outside; protocol violations are harness failures;
the pin), `packages/cli/test/drt-post-state.test.ts`,
`packages/drt/test/arbitrary.test.ts`; the harness mutation check
`scripts/drt-mutation.mjs` (TSL-S3, `.reports/tsl/drt/mutation.json`: every
mutant killed or a registered equivalence); REQ-EL-014 scenarios BDD-S62
(agreement passes), BDD-S63 (a wrong result is a confirmed divergence),
BDD-S64 (a model failure is outside, never a pass, and fails the pinned
gate) and BDD-S65 (a protocol violation is a harness failure).
**Related**: [BEH-EL-021](./behaviors/006-p4-drt.md), [BEH-EL-023](./behaviors/006-p4-drt.md), [ADR-EL-014](./decisions/014-differential-random-testing-gate.md)

## INV-EL-019: `tsl-value/0` has one canonical document per value, and both sides decode it alike

Every modelled value has exactly one canonical `tsl-value/0` document; the
TypeScript and Lean encoders write it, both decoders refuse every
non-canonical or malformed document on the shared reject list, and the two
round-trip laws hold (`fromJson(toJson(v)) ≡ v`; `toJson(fromJson(j))`
byte-equal to `j`); the comparator applies only the equivalences of
EL-COMP-009 §2 and §7.4.
**Source**: `packages/tsir/src/value.ts` (`toJson`, `fromJson`,
`isCanonical`, `resolveShared`: the one shared-reference substitution, and
the value forms `ValueCodec.form`), `lean/TsLean/Value.lean` (`toJsonWith`,
`decodeJson`, `fromJsonWith`), `packages/drt/src/compare.ts`
(`compareValues`: the equivalences and the strict comparison).
**Implication**: forecloses a difference erased in transit (`-0`, NaN, the
infinities, `undefined` against absence, a lone surrogate, a digit beyond
the safe range, identity), a string read back as a number sentinel, and two
decoders that disagree on a document, any of which would make a divergence
look like agreement.
**Enforcement**: the vitest phase: `packages/tsir/test/value.test.ts` (the
golden corpus `value.golden.json` and its `rejects` list),
`value.property.test.ts` (both laws, fast-check), `value.codec.test.ts`,
`packages/drt/test/compare.test.ts`; `pnpm check` step 51 (`lake build` of
`lean/TsLean/Tests/Value.lean`, one `#guard` per golden case and per reject,
kept fresh against the corpus by the vitest phase); REQ-EL-014 scenario
BDD-S63 (a result differing only in its integer digits is a divergence).
**Related**: [BEH-EL-022](./behaviors/006-p4-drt.md), [ADR-EL-014](./decisions/014-differential-random-testing-gate.md)

## INV-EL-020: DRT evidence is reproducible from its seed

A DRT report and its divergence list are deterministic functions of the run
seed, the cases per declaration and the corpus TSIR: each declaration draws
from its own derived seed, neither file holds a timing, the result does not
depend on the order, lanes or processes of the run, and every reported
divergence was reproduced on fresh processes before it was reported and is
re-run exactly by its replay command.
**Source**: `packages/drt/src/run.ts` (`functionSeed`: the per-declaration
seed; `investigate`: confirmation on a fresh worker and oracle, shrinking by
fast-check replay, the `replay` command; `mergeReports`: shards of other run
parameters or other `modules` refused; `BLIND_SPOTS`),
`packages/cli/src/commands/drt.ts` (the report and `divergences.json`
without timings; `--bench` writes timings elsewhere),
`packages/cli/src/pipeline/drt-corpus.ts` (`profileCases`: cases per
declaration from the whole corpus, so `--only` replays exactly them).
**Implication**: forecloses a divergence nobody can reproduce, a flaky
answer reported as a translation defect or silently dropped, a TESTED claim
whose cases cannot be re-run, and a committed pin that changes with the
machine or the lane count.
**Enforcement**: the vitest phase: `packages/cli/test/drt-gate.test.ts`
("determinism": the report byte-identical across runs and lane counts; a
seeded bug found with any seed; a shrunk minimal input that still diverges;
a non-reproducing divergence `flaky`), `packages/cli/test/drt.test.ts`
(cases per declaration over the whole corpus), `packages/drt/test/run.test.ts`;
`pnpm check` step 80 (the pinned report of the same seed); REQ-EL-014
scenarios BDD-S62 (a second run writes the report byte for byte) and BDD-S63
(the replay command reproduces the confirmed divergence).
**Related**: [BEH-EL-024](./behaviors/006-p4-drt.md), [ADR-EL-014](./decisions/014-differential-random-testing-gate.md)

## INV-EL-021: The core models no library; the Effect adapter is reached only at a closed list of core seams

The TSIR schema has no node kind specific to a library: a library construct
is a `libCall`, a `genBlock` or a `lib` type keyed by its library model id.
Outside the Effect adapter's own modules, only a closed list of core seams
reaches Effect: imports or re-exports an adapter module, spells an Effect
model id (`pkg:effect/…`) or `TsLean.Lib.Effect`, spells an Effect adapter
code (`TSL-E400`–`TSL-E405`), imports a binding named after Effect, or
spells the string literal "Effect" (comments aside); each seam calls the
adapter or reads a model id, and none recognises a source name. Only the
front-end adapter names the `effect` package's declaration files; the
namespace `TsLean.Lib.Effect` is declared in its own module, no module of
the foundational Lean library imports it (the umbrella `lean/TsLean.lean`
builds it), and it imports only core modules.
**Source**: `packages/tsir/src/schema.ts` (the node kinds; `genBlock.lib`);
the adapter: `packages/front/src/adapters/effect.ts`,
`packages/front/src/registry/effect.ts` (`EFFECT_ROWS`),
`packages/translate/src/effect.ts`, `packages/translate/src/effect-types.ts`, `packages/drt/src/effect.ts`,
`packages/drt/src/effect-gate.ts`, `lean/TsLean/Lib/Effect.lean`; the core seams (BEH-EL-025 gives the reason
of each): `packages/front/src/lower/expr/call.ts`,
`packages/front/src/lower/expr/field.ts`,
`packages/front/src/lower/expr/index-read.ts`,
`packages/front/src/lower/expr/union-key.ts`,
`packages/front/src/lower/expr/var.ts`,
`packages/front/src/lower/expr/wider-record.ts`,
`packages/front/src/lower/expr/yield-star.ts`,
`packages/front/src/lower/gen.ts`,
`packages/front/src/lower/stmt.ts`, `packages/front/src/lower/module.ts`,
`packages/front/src/types/classes.ts`, `packages/front/src/types/collect.ts`,
`packages/front/src/types/structural.ts`, `packages/front/src/types/map-type.ts`,
`packages/front/src/ownership/external.ts`, `packages/front/src/no-prototype.ts`,
`packages/front/src/diagnostics.ts`,
`packages/front/src/index.ts`, `packages/front/src/extract.ts`,
`packages/translate/src/expr/call.ts`, `packages/translate/src/expr/emit.ts`,
`packages/translate/src/expr/ext-call.ts`, `packages/translate/src/expr/lib-call.ts`,
`packages/translate/src/stmt.ts`,
`packages/translate/src/convert.ts`, `packages/translate/src/held-types.ts`,
`packages/translate/src/types.ts`,
`packages/translate/src/codec.ts`, `packages/translate/src/oracle.ts`,
`packages/tsir/src/flows.ts`, `packages/drt/src/tsrunner.ts`,
`packages/drt/src/run.ts`.
**Implication**: forecloses an ecosystem-specific dependency entering every
verification path: an Effect node kind in TSIR, an Effect name test in a core
pass, the core Lean library depending on the adapter's semantics, and a new
core dependency on Effect landing without a reviewed change of BEH-EL-025.
**Enforcement**: the vitest phase: `tests/t-p5-08-adapter-boundary.test.ts`
(the schema's kinds, the adapter's modules and the importers of each, the
closed list of core seams that reach Effect (`EFFECT_SEAMS`), the one file
that names `effect/dist/`, the Lean namespace, its importers and
its imports); `pnpm check` step 70 (`check-front-hygiene`: no identifier-text
recognition in the front end, merge-gate 24).
**Related**: [BEH-EL-025](./behaviors/007-p5-library-adapters.md), [ADR-EL-016](./decisions/016-effect-library-adapter.md)

## INV-EL-022: An Effect construct is lowered by an adapter row matched by origin, or refused, located

A reference into the `effect` package reaches an adapter row only through
its declaration origin and export name (INV-EL-009); an admitted form lowers
to the EL-COMP-011 §10 encoding; every other Effect export, type or form is
refused with a located code of the adapter block (`TSL-E401`–`TSL-E405`) on
the declaration that holds it, and on no other; nothing Effect-originated
becomes an opaque external, and no program declaration is an Effect row
whatever its name. Recognition is scoped to the governed version range of
EL-COMP-001: a declaration of an `effect` package (any file under its package
root, whatever its layout) whose `package.json` records a version outside the `packageRange` of the registry
entries (`4.x`), or records none, is matched to no row and each reference to
it is refused `TSL-E408`, located (T-P5-15, BEH-EL-026).
**Source**: `packages/front/src/origin.ts` (`resolveOrigin`, `declarationPackage`),
`packages/front/src/registry/effect.ts` (`EFFECT_ROWS`, the model ids,
the entries' `packageRange`), `packages/front/src/registry/index.ts`
(`packageRangeOf`, `admitsPackageVersion`),
`packages/front/src/adapters/effect.ts` (the lowering and its `TSL-E401`,
`TSL-E402`, `TSL-E403`, `TSL-E405`, `TSL-E408` refusals; `packages/front/src/lower/module.ts`
for the declaration forms), `packages/front/src/lower/stmt.ts` (`TSL-E404`).
**Implication**: forecloses textual matching (an alias missed, a same-named
program function taken for an Effect API), an unsupported Effect operation
silently modelled as an opaque call or approximated, and a refusal that
spreads to an admitted declaration.
**Enforcement**: the vitest phase: `packages/front/test/adapter-effect.test.ts`
(every admitted row's encoding; the refusal table of §9, located, with and
without the test-only option; a renamed, re-exported or named import
recognised through the checker adapter; the 15 Effect fixtures with only the
documented refusals), `packages/front/test/effect-adapter-golden.test.ts`,
`packages/front/test/origin.test.ts`,
`packages/front/test/t-p5-15-effect-version-policy.test.ts` (an `effect`
declaration outside the governed range refused `TSL-E408`, located, with no
Effect model and no external; the same declarations at `4.x` lowered to the
rows); `pnpm check` step 72 (the TSIR goldens
of the Effect fixtures, merge-gate 27); REQ-EL-011 scenarios BDD-S40 (a
renamed Effect import resolves through origin), BDD-S66 (an aliased
`Effect.succeed` is the adapter row, a program `succeed` of a module named
`Effect` a program call) and BDD-S67 (located TSL-E401 and TSL-E404 on their
own declarations, the admitted gen block extracted, no Effect external).
**Related**: [BEH-EL-026](./behaviors/007-p5-library-adapters.md), [BEH-EL-028](./behaviors/007-p5-library-adapters.md), [ADR-EL-016](./decisions/016-effect-library-adapter.md), [INV-EL-009](#inv-el-009-recognition-flows-only-through-origin)

## INV-EL-023: An exception raised while an Effect runs is a defect, never a typed failure

An Effect computation is emitted as a term of
`TsLean.Lib.Effect.EffM R E A`; its run ends in success, divergence, or one
of three distinct failure channels: the typed failure `EffFault.fail`, the
defect `EffFault.die` and the core's `JsFault.model`. A JavaScript exception
raised while it runs reaches the defect channel through `liftJs`, or its form
is refused (`TSL-E404`, `TSL-E500`); no row turns a defect into a typed
failure or back.
**Source**: `lean/TsLean/Lib/Effect.lean` (`EffFault`, `EffM`, `liftJs` and
`liftJs_throwJs`, `EffFault.fail_ne_die`, `run_throwEffect_ne_die`, the
`*_die` and `*_outOfModel` lemmas of every row), `packages/translate/src/effect.ts`
(`emitEffectCall`, `emitYieldStar`, `effectCallLift`: a call that can throw
is lifted, every other way into the typed channel refused `TSL-E500`),
`packages/front/src/lower/stmt.ts` (`TSL-E404`).
**Implication**: forecloses a theorem about an Effect function's typed
failures that silently covers a JavaScript exception (which the pinned
runtime makes a defect), and a `catch`/`catchTag` model that catches what the
runtime lets through.
**Enforcement**: `pnpm check` steps 50 and 51 (the kernel checks
`TsLean.Lib.Effect` and its lemmas, and `TsLean.Tests.Effect`); the vitest
phase: `packages/translate/test/effect-gen-emission.test.ts` (every accepted
computation's run agrees with Node's `Effect.runSyncExit` in the real Lean
compiler on success, typed failure and defect; a `throw`/`try` in a gen body,
a throwing callback, a declared thrower, a function value and a failing
`sync` thunk refused, located), `packages/front/test/adapter-effect.test.ts`
(the pinned runtime claims: a JavaScript exception in a gen body or a
callback is a defect; only typed failures are caught); REQ-EL-011 scenario
BDD-S67 (a `throw` inside a gen body is refused with a located TSL-E404).
**Related**: [BEH-EL-027](./behaviors/007-p5-library-adapters.md), [ADR-EL-016](./decisions/016-effect-library-adapter.md)
