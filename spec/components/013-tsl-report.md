# EL-COMP-013 — The verification report (`tsl-report/1`)

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-COMP-013 |
> | Revision | 1.40 |
> | Effective Date | 2026-09-30 |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |
> | Change History | 1.40 (2026-12-28): CCR-EL-493 — T-P6-466 (soundness; TSL-S2; EL-COMP-007 revision 1.62): §3 *A value is as it was when it is read again* has the entry of a class, `a:unwritten.<class>.1`. |
> | Change History | 1.39 (2026-12-28): CCR-EL-470 — T-P6-439: §4: the `fixture-deviation` rows are read from `fixtures/DEVIATIONS.md`, which holds nothing else, and no longer from the provenance table of `fixtures/README.md`. `check-plan` refuses such a row anywhere else under `fixtures/`, a row there that the report would pass over, and a missing file. The entry keeps its id, its statement and its theorems; `source.file` and the file named in the statement change. |
> | Change History | 1.38 (2026-12-28): CCR-EL-477 — T-P6-429 (ADR-EL-008): §2.2 is new: a function that the model may stop lists the places and the reasons (`stops`), and its printed line shows them; every other built function cannot be stopped. The old `modelFault` followed types and so was `possible` for every function. A function that a caller supplies, in a parameter or through the result, counts as a place (`given`); a declaration that was not judged has `stops` `null`. `b:model-fault` stands when a function may stop, with or without a theorem, and the `numberInput` entry says which numbers the model holds. |
> | Change History | 1.37 (2026-12-28): CCR-EL-481 — T-P6-454 (soundness of what the report states): §3 *Hypotheses*, *Assumptions elsewhere in a statement*: every opaque constant that a statement reaches is named, and it counts as assumed unless it is certainly only mentioned. The theorems were true in Lean; what the report said they rest on was not: an assumption inside a definition of the statement, the type of an input or the conclusion was left out, and one beside a mention of an input, or on an opaque of `TsLean` through a definition of `TsLean`, was called a premise. A hypothesis on an input that reaches an external was a premise by rule, because it "holds of the model whatever the external returns"; that was wrong: it holds only for some answers of the external |
> | Change History | 1.36 (2026-12-27): CCR-EL-472 — T-P6-441: §3: the entry of a module constant names the functions of the program that are not verified and could write it, and the text summary has one row for each theorem with every assumption it rests on. The JSON report has no new key. |
> | Change History | 1.35 (2026-12-27): CCR-EL-468 — T-P6-432 (soundness; TSL-S2; EL-COMP-007 revision 1.60): §3 *What the prototype of a value decides*: the entry `a:prototype.<name>.<n>` covers a read by key of a dictionary too. |
> | Change History | 1.34 (2026-12-27): CCR-EL-460 — T-P6-421 (soundness; TSL-S2; EL-COMP-007 revision 1.59): §3 *What the prototype of a value decides* and §4 have the entry `a:prototype.<name>.<n>`, an `external` assumption of the declaration `<name>`. |
> | Change History | 1.33 (2026-12-27): CCR-EL-454 — T-P6-411 (ADR-EL-014, ADR-EL-015): §3 and §7: a PROVEN theorem about a function that no comparison with Node reached gains the boundary `not-compared`, in its line and in the summary, and stays PROVEN. The combined report is `tsl-claims/1`, since its gate asks for the new boundary; the DRT report it reads is `tsl-drt-report/2` |
> | Change History | 1.32 (2026-12-27): CCR-EL-431 — T-P6-322 (realm.9, EL-COMP-007 §10): the `realm` register rows run `a:realm.1` … `a:realm.9`. The ninth, like the fifth, has no located reliance. |
> | Change History | 1.31 (2026-12-27): CCR-EL-435 — T-P6-262 (soundness; EL-COMP-008 revision 1.133): §3 *An external is applied to encodings*: every `void` is one term, whatever value it is |
> | Change History | 1.30 (2026-12-27): CCR-EL-436 — T-P6-302 (soundness; TSL-S2; EL-COMP-007 revision 1.52): §3 *A value is as it was when it is read again* and §4 have the entry `a:unwritten.<name>.<n>`, an `external` assumption of the declaration or the module constant `<name>`. |
> | Change History | 1.29 (2026-12-27): CCR-EL-426 — T-P6-317 (D-31; TSL-C3): §1.2 *A build that fails says what it built*: a generated module Lean rejects, and those that import it, are `not-built` (a new value of a row's `build`, §2.1); every other module is asked of `lake` again and keeps its rows. Before, one Lean error made every declaration of the library `not-determined`, so its score was 0. The step still fails, names the rejected module and claims no theorem. §6 and §7: the invariants a document with such rows is held to. No byte of a report whose build passes changes |
> | Change History | 1.28 (2026-12-26): CCR-EL-408 — T-P6-293 (soundness; EL-COMP-008 revision 1.132): §3 *An external is applied to encodings*: two operands the model holds as one (two fractions, the two zeros, two key orders, two tags of a variant, two functions it cannot run) no longer give one Lean term where the member tells them apart. The detail is part of the constant's name, or ends the run in a model fault, or the call is refused `TSL-E214`. What only a type says of an operand or of the result (a tag, which nil) is in the name for every member. An operand that may hold a key its type does not declare is refused where the result declares it. Before, `(0.25).toFixed(2) === (0.75).toFixed(2)` was provably `true` whenever it answers. The entry `a:function-input.<name>.<n>` states the same reliance of a function the program is given. No key, kind or id of the report changes. |
> | Change History | 1.27 (2026-12-24): CCR-EL-379 — T-P6-110 (D-30; EL-COMP-007 revision 1.39 §9): §3 *A supplied function writes nothing it is handed*: the entry `a:function-input.<name>.<n>` of a call that hands such a function a value it could write also states that it neither writes nor keeps it. No key, kind or id of the report changes, and no entry of the corpus report. |
> | Change History | 1.26 (2026-12-23): CCR-EL-373 — T-P6-101 (soundness; EL-COMP-011 revision 1.16): §4 states whose an assumption is when declarations share a span: a cast or a non-null assertion is of the declaration whose TSIR holds its node, and an assumption no node names is of every declaration of the smallest span around it. Before, it was the first of them: the second instance of a generic and the second name of a `const` statement lost theirs, and so did the theorems about them. No key of the report changes, and no entry of the corpus report. |
> | Change History | 1.25 (2026-12-23): CCR-EL-371 — T-P6-91 (soundness; EL-COMP-009 revision 1.31): §3 *A function input answers equal calls equally*: each call of a function a declaration is given (a parameter, a field, an element, a port operation, an Effect value it runs) is a located `external` assumption `a:function-input.<name>.<n>` (§4), so a theorem about `f() - f()` lists it. Before, only §3's prose said so. §4: an entry whose id names its declaration is that declaration's, not that of the first declaration at its span: the second instance of a generic lost its `a:effect.sequential.<name>` and `a:realm.4.<name>`. No key of the report and no kind changes. |
> | Change History | 1.24 (2026-12-23): CCR-EL-367 — T-P6-89 (soundness; EL-COMP-008 revision 1.102): §3 states what an opaque external is, one function of its operands, and that the front end refuses a call that is not one (`TSL-E214`): a library member whose result varies (`Math.random()`), a host global and a package function. Before, `Math.random() - Math.random()` and `performance.now() - performance.now()` had PROVEN theorems saying that any value they return is 0 or NaN, and no assumption of the register covered it. No key of the report changes, and no corpus declaration. |
> | Change History | 1.23 (2026-12-22): CCR-EL-361 — T-P6-60 (H-18, D-17; EL-COMP-007 §10 *Clock reads*, EL-COMP-009 §8.1): §7 states the clock-path note of a `tsl-drt-report/1`: a declaration that can read the host clock lists its excluded cases under `outside` (`clock-read`) and in a warning that those paths are PROVEN-only. No key of `tsl-report/1`, `tsl-claims/0` or `tsl-drt-report/1` changes, and a clock read adds no assumption to the register. |
> | Change History | 1.22 (2026-12-22): CCR-EL-359 — T-P6-79: §4 extends the register id rule to the ids the lowering counts per module (`a:cast.<n>`, `a:nonNull.<n>`): `<id>@<module>` for each module when several carry the id, so only the module-wide `a:realm.<n>` is one entry of several modules. §4 states when `source` is `null`: a located `a:realm.4.<name>` or `a:effect.sequential.<name>` entry now has its declaration's. The keys of `tsl-report/1` do not change. |
> | Change History | 1.21 (2026-12-22): CCR-EL-356 — T-P6-77 (realm.8, EL-COMP-007 §10): §7 states the `zone` of a `tsl-drt-report/1` and that `ts-lean drt --zones matrix` writes one report per zone, `<out>/<zone>/<profile>.json`. No key of `tsl-report/1` or `tsl-claims/0` changes. |
> | Change History | 1.20 (2026-12-22): CCR-EL-355 — T-P6-78: §4 states the register id of an assumption id that names its declaration without the module: the TSIR's id when one module carries it, `<id>@<module>` for each module when several do, so every row, theorem and entry carries the reliance of the module's own declaration (before, the second module's row and theorems lost it). The keys of `tsl-report/1` and the corpus report do not change. |
> | Change History | 1.19 (2026-12-21): CCR-EL-353 — T-P6-59 (D-17, H-15): §4 states the realm-reliance count the text summary prints after its TSL-C3 line: the extracted declarations with a located `a:realm.6`, `a:realm.7` or `a:realm.8` reliance, once per realm and once in the total, the figure the generality census shows per library. No field of `tsl-report/1` changes and TSL-C3 does not move. |
> | Change History | 1.17 (2026-12-18): CCR-EL-343 — T-P5-22 (ADR-EL-016, ADR-EL-014; EL-COMP-005 revision 1.33, EL-COMP-009 revision 1.24, EL-COMP-011 revision 1.14) states the register kind `input-domain` that T-P5-12 added without a spec change (§4): id `s:<module>#<fn>.<param name>`, scope the declaration, one entry per manifest `schemaDomains` row of an extracted declaration, with an optional `discharge` `{before, after, reason, schema, evidence}` that only `input-domain` entries carry; `after` and `reason` are `claims.judgeInputDomain` of the recorded `evidence` (for the corpus, `.reports/tsl/drt/pr.json`), the level stays ASSUMED; §6: `validateReport` admits the key and `claimInvariants` re-judges every discharge. |
> | Change History | 1.18 (2026-12-19): CCR-EL-314 — T-P6-54 (realm.8, EL-COMP-007 §10): the `realm` register rows run `a:realm.1` … `a:realm.8`, and a `realm-reliance` row is also a located `a:realm.8.<name>.<n>` (a local-time member call of `Date`), from the manifest's `realmReliances` like the sixth's and the seventh's. |
> | Change History | 1.16 (2026-12-18): CCR-EL-312 — T-P6-52 (realm.7, EL-COMP-007 §10): the `realm` register rows run `a:realm.1` … `a:realm.7`, and a `realm-reliance` row is also a located `a:realm.7.<name>.<n>` (a member call on a `Date` that is not a fresh `new Date(…)`), from the manifest's `realmReliances` like the sixth's. |
> | Change History | 1.15 (2026-12-10): CCR-EL-286 — T-PS-25 (INV-EL-011): §7's "What a document alone CANNOT bind" gains (3), the confirmation of an smt row's replay for a `spec` query whose replay returned. An `smt-analyze/4` row records it only as its verdict word (`recordedConfirmation`, `packages/cli/src/claims.ts`), since it is confirmed against ensures clauses no input document carries; such a row relabelled `unconfirmed` → `REFUTED` with its smt summary re-summed passes `claimInvariants` and is headlined REFUTED (the verdict fails), and only the gate's no-argument mode, which re-runs `analyze`, rules it out. Every other replayed row's confirmation is re-derived from its facts (a replay that threw confirms; a returned `no-fail` replay confirms iff its result is not a safe integer), and a disagreeing verdict word fails `claimInvariants`, naming the row. No format change. |
> | Change History | 1.14 (2026-12-01): CCR-EL-266 — T-P6-27 (ADR-EL-006 clause (e)) retires the `compilerOption` assumption: the front-end no longer produces it, so no report, register or digest carries an `a:compilerOption:<flag>` id. The kind stays in the assumption-kind table only for a `tsir/0.x` document that carries it (removing the literal is a `tsir/1` change, EL-COMP-005 §8). |
> | Change History | 1.13 (2026-11-29): CCR-EL-240 — T-CLAIM-10 (C08.13; D-08, D-11): §7 records the gate semantics of an intended refutation. The corpus gains `fixtures/apps/spec-claims.ts`, one spec BOUNDED(N) (`grantWhenAllowed`) and one false on purpose (`grantIgnoringRevocation`, REFUTED by `{allowed: true, revoked: true}`, confirmed on real TypeScript with the Lean oracle agreeing). The combined report is unchanged: a REFUTED spec is a claim about the program and keeps failing `verdict` (`<id>: spec is REFUTED`, `ts-lean report` exit 1); no format change (D-08). The corpus mode of `scripts/check-report-claims.mjs` alone excuses that one reason for the declarations of `CORPUS_INTENDED_REFUTATIONS`, each required present, REFUTED and confirmed by both replays; the path mode never applies the list; a forged REFUTED without its replay record still fails `claimInvariants`. |
> | Change History | 1.12 (2026-10-11): CCR-EL-238 — T-CLAIM-09 (C08.11; D-08 Decision 1, D-10 §8): §7 reads `smt-analyze/4` (the bench entries of `ts-lean analyze --bench` carry `module` and `fn`; EL-COMP-010 revision 1.10) and an `smt-analyze/3` document is refused like an `smt-analyze/2` one. §7 records the decision on the bench: it stays OUTSIDE `tsl-claims/0`, on purpose. The seeded functions (`bench.ts#wrongOp`, …) are not declarations of the verified program (no verify row, no TSIR hash), and an entry REFUTED by its seeded bug is the bench working, which the verdict would read as a refuted spec; a combined report that carried it would need a format change of its own, which D-08 does not allow after the one `smt-analyze/4` bump. What the report does with the bench is check it: `claimInvariants` runs on the smt input, so a bench entry that names a ghost function, a module other than `bench.ts`, a repeated or a missing function fails the verdict (`smt input: bench.entries[i] ("v:bench.ts#<fn>"): …`) and the gate exits 1. |
> | Change History | 1.11 (2026-10-11): CCR-EL-235 — T-P3-13: §4 says the `exact-boundary` register entry comes from a TSIR assumption of kind `exact` (EL-COMP-005 revision 1.20, `tsir/0.4`; it was a `cast`), and the §1.3 report example shows `tsir/0.4`. The entry, its id and its scope do not change. |
> | Change History | 1.10 (2026-10-11): CCR-EL-205 — T-TRK-19 (T19; D-01, D-11): §4 states how the `fixture-deviation` register entry cites its provenance row. The row is identified by the module in the entry's id (`d:fixture.<module>`); the entry's `source` is file-level, `{ file: "fixtures/README.md", line: 1, column: 1 }` (a `source` is a `{ file, line, column }` location with numeric `line` and `column`, so `1, 1` stands for "the file"), and never a line of the README. The README is hand-edited and append-only, so a line number made `report.sha256` (and the committed corpus digest) move whenever a row was added above the deviation row. A report is now byte-identical under any README edit that leaves the deviation row's text unchanged. No other field, level or verdict changes; the one changed value in the committed digest is `report.sha256` (and `bytes` where the line number's digit count differs). |
> | Change History | 1.9 (2026-10-06): CCR-EL-204 — T-BLT-19 (C03.6): the §1.3 report example shows `tsir/0.3` in `tsirSchemaVersion` and `tsirProducedVersion`, the version a current producer writes (`SCHEMA_VERSION`); no other change. |
> | Change History | 1.8 (2026-10-06): CCR-EL-215 — T-CLAIM-05 (C08.4, C08.5, C08.6, C08.7, C08.8, C08.9; D-08 Decisions 3, 6, 7, 8, 9; fulfils T-PS-07): §7 is the combined claims report `tsl-claims/0` (`ts-lean report`, `combineClaims`): per declaration the spec (BOUNDED(N) / REFUTED), the fidelity (TESTED(K, seed) / REFUTED, defined by EL-COMP-009 §8.6), the theorems (PROVEN) and the trust points (ASSUMED), the combination rules (weakest by parts, strongest headline, contradiction), the `fidelity-refuted` boundary, per-module freshness (the DRT `modules` scope is every `apps/` module even under `--only`), `modules` bound to the declarations and to a fresh extraction, every row's statuses bound to verify's steps, the verdict, the exit codes, a `tsl-drt-report/0` (or any other DRT format) refused with the command that regenerates it, and the gate `scripts/check-report-claims.mjs` (check step 90). |
> | Change History | 1.7 (2026-10-05): CCR-EL-207 — T-CLAIM-02 (C08.1, C08.2, C08.5, C08.7; D-08 Decisions 2, 7, 8) moves the report to `tsl-report/1`. `ts-lean verify` decides no claim level: a theorem is PROVEN or UNPROVEN as `judgeTheorem` (`packages/cli/src/claims.ts`) judges its recorded evidence, every register entry carries `level: "ASSUMED"` (`judgeAssumption`), `project.claimLevels` prints all ten definitions (`CLAIM_LEVEL_DEFINITIONS`), and `project.modules` names each verified module by the sha256 of its canonical TSIR (`moduleHash`), so a combined report can refuse evidence about another TSIR (§2, §3, §4). `validateReport` re-judges every level through `claimInvariants` and refuses any other format, a `tsl-report/0` included, with the message to regenerate (§6). The verdict, the steps, the summary and every theorem's status are unchanged: only the format, the claim-level text, the module hashes and the per-entry level are new. |
> | Change History | 1.6 (2026-10-04): CCR-EL-187 — T-PIPE-02: §1.2 step 4 and §1.3 step 4 name the Lean audit as one function, `auditLibrary` (`packages/cli/src/lean/audit.ts`), which returns typed findings (the kernel audit, the lakefile check and the lexer-faithful source scan); `ts-lean verify` reads them in process instead of running a script and parsing its console text, and `scripts/check-lean-axioms.mjs` runs the same audit and prints its findings. The verdict, the claim levels and the report shape are unchanged; an audit that did not complete now reports the last lines of what Lean printed in its failure message. |
> | Change History | 1.5 (2026-10-04): CCR-EL-184 — T-PIPE-01: §1.2 exit 2 also covers a Lean toolchain that is missing or is not the version `lean-toolchain` pins (`ts-lean verify` and `ts-lean drt` print which places were tried, or the two versions, and write no report), and states how `lake` is found (`TSL_LAKE`, then `$ELAN_HOME`, then `~/.elan`, then `PATH`). The report itself is unchanged. |
> | Change History | 1.4 (2026-09-30): CCR-EL-179 — T-P2-55: `ts-lean translate` (and `verify`) emits every reference to a declaration qualified by its owning module (`<Root>.<M>.x`: a constant, a callee, a function value, a type, a union's constructor or helper, an oracle codec) and each module imports every module whose declarations it names; before, a constant read from another module was the bare name and its module was not imported, so it failed the build — or, where the reading module declared a constant of the same name, elaborated to that one and `verify` passed on the wrong model. The modules are translated as one program; the references of an import cycle are refused (`TSL-E511`), and a module name component spelled like the root or `TsLean` is refused (`TSL-E510`). The corpus changed by qualification only (every statement unchanged under `pp.all`; the report and its digest are byte-identical). |
> | Change History | 1.3 (2026-09-30): CCR-EL-175 — T-P2-30: the examples of an external hypothesis no longer name `ExtEvery`, `ExtSlice` (T-P2-30 interprets `ReadonlyArray#every` with an index callback and `slice`, and `FieldPathShape` drops both premises) or `SortSpec` (T-P2-29 dropped it); the closed-hypothesis example is `∀ a, clampDepth a = pure a`, which reaches the opaque `Number.isNaN`, instead of `samePath`, which no longer reaches an opaque. Examples only; the classification is unchanged. |
> | Change History | 1.2 (2026-09-30): CCR-EL-170 — T-P2-43: `verify --project` runs every step on a project other than the corpus, in a generated Lake workspace (its TSIR and manifest under `tsir/`, the translated tree under a root namespace of its own, a lakefile requiring this repository for `TsLean`, an optional proof library), instead of reporting translate/build/audit/theorems `skipped`; `proofLibrary` is `null` without one and nothing is claimed. `ts-lean translate` reads the output of `ts-lean extract --out` (which now writes the `tsir-goldens/1` manifest), takes `--namespace` (default `TsLeanCorpus`, byte-identical corpus), removes the generated files it no longer produces under the `<Root>/` tree it owns (never a file it does not generate: refused, exit 2), and refuses modules the layout cannot hold (`TSL-E510`, exit 2). Every extraction refuses an ill-typed project or one without `strict` (TSL-E001/TSL-E002, exit 2, located). Reviewer amendment (claude-reviewer-p243): a hand-written file saying "do not edit" under `<Root>/` was deleted as generated, a hand-written `<Root>.lean` and a user's `manifest.json` in `extract --out` were overwritten, and `verify --project` overwrote a `lakefile.toml`/`lean-toolchain` already in `--workspace` and ran a `lakefile.lean` found there; now only files carrying the translator's own marker lines (or `tsl-map/1`, an imports-only root module, a TSIR document named after its module, a `tsir-goldens` manifest) are overwritten or removed, symbolic links never, and a workspace that `verify` did not generate is refused; the root namespace and proof library names are compared without case. A theorem's `about` counted a proof library's own constant named under a generated declaration (`<Root>.M.f.fake`) as that declaration, so a theorem about it was reported PROVEN about `f` (on the corpus too); a corpus constant is now one the generated library declares, and the proof library's is followed through its definition like its other definitions. |
> | Change History | 1.1 (2026-09-30): CCR-EL-169 — T-P2-45: the **audit** step replays every declaration of the audited libraries outside the toolchain through the kernel (the replay the **theorems** step already ran, now one shared implementation) and refuses compiler overrides and elaboration-time user code; a declaration added without kernel checking fails the audit, not only the theorems step. Both steps read each constant from its declaring module's own `.olean` data and refuse a module that re-declares another module's constant (the kernel result is not `ok` then). |
> | Change History | 1.0 (2026-09-30): CCR-EL-166 — T-P2-10 establishes `ts-lean translate`, `ts-lean verify` and the `tsl-report/0` document: the pipeline steps and exit codes, the report shape, the PROVEN/UNPROVEN claim levels (BOUNDED, TESTED, REFUTED, ASSUMED reserved), the assumption register, how a theorem is attributed to TypeScript declarations and to the assumptions it rests on, and how failures are located at TypeScript source lines. Reviewer amendment (omp-reviewer): PROVEN also requires the kernel replay of the theorem's dependency closure outside the toolchain (§3, `kernelChecked`); hypotheses are classified by the opaque constants they constrain and `about` follows the proof library's declarations by module (§3); the golden manifest is decoded strictly (§1.1); the corpus golden is the report's digest (§6, `--digest`). |

This document specifies what `ts-lean verify` checks and what its report may
claim. The rule every clause serves: **the report never overstates**. A
declaration is reported with a theorem only when that theorem exists in the
built proof library; a theorem is PROVEN only on the kernel's own account of
its axioms; and every theorem lists what it rests on.

## 1. Commands

### 1.1 `ts-lean translate`

`ts-lean translate [--tsir <dir>] [--out <dir>] [--namespace <Root>]
[--check]` reads TSIR goldens (`manifest.json` in the `tsir-goldens/1` layout
plus one module document per module named by the manifest: the committed
corpus goldens, or the output of `ts-lean extract --out`, whose program index
`program.tsir.json` is not a module document) and writes the Lean workspace
(`<Root>.lean`, `<Root>/**`: every module the manifest names, `tsl-map/1`
source maps (EL-COMP-004), externals, shapes, DRT oracles). `<Root>` is
`--namespace`, one capitalised Lean identifier that is not `TsLean`, a Lean
toolchain root, a capitalised keyword, or a name the generated Lean uses
unqualified; every generated name is under it (`<Root>.<PascalPath>.<decl>`,
`<Root>.External`, `<Root>.Shapes`, `<Root>.Oracle`), and every reference to
a generated declaration is written with that full name (T-P2-55), so it
denotes the declaration its TSIR id names whatever the namespace it is
written in declares. The modules are translated as one program: each Lean
module imports every module whose declarations it names, a declaration that
uses one the translator refused in any module is refused (`TSL-E507`), and
the references an import cycle makes are refused (`TSL-E511`; a cycle of type
declarations alone refuses the project). The default,
`TsLeanCorpus`, is the corpus: the output is byte for byte what
`scripts/gen-corpus-lean.mjs` produces (one implementation,
`packages/cli/src/corpus.ts`). TSIR is consumed only through the strict
decoder (EL-COMP-005 §8.2): the manifest states the version, and a version
outside the accepted range, an undeclared key at any depth (in a module
document or in the manifest and its rows), or a module document the manifest
does not name is refused. Modules the generated layout cannot hold are
refused as a whole (`TSL-E510`, EL-COMP-008: a module name component that is
not a Lean identifier or is spelled like the root or `TsLean`, a reserved Lean
module, two modules in one Lean module compared without case), located at
each module, nothing written.

The `<Root>/` tree under `--out` is the translator's. In write mode a file
under it that the translator no longer produces (a module deleted or renamed)
is removed, with the directories that empties, so a later `--check` finds no
orphan. A file on a path it writes or removes that it does not generate is
never overwritten or deleted: a generated Lean file starts with `import
TsLean` and carries the translator's own marker line (`-- generated from
<module> — do not edit`, or the docstring line naming
`scripts/gen-corpus-lean.mjs` in `External.lean`, `Shapes.lean` and the
oracles; the words "do not edit" alone do not make a file generated); a
source map is a `tsl-map/1` document; the root module `<Root>.lean` only
imports `<Root>.…`; a symbolic link is never followed. Otherwise the write is
refused before anything is written.

| Exit | Meaning |
| --- | --- |
| 0 | every declaration translated (written, or identical under `--check`) |
| 1 | a declaration was refused by the translator (listed with its code and TS location; files written) |
| 2 | input refused: usage error, unreadable or undecodable TSIR, modules the layout cannot hold (`TSL-E510`), a file under `<Root>/` the translator does not generate |
| 3 | `--check`: a stale, missing or orphan file |

`ts-lean extract --project <tsconfig> --out <dir>` writes what `translate`
reads: one canonical document per module, `program.tsir.json`, and the
`tsir-goldens/1` manifest (`source`: the tsconfig relative to its directory;
`scope`: `.`, every module of the project), and removes a module document of
an earlier run the manifest no longer names. It overwrites or removes only
files it writes (a module document named after its own module path, the
program index, a `tsir-goldens` manifest): another `manifest.json` or
`*.tsir.json` in `--out`, or a symbolic link there, refuses the run (exit 2,
nothing written). Like every extraction of the
CLI it first requires the project to type-check (ADR-EL-006, INV-EL-010):
an error-category TypeScript diagnostic (`TSL-E001`) or a missing `strict`
(`TSL-E002`) refuses the project before anything is lowered, exit 2 with
each diagnostic located (`<file>:<line>:<col>: <code> <message>`), nothing
written.

### 1.2 `ts-lean verify`

`ts-lean verify [--gate] [--report <file>] [--digest <file>] [--root <dir>]
[--lake-root <dir>] [--proofs <LeanLib>]` (the repository corpus) and
`ts-lean verify --project <tsconfig> [--workspace <dir>] [--namespace <Root>]
[--proofs <LeanLib> --proof-dir <dir>] …` (any other project, §1.3) run five
steps, always in this order, and record each as `pass`, `fail` or
`skipped`. On the corpus:

1. **extract** — the TypeScript project (`fixtures/tsconfig.json`) extracts
   to the committed TSIR goldens, byte for byte. A project that cannot be
   opened, that does not type-check (`TSL-E001`/`TSL-E002`, located), or
   whose source no longer extracts to the goldens, fails.
2. **translate** — the committed goldens, strictly decoded, translate to the
   committed Lean corpus, byte for byte.
3. **build** — `lake build TsLeanCorpus <ProofLib>` succeeds.
4. **audit** — the Lean audit (`auditLibrary`,
   `packages/cli/src/lean/audit.ts`; `scripts/check-lean-axioms.mjs` runs the
   same audit and prints its findings) passes on `TsLeanCorpus` and
   on the proof library: no `axiom`, `sorry`, `admit` or `native_decide`
   token, no declaration depending on an axiom outside `propext`,
   `Classical.choice`, `Quot.sound`, no declaration (of the library or of
   anything it imports outside the Lean toolchain) that the kernel rejects
   on replay into an environment holding only the toolchain, and no
   compiler override or elaboration-time user code (INV-EL-003).
5. **theorems** — every theorem of the proof library is read from the BUILT
   environment and replayed through the kernel (§3); the step fails if the
   replay fails, if any theorem is UNPROVEN, or if a translated declaration
   is missing from the environment.

A step whose input failed is `skipped` (audit and theorems need the build),
never assumed. The verdict is `pass` exactly when every step passed.

**A build that fails says what it built (T-P6-317).** `lake` goes on with every
module that does not import the one Lean rejected. After a failed build of the
generated library, each of its modules is one of three
(`packages/cli/src/pipeline/module-builds.ts`): *rejected*, when an error is
located in its file or `lake` lists it as failed (Lean crashed on it, for
example); *blocked*, when it imports a rejected one at any depth; *built*, when
a further `lake build` of exactly the remaining modules exits 0. So `built` is
always the answer of a passing `lake build`, never the absence of an error, and
never an `.olean` an earlier run left in the workspace. When that build fails
too, the modules it names are rejected and the rest is asked again; when it
names none, or cannot answer, no module has a status. The declarations of the
built modules are then read from the environment of those modules (presence,
`modelFault`, `opaques`, `deps`). The step stays `fail`, with the Lean error at
the TypeScript line; its detail counts the built modules and names the rejected
and the blocked ones; audit and theorems stay `skipped`, so no theorem is
claimed. A failed target with no located error is a failure of its own, by name.

| Exit | Meaning |
| --- | --- |
| 0 | verdict `pass` |
| 1 | a step failed or was skipped |
| 2 | usage error, the project was refused before anything was checked, or the Lean toolchain is missing or not the version `lean-toolchain` pins |

`lake` is found from `TSL_LAKE` (which must exist and never falls through to
another lake), then `$ELAN_HOME/bin/lake`, then `~/.elan/bin/lake`, then `lake`
on `PATH`; the version of `lake env lean --version` is checked against
`lean-toolchain` before the first Lean step.

`--gate` prints only the step lines and located failures (the per-declaration
table is in the report). `--digest` also writes the report's digest (§6).
`--lake-root`/`--proofs` select a proof library in another Lake workspace that
requires this repository (a scratch proof never touches the repository).

### 1.3 `ts-lean verify --project`

A project other than the corpus has no committed goldens, Lean tree or
proofs; `verify` generates them in a Lake workspace (`--workspace`, default
`workspace/` next to `--report`) and runs the same five steps there. The
workspace is new or one `verify` generated (its `lakefile.toml` starts with
the generated header): a `lakefile.lean` there (which Lake would run instead),
another `lakefile.toml`, or a `lean-toolchain` other than the repository's in
a directory without the generated lakefile, is a usage error (exit 2); the
`tsir/` and `<Root>/` ownership rules of §1.1 apply. The root namespace and
the proof library name are compared with the repository's libraries and with
each other without case:

1. **extract** — the project type-checks (`TSL-E001`/`TSL-E002` refuse it:
   the step fails with each diagnostic at its TypeScript location, every
   other step is `skipped`, exit 2) and extracts; its TSIR and manifest are
   written to `<workspace>/tsir` (what `ts-lean extract --out` writes;
   `TSL-E510` when two modules share a TSIR document).
2. **translate** — that TSIR, read back through the strict decoder, is
   translated under the root namespace `--namespace` (default
   `TsLeanProject`; never a library of `--root`, which the workspace
   requires) to `<workspace>/<Root>.lean` and `<Root>/**`, with the
   ownership rule of §1.1 (`TSL-E510` fails the step).
3. **build** — the generated `lakefile.toml` requires `--root` (this
   repository, for `TsLean`) by path and declares `<Root>` and, when given,
   the proof library (`--proofs <LeanLib> --proof-dir <dir>`: the library's
   source directory, holding `<LeanLib>.lean`); `lake build <Root>
   [<LeanLib>]` succeeds. The workspace's `lean-toolchain` is the
   repository's.
4. **audit** — the Lean audit (`auditLibrary`,
   `packages/cli/src/lean/audit.ts`; `scripts/check-lean-axioms.mjs` runs the
   same audit and prints its findings) on `<Root>` and the proof library, in
   the workspace (the repository is audited through the `[[require]]`).
5. **theorems** — as on the corpus (§3). Without a proof library there is
   no theorem and nothing is claimed; the step still requires every
   translated declaration in the built environment.

The report's `project` is `{ tsconfig: <the tsconfig relative to its
directory>, sourceRoot: ".", scope: "." }`: TypeScript locations are
relative to the project's directory, Lean locations to the workspace, and
`proofLibrary` is `null` without a proof library. The verdict and exit codes
are those of §1.2.

## 2. The report

Canonical JSON (sorted keys, two-space indent, trailing newline), no
timestamp, no absolute path: two runs on the same inputs are byte-identical.
The shape, with illustrative values (keys shown sorted by meaning, not as
serialized):

```json
{
  "format": "tsl-report/1",
  "verdict": "pass",
  "project": { "tsconfig": "fixtures/tsconfig.json", "sourceRoot": "fixtures", "scope": "fixtures/apps",
               "tsirSchemaVersion": "tsir/0.4", "tsirProducedVersion": "tsir/0.4",
               "leanToolchain": "leanprover/lean4:4.34.0", "proofLibrary": "TsLeanProofs",
               "modules": [ { "path": "apps/simplify-policy.ts", "tsirHash": "<64 hex digits>" } ],
               "claimLevels": { "PROVEN": "…", "UNPROVEN": "…", "BOUNDED": "…", "TESTED": "…", "REFUTED": "…", "ASSUMED": "…",
                                "unconfirmed": "…", "unknown": "…", "untested": "…", "stale": "…" } },
  "steps": [ { "step": "extract", "status": "pass", "detail": "…", "failures": [] } ],
  "summary": { "declarations": 323, "extracted": 248, "extractionRefused": 75, "translated": 248,
               "translationRefused": 0, "built": 248, "declarationsWithProvenTheorems": 155,
               "theorems": 595, "proven": 595, "unproven": 0, "provenNotCompared": 188,
               "theoremsAboutNoDeclaration": 125, "theoremsWithExternalHypotheses": 49 },
  "assumptions": [ { "id": "a:realm.6.simplify.1", "kind": "realm-reliance", "level": "ASSUMED", "statement": "…",
                     "scope": "declaration", "modules": ["apps/simplify-policy.ts"],
                     "decls": ["v:apps/simplify-policy.ts#simplify"], "source": { "file": "…", "line": 1, "column": 1 } } ],
  "declarations": [ { "id": "v:apps/simplify-policy.ts#simplify", "module": "apps/simplify-policy.ts",
                      "kind": "function", "span": { "file": "…", "start": 0, "end": 0, "line": 1, "column": 1 },
                      "extraction": { "status": "extracted", "codes": [] },
                      "translation": { "status": "translated", "codes": [], "lean": "TsLeanCorpus.Apps.SimplifyPolicy.simplify" },
                      "build": "built", "modelFault": "possible",
                      "stops": [ { "operation": "/", "through": null, "line": 4, "reasons": ["nonIntegral", "signOfZero", "unsafeNumber"] } ],
                      "opaques": [], "deps": ["…"],
                      "assumptions": ["a:realm.1", "a:realm.6.simplify.1"],
                      "theorems": [ { "name": "TsLeanProofs.SimplifyPolicy.…", "status": "PROVEN" } ] } ],
  "theorems": [ { "name": "…", "file": "proof/TsLeanProofs/SimplifyPolicy.lean", "line": 1, "status": "PROVEN", "kernelChecked": true,
                  "axioms": ["Classical.choice", "Quot.sound", "propext"], "about": ["v:…"], "externals": [],
                  "hypotheses": [ { "binder": "hE", "kind": "external", "constant": "…", "externals": ["…"],
                                    "type": "…", "register": "h:…" } ],
                  "assumptions": ["a:realm.1"], "boundaries": ["model-fault"], "statement": "…" } ]
}
```

A failure is `{ message, lean, theorem, ts }`: the message, the Lean location
(`file`, `line`, `column`, relative to the Lake workspace) or `null`, the
enclosing Lean declaration or `null`, and the TypeScript declarations it is
about, each `{ decl, file, line, column }` with `file` relative to the
repository (the project's directory under `--project`, §1.3). A refused
project's diagnostics are failures of the extract step whose message is the
located diagnostic (`<file>:<line>:<col>: <code> <message>`).
`project.proofLibrary` is the proof library's name, or `null` when a project
is verified without one. `project.modules` lists every verified module as
`{ path, tsirHash }`, sorted by path, where `tsirHash` is `moduleHash(module)`
(`@ts-lean/tsir`: the sha256, in lowercase hex, of the module's canonical
JSON): it says which TSIR the report is about, so evidence about another TSIR
is stale (`claims.freshness`) and never combined with this report.
`project.claimLevels` is `CLAIM_LEVEL_DEFINITIONS` (`packages/cli/src/claims.ts`),
the definition of every level and of every non-claim, printed whole.

### 2.1 Declarations

Every TSIR function, constant and type of the goldens, and every front-end
refusal of the manifest, is one row — a refused declaration is reported,
never absent. Per row:

- `extraction`: `extracted`, or `refused` with the `TSL-E` codes;
- `translation`: `translated` (with the Lean name), `refused` by the
  translator (codes), `not-reached` (refused before TSIR), or `missing`;
- `build`: `built` (its module was built and the declaration is in the
  environment), `missing` (its module was built without it), `not-built` (Lean
  rejects its module or one the module imports, §1.2), `not-reached` (not
  translated), or `not-determined` (the build did not run, gave no answer for
  the module, or the environment could not be read);
- `modelFault`: `possible` when `stops` has a place, `none` when the definition
  was judged and has none, `not-determined` when it was not judged (§2.2);
- `stops`: the places where the model may stop, and why (§2.2);
- `opaques`: the opaque constants that the definition or its type reaches;
- `deps`: the corpus declarations the definition reaches;
- `assumptions`: register ids in force for the declaration (§4);
- `theorems`: the theorems about it (§3), each with its status.

### 2.2 Where the model may stop (T-P6-429)

The model stops with a fault, `TsLean.JsFault.model`, where it does not know the
answer of JavaScript. A theorem says nothing of such an input, and a reader who
sees no mark takes the function to be answered everywhere. So each row says it.

**Cannot stop.** `ModelError` is an enumeration, so a definition gives a reason
only when the constructor of that reason is in the value of a definition it
reaches. The closure follows the VALUES of the definitions of the generated
library and of `TsLean`. It does not follow types: a type names the constructors
and builds none. A definition belongs to a library by the MODULE that
declares it, never by its name: a `private` one is named `_private.…`. The
function cannot stop when the closure has no reason, no opaque constant that can
hide one, and nobody gives it a function that may stop. Nothing is guessed: this
is read from the environment after the build.

**What it is given.** A function of the program has a result `JsResult …` in
Lean, and may stop. Whoever uses a declaration can supply one in two ways, and
the whole type is read for them: a parameter that holds one, at any depth, and
the result, when it takes one later: the parameter of a function that is
returned, in a record or a list, behind a definition, and the services of an
`Effect` (`EffM R E A` is a function of `R`). Definitions are unfolded with their
arguments, and the fields of the types are read. A function with another result
is total in Lean and is none of these (the time zone of the host).

**Not judged.** A declaration that was not built, and one with a type that
cannot be followed to its end (a type without a definition), has `modelFault`
`not-determined` and `stops` `null`. An empty list says that the function cannot
stop, and nothing else has one.

**May stop.** Otherwise `stops` lists the places, in the order of the lines; an
operation that a line has twice is there once. Each has

- `operation`: the operator, the built-in or the read as TypeScript has it, or
  the name of the function called or given (`db.findUser`). A function that is
  given and never called there is listed at the line of the declaration, by the
  name of the parameter, as `parameter 2` when the source has no name for it (a
  pattern), or as `its result`;
- `through`: the id of the function of the program that is called there, or
  `null`; that row has the places inside it;
- `line`: the line in the TypeScript source; `null` when the operation belongs to
  no expression of the source (the end of a body that TypeScript says is never
  reached);
- `reasons`, sorted: `nonIntegral` (a fraction: the model has one value for all of
  them), `signOfZero` (the sign of a zero), `unsafeNumber` (a whole number beyond
  2^53 − 1), `unsupported` (a case that the
  model does not cover: a value that is not of the type TypeScript says, an
  inconsistent comparator, a regular expression or a JSON text beyond the bound on
  steps, a text longer than the engine allows, the end of a body that is never
  reached), `outside` (a
  built-in without a model: Lean has a name for it and no definition), `given` (a function or a
  service that it is given is called there, or handed on, and stops where that one stops).

The translator records which operations the Lean text of each expression adds
(`DeclarationOutcome.operations`), and Lean says which of them can give a reason.
An operation that Lean finds in the definition and no expression recorded is
listed with `line: null`, and so is a reason that no place has: the reasons of
the places are exactly those of the function.

**"May", never "does".** A place is one that the definition allows, not one that
an input was found for: `xs.length + 1` is listed with a sum beyond 2^53. A
function that may stop can still answer every input; one that cannot stop
answers every input or does not end.

**Numbers.** The `numberInput` entry of the register (`a:trust-<n>`) has the note
of the TSIR, that a caller may give any JavaScript number, and after it what the
model holds of them: whole numbers up to 2^53 − 1, NaN and the infinities exactly,
-0 as 0, and every fraction as one value.

**The printed line.** The row of a declaration in the text summary has
`may stop: line 4 / (a fraction, the sign of a zero, a number beyond 2^53)`, with
the places separated by `; `. It is there with or without a theorem. A built row
with no such part cannot be stopped. A translated one that was not judged has
`may stop: not determined`.

## 3. Theorems and claim levels

Theorems are read by a metaprogram (`lake env lean`) from the built
environment: every theorem declared in a module of the proof library (by
module, not by namespace) with a declaration range and a non-internal name
(auto-generated ones such as `brecOn` and equation lemmas have no range and
are not claims; private theorems are not listed).

**Kernel replay.** The built environment is not evidence on its own: a
declaration added with `set_option debug.skipKernelTC true` (or a raw
`addDecl` in a `run_cmd`) is in it without the kernel ever checking it, and
depends on no axiom. So the listed theorems and every constant they depend on
outside the Lean toolchain (the proof library, `TsLean`, the corpus; the
toolchain's modules are those whose `.olean` lies under the running `lean`'s
`lib/lean`) are replayed through the kernel
(`Lean.Kernel.Environment.replay`) into an environment holding only the
toolchain's modules. Each theorem records `kernelChecked`; if the replay
rejects anything, no theorem is kernel-checked.

The level of a theorem is not decided by `ts-lean verify`: the report
assembler and the theorems step pass each theorem's recorded evidence (its
`kernelChecked` and its `axioms`) to `judgeTheorem` (`packages/cli/src/claims.ts`),
the one rule (ADR-EL-015, ARCHITECTURE §6), and `validateReport` re-judges the
recorded evidence of every theorem (§6).

- **PROVEN**: the kernel replay passed and `collectAxioms` (what `#print
  axioms` prints) is within {`propext`, `Classical.choice`, `Quot.sound`}.
  It holds under the hypotheses and assumptions listed with it.
- **UNPROVEN**: anything else (`sorryAx`, a local `axiom`, the auxiliary
  axiom of `native_decide` / `decide +native`, a failed replay). Never a
  claim; the theorems step fails with `UNPROVEN: depends on <axioms>` (the
  judgement's reason) for each theorem resting on a disallowed axiom, and
  with the replay's own failure when the replay rejects anything.
- **BOUNDED(N)**, **TESTED(K, seed)**, **REFUTED**, **ASSUMED**: defined in
  `project.claimLevels` and judged by `claims.ts` from SMT, differential-testing
  and register evidence; the per-property report that combines them is §7 (T-CLAIM-05).
  This report states PROVEN and UNPROVEN for theorems and ASSUMED for the
  register (§4); it never prints PROVEN for a property resting on bounded or
  tested evidence.

**The proof library's own declarations** are those declared in its modules
(by module, so private ones and ones outside its namespace count). They are
followed transitively through definitions (value and type), inductive types,
structures and classes (their constructors) and opaque constants' types,
never through theorems.

**About.** A theorem is about the corpus declarations its statement names,
through the proof library's own declarations, mapped to TSIR ids by the
source maps (a constructor or projection maps to its type). A theorem about
no corpus declaration is a lemma (`about: []`). A corpus declaration is a
constant the generated library declares, never one the proof library
declares under the generated namespace (a proof library's
`<Root>.M.f.fake` is followed through its definition, not taken for `f`).

**Hypotheses.** Every Prop binder of the statement (instance binders
included) is classified by what it reaches, never by its name. It is
**external** when it reaches an opaque constant declared outside the
toolchain, through any definition, type or constructor of the generated
library, the proof library or `TsLean`: an external
(`<Root>.External.…`), an `opaque` of the proof library, or one of `TsLean`
(`JsVoid.of`, the `==` of `Unknown`). The theorem then assumes a behaviour of
code the model does not define. A precondition on an input is no exception:
`clamp a = pure a` says what `Number.isSafeInteger` answers for `a`, when
`clamp` calls it. The hypothesis enters the register as `h:<constant>` (the
proof library constant at its head, or its type when it has none) and lists
the opaque constants it reaches. A hypothesis that reaches none is a
**premise**, part of what the statement says, not an assumption: a
precondition on the inputs (`colonFree s`), or a proposition about defined
constants. A false one makes the theorem vacuous, never unsound.

**Assumptions elsewhere in a statement (T-P6-454).** A statement can assume
without a Prop binder: in a definition it is stated by (`theorem t : Claim`),
in the type of an input (`(x : {n // Total})`, a structure with such a field),
or in its conclusion (`n = n ∧ (Total → …)`). Each is a row of `hypotheses`
with kind `external` and an entry of the register, like a hypothesis. One rule
decides, over the whole statement with every definition unfolded: an opaque
constant that the statement reaches is assumed, unless it is certainly only
mentioned in what the theorem proves.

It is only mentioned (`safe n = safe n`) where the way to it, from the
conclusion, goes through these alone: the body of a `∀`, of an `∃` or of a
`let`, the sides of `∧`, and the two values of `=`, `≠`, `≤` or `<`. Every
other place counts as one that assumes: the type of an input or of a bound
variable, the left of `→`, either side of `∨` (`¬ Total ∨ claim` is
`Total → claim`), whatever stands under `¬` or `↔`, a proposition inside a value
(`if Total then 1 else 2`), and a claim made by anything else, such as a
`match` or `if` on what the external answers. A variable that an `∃` binds over
a claim about the external stands for it: `∃ r, safe n = r ∧ (r = pure true → …)`
assumes. So an entry too many is possible, a missing one is not. What the walk
does not follow (an inductive predicate, a structure, a predicate of the
toolchain) is named by its entry: "it may be inside `C` (not followed)". The
same holds of a statement whose walk does not end. Where Lean cannot print the
proposition, its text names the theorem instead. Two assumptions share an entry
of the register only when they are the same proposition: Lean compares the
propositions, not their text, which leaves out implicit arguments and what is too
deep. Another one with the same definition or text gets an entry of its own, with
a number, that names the first theorem that assumes it.

A value is computed, not assumed. A condition written as data
(`(!a || b) = true`, `(bif a then m else n) = k`) is therefore no entry, and
a reader finds it only in `externals` and in the printed line below.

`externals` lists every opaque constant the statement reaches, assumed or only
mentioned. The printed report has a line for each theorem that reaches one, in
gate mode too: `theorem T assumes something of E, which the model does not
define`, and `theorem T mentions E, which the model does not define; no
assumption about it was found in the statement`.

**An external is a function of its operands (T-P6-89).** The Lean constant of
an external is applied to the call's operands (the receiver first), so two
calls with equal operands are equal without any hypothesis, and so are two
calls of a declaration that makes one such call. No assumption of the register
says this, so it must be true of every external that reaches Lean. The front
end refuses `TSL-E214`, located at the call, a declaration that calls any other
(`packages/front/src/external-reads.ts`; `externalFixity` of the built-in
catalogue):

| Class | Examples | Decision |
| --- | --- | --- |
| a listed ES member whose result (a throw included) ECMA-262 or the host's fixed locale data determines from its operands | `s.padStart(2, "0")`, `Math.sin(x)`, `a.localeCompare(b)` | an opaque external |
| a listed ES member two calls of which may differ on the same operands | `Math.random()`, the `Atomics` operations, `Symbol("a")`, `eval(s)`, `f.call(o)`, `re.test(s)` where no form models it | refused, by this rule or an older one |
| the host clock, `Date.now()` and `new Date()` | | no external: the clock reads of EL-COMP-007 §10 |
| what no catalogue row lists: a host global, an unlisted ES or `Intl` member | `performance.now()`, `crypto.randomUUID()`, `console.log(s)`, `Intl.DateTimeFormat("en").format()` | refused: unknown is never read as fixed |
| a package function or member | `next()` imported from a package | refused, unless its library registry entry declares it `deterministic`, a reviewed claim about the package's code; none does today |
| a declaration with no body in the program | `declare function next(): number` | refused before this rule (`TSL-E243`, `TSL-E213`) |

A contract (EL-COMP-007 §9) does not make an external deterministic: a function
that writes and keeps nothing can still read the clock. The rule is about
externals; a function the program is given is the paragraph after the next.

**An external is applied to encodings (T-P6-293).** Two operands with equal
encodings are one Lean term, so "equal operands" above must mean equal in all
the external reads. The encoding of a value drops details of it: every
fraction is `JsNum.frac` and both zeros are `int 0` (ADR-EL-008), an object
has no identity, no frozen state and no key order, and an absent key is one
that holds `undefined` (ADR-EL-012), the record of a variant of a tagged union
has no tag, neither the key nor its value, a function has no text, and all functions
that leave the model at an argument are one there. A `void` says nothing of its value
(`TsLean.JsVoid`, T-P6-262), so a member that does more with one than move it is refused.

What the TYPE of a value says and its encoding does not is in the constant's
name for every external, whatever its member reads: the tag of a variant, which
of `null` and `undefined` a field holds, a plain object where a `Map` has the
same encoding, an empty list type beside `undefined`, a rest parameter, the
class of a library value; at any depth, of each operand at the type it is
encoded at, and of the result (`typeSays`,
`packages/tsir/src/builtins/external-operands.ts`). A member that only moves its
operand needs this too: `Array.from<U>(xs)` with `xs` a list of the variant `X`,
and with a list of the variant `Y`, were one constant at one list, and the tag
is read of the result. An argument that lands converted at the type of its place
(`us.concat(xs)`) is encoded at that type, which has the tag. A type of which
nothing is known is refused.

A key that the type of a value does not declare is not in its encoding, and an
object may have one: `x` of `{ v: number }` may be `{ v: 1, k: "a" }`. It shows
where the type of the result declares the key, `Array.of<{ v: number; k?:
string }>(x)`. `TSL-E305` asks this where a value flows to a declared type; an
external moves its operand to a type its caller writes, which is no such place.
So each value a member may take from an operand (the operand, its elements, the
values of an object it reads by key) is compared with each place it may have in
the result, whatever the member: when a value may hold a key unseen that a place
declares, at any depth, the call is refused `TSL-E214` (`movedUnseen`, the same
file). A place that is `unknown`, `{}` or a plain object shows every key. Nothing
is unseen in an object written in the call, nor in one that `Object.assign`
merges, which is exact (`TSL-E305`), and an answer of a callback has its own
check. Assign the operand to the wider type first (`const ws: W[] = xs`), where
`TSL-E305` decides, or write the object in the call.

Of what the type does not say, one table says, by member and with its ECMA-262
clause, what a member does not read (the same file); what the table does not
say is read. For a detail that is read, wherever in the operand it is held:

| The detail | Example | Decision |
| --- | --- | --- |
| the call itself fixes it | `(0.25).toFixed(2)`, `[0.5, x].join()`, `JSON.stringify({ b: 1, a: 1 }, null, 2)`, `Math.atan2(-0, y)` | part of the constant's name: two calls that differ in it are two constants |
| the run has it, as a value that lost it | a fraction in `x.toFixed(2)`; a zero in `x.toLocaleString()` or `Math.atan2(x, y)`, which tell `-0` from `0` | the run leaves the model at the call (`nonIntegral`, `signOfZero`), as the interpreted operations do (`lean/TsLean/External.lean`) |
| a callback cannot be run in the model on some argument | `xs.findLastIndex((x) => x * 0.25 > 1)` | the callback is run on every call the member can make (the elements of the iterable or of a tuple, each index below the `length` of an object written in `Array.from({ length: n }, f)`, the steps of a fold, the pairs of a sort, each match of a text in `s.replace(t, f)` with its position, the one value of `JSON.stringify(v, f)` when `f` answers a scalar) before the constant is applied, and the run ends as the callback does. Where the member reads the answer (the sign a comparator gives, the key of a group), a fraction there ends the run too: `Map.groupBy(xs, (x) => x / 2)` |
| nothing has it | the sign of `const z = -0`; the keys of an object with two declared keys (the tag of a variant is one), or an optional one, in `JSON.stringify(o, null, 2)`; `f.toString()`; `Object.isFrozen(o)`; an object `Array.from` reads by index that is not written at the call (`const o = { length: n }`: its type does not say which indexes it has); a callback whose calls are not known (a replacer of a regular expression, a `JSON.stringify` replacer that answers an object) | refused `TSL-E214` at the call; the translator refuses the same call in a TSIR from elsewhere (`TSL-E500`) |

A callback takes a call as JavaScript passes it: `undefined` for a parameter
past what the member gives, all of it for a rest parameter, and each value
converted to the type the parameter declares.

A callback is run on more calls than a member that stops early makes, so such a
run can leave the model where JavaScript answers; it never answers otherwise.

**A function input answers equal calls equally (T-P6-91).** A function a
declaration is given is an input of the theorem, quantified over Lean
functions, and those answer equal calls equally: for
`viaFn = (f: () => number) => f() - f()`, any value `viaFn f` returns is 0 or
NaN, for every `f`. In JavaScript `viaFn(Math.random)` is neither. A verified
caller cannot pass such a function (its body is judged by the rule above), but
code outside the program can, and so can a Layer (EL-COMP-011 §5). One call is
modelled as it is, so the declaration is not refused: each call relies on the
function, and the register says so. The front end records one `external`
assumption, `a:function-input.<name>.<n>`, at each call in the declaration
`<name>` (`functionInputAssumptions`, `packages/front/src/external-reads.ts`):

| The call | Entry |
| --- | --- |
| `f()`, where a value `f` can be comes from a parameter, a field, an element or the answer of such a function, also when the body may assign `f` a function of its own (`f ??= () => 1`) | at the call |
| a library member that calls the function it is handed: `xs.sort(f)`, `s.replace("a", f)`, `Effect.map(e, f)` | at the member's call; none for an operand the member only stores (`xs.push(f)`, `Effect.succeed(f)`) |
| a port operation, `clock.now()` | at the call, whatever its arguments: the handler is what a Layer binds. It covers the Effect the handler returns, on each run |
| the run of an Effect the program does not build: `yield* e`, `yield* clock.tick`, `Effect.map(e, g)`, `Effect.flatMap(a, () => e)` | at the run: an Effect is a function of its services in the model (EL-COMP-011 §2), so its two runs are equal |
| a function every value of which is a lambda or a declaration of the program | none: the calls in its body have their own |

A caller that passes its own parameter on (`g => viaFn(g)`) calls nothing itself;
a theorem about it lists the entries of `viaFn`, which it reaches (`deps`,
below). A reliance does not say the theorem is about a varying function: it says
the theorem is not. Differential testing cannot test it (EL-COMP-009 §8.6).

**A supplied function writes nothing it is handed (T-P6-110, D-30).** Where a
call hands the function a value it could write (a record, an array, a `Date`),
the model also holds only if the function does not write it, during the call or
later. EL-COMP-007 §9 admits such a call only for a function the caller of an
exported function supplies, and the entry of that call then ends "it is also
assumed to write nothing it is handed here and to keep none of it". There is one
entry for the call, not two. An admitted call that no entry would state is an
internal error of the front end.

**A value is as it was when it is read again (T-P6-302).** Code outside the
program can also write a value it was not handed: the caller holds `o` when it
passes `o` and `f`. The front end records one `external` assumption,
`a:unwritten.<name>.<n>`, for each value a declaration reads after such code can
have run, and one for each module constant such code can write; EL-COMP-007 §9
(*A value read after code outside*) has the rule. The note names the value, what
ran before the read, and what must not happen; that of a module constant names the functions of the program that are not verified and could
write it, apart from the code outside. A class that such code can reach
has one entry as well, `a:unwritten.<class>.1`, since a client can replace its members (T-P6-466): it is of every member
of the class but its construction, so a claim lists it when it reaches one. Differential testing cannot test
it: no case writes a value while the function runs.

**What the prototype of a value decides (T-P6-421, T-P6-432).** `k in v` of a value typed `unknown` finds what the prototype
of `v` has, and the model knows one prototype, `Object.prototype`. `d[k]` of a dictionary finds what its prototype has as well, and the model reads its own keys. The front end records one `external`
assumption, `a:prototype.<name>.<n>`, for each value from outside that can get to such an `in` or such a read; EL-COMP-007 §10
(*The prototype of a value from outside*) has the rule. Differential testing cannot test it: every object the
generator makes has `Object.prototype`.

**Rests on.** A theorem's `assumptions` are the union, over the declarations
it is about and every corpus declaration they reach (`deps`), of those
declarations' assumptions, plus its external hypotheses. `boundaries` holds
`model-fault` when any of them has `modelFault` other than `none`: the model
may stop there (§2.2), and an opaque external may return anything, so the theorem speaks about JavaScript behaviour on
such inputs only as far as its statement says.

`boundaries` holds `not-compared` (T-P6-411) when a function or constant the
theorem is about was compared with Node neither by itself nor through a compared
function that reaches it over `deps`. The theorem holds of the Lean model, and
nothing but the translator says that the model answers as the TypeScript does. It
stays PROVEN and the verdict does not change. The evidence is the committed PR
report of the DRT for the corpus (a module whose TSIR it did not test counts as
not compared, and so does a comparison of a function that reaches such a module:
it ran the old text of it); a project has none, so each of its theorems about a function has
the boundary. The text line of a declaration counts its theorems "about a function
never compared with Node" (a theorem about two functions stands at both),
the summary line counts such theorems (`summary.provenNotCompared`), and the
register entry `b:not-compared` gives the reason.

## 4. The assumption register

| Kind | Id | Scope | Source |
| --- | --- | --- | --- |
| `realm` | `a:realm.1` … `a:realm.9` | every module | TSIR module `assumptions` (EL-COMP-007 §10) |
| `realm-reliance` | `a:realm.6.<name>.<n>`, `a:realm.7.<name>.<n>`, `a:realm.8.<name>.<n>` | the relying declaration | manifest `realmReliances` (T-P3-11, T-P6-52, T-P6-54) |
| `input-domain` | `s:<module>#<fn>.<param name>` | `<fn>` (scope `declaration`) | manifest `schemaDomains` (EL-COMP-005 §8.2, T-P5-12): a parameter declared with an Effect schema's decoded type, of an extracted declaration; carries a `discharge` (below) |
| `exact-boundary` | `a:exact.<fn>.<param>` | `<fn>` | a `//@ exact` boundary, an assumption of kind `exact` (a `cast` in a `tsir/0.3` document) |
| `cast`, `nonNull`, `any`, `tsIgnore`, `external`, `numberInput`, `compilerOption` | `a:…` | the declaration the id names (`a:function-input.<name>.<n>`, `a:unwritten.<name>.<n>`, `a:prototype.<name>.<n>`), else each whose TSIR holds its `assumeCast` node, else each with the smallest span that contains it; the module otherwise | TSIR module `assumptions` (`compilerOption` is retired, CCR-EL-266: no producer emits it since ADR-EL-006 clause (e); it is read only from a `tsir/0.x` document that carries it) |
| `fixture-deviation` | `d:fixture.<module>` | the module | a row of `fixtures/DEVIATIONS.md` saying the fixture **Deviates from** its origin, with its human gate (e.g. H-11); the row is cited by the module in the id, and `source` is the file (`line: 1, column: 1`), never a line of it (T-TRK-19); `check-plan` refuses such a row anywhere else under `fixtures/` (T-P6-439) |
| `external-hypothesis` | `h:<constant>` | the theorems using it | §3 |
| `model-boundary` | `b:model-fault` | the functions that may stop, and the theorems that reach one | §2.2, §3 |
| `model-boundary` | `b:not-compared` | the theorems it bounds | §3 |

Each entry has `level`, `statement`, `modules`, `decls` and `source`
(repository location or `null`). Every entry's `level` is `ASSUMED`
(`judgeAssumption`): a register entry is a trust point the claims beside it
rest on, listed with the property and never a headline (§7, T-CLAIM-05, prints
it per property). A report whose entry says anything else is refused (§6).

A TSIR module assumption's `source` is `null` only for the module-wide
`a:realm.<n>`: an entry located at one declaration has its location, of kind
`realm` too (`a:realm.4.<name>`, `a:effect.sequential.<name>`; T-P6-79). These
two, `a:function-input.<name>.<n>`, `a:unwritten.<name>.<n>` and `a:prototype.<name>.<n>` are of the declaration `<name>`, whatever
their span: the instances of one generic share theirs (T-P6-91).

**Declarations that share a span (T-P6-101).** The instances of one generic
share a span, and so do the names of one `const` statement, so a span does not
say in which of them an assumption was recorded. A cast or a non-null assertion
is of the declaration whose TSIR holds the `assumeCast` node with its id, in a
body, an initialiser or a `//@` line. An assumption no node names (`any`,
`tsIgnore`, `numberInput`, an `external` that names no declaration, or the cast
of a declaration that was refused) is of **every** declaration with the
smallest span that contains it. An instance can then list a trust point of its
sibling; none loses its own.

**One id in several modules (T-P6-78, T-P6-79).** A TSIR assumption id that
names a declaration (`a:realm.<n>.<name>…`, `a:exact.<fn>.<param>`,
`a:effect.sequential.<name>`, `a:function-input.<name>.<n>`, `a:unwritten.<name>.<n>`, `a:prototype.<name>.<n>`, `a:spec.<fn>.…`) or is counted within its module
(`a:cast.<n>`, `a:nonNull.<n>`, …: a kind and a number, no name) does not name
its module, so two modules can carry the same id. Its register id is the
TSIR's when one verified module carries it, and `<id>@<module>`
(`a:realm.7.at.1@src/b.ts`, `a:cast.1@src/b.ts`) for each module when several
do: one entry per module, with that module's `statement`, `source`, `modules`
and `decls`, and the declaration's row and the theorems that reach it list
that entry. A reliance is resolved by its id and its module, never by the id
alone. Only the module-wide `a:realm.<n>` is one entry of every module.

**Input-domain discharge (T-P5-12, EL-COMP-011 §6).** An `input-domain` entry,
and no other, carries `discharge: { before, after, reason, schema, evidence }`:
`before` is `ASSUMED`; `schema` is `<module>#<name>` of the schema const;
`evidence` is the DRT record `verify` read, or `null`; `after` (`validated` or
`ASSUMED`) and `reason` (`null` when validated, otherwise the first failing
condition) are `claims.judgeInputDomain(evidence)`. For the corpus the
evidence comes from the committed PR report `.reports/tsl/drt/pr.json` (the
report check-step 80 holds the gate's run to, EL-COMP-009 §8.6); `verify
--project` reads none, so its entries stay ASSUMED with the reason "no DRT
report to rest on". The record (`inputDomainEvidence`,
`packages/cli/src/commands/verify.ts`) is `{ report, profile, seed, verdict,
fresh, drawn, cases, outside, divergences, harness }`: the report path, its
profile, seed and gate verdict; `fresh`, whether the report's `modules` list
the declaration's module with the `tsirHash` of the verified TSIR; the
report's `inputDomains` record of the parameter (`drawn`: `schema`, `type`, or
`null` when it has none; `cases`, `outside`); and the declaration's divergence
and harness counts in that run (0 when it was not run). A document that is not
a `tsl-drt-report/2` report gives `null`. The judgement is `validated` only
when the evidence exists, is fresh, the run passed, the parameter was drawn
from the schema, at least one case was checked, none was outside the domain,
and the declaration had no divergence and no harness failure. `validated` is
not a claim level: the entry's `level` stays `ASSUMED` (D-08), and the text
summary prints `verify: input domain <id>: ASSUMED → <after> (<detail>)` for
each entry, in gate mode too.

**Modules not built, in the score (T-P6-317).** The TSL-C3 line counts the
declarations of the built modules, whether or not the build step passed, and
ends with the TypeScript modules that have a translated declaration at
`not-built`. The generality census prints and records the same list.

**Realm-reliance count (T-P6-59, D-17).** After its TSL-C3 line the text
summary prints, in gate mode too, `verify: realm reliances: <r>/<e> (realm.6:
<a>, realm.7: <b>, realm.8: <c>) extracted declarations rest on a located
realm.6, realm.7 or realm.8 reliance, …`: `<e>` is the extracted values, `<r>`
those with at least one record in the manifest's `realmReliances`, and `<a>`,
`<b>`, `<c>` those with at least one on that realm. It counts declarations,
never reliances (each once per realm and once in `<r>`), and never the
module-wide `realm` entries. The count is `realmReliance`
(`packages/cli/src/tsl-c3.ts`); the generality census counts its own extraction
with it, prints it per library next to TSL-C3, and fails when `verify` prints
another figure. It is no part of TSL-C3 and no field of the report.

## 5. Locating failures

A Lean error in a corpus module is located by its source map: the
declaration whose Lean text holds the line, and its TypeScript span. A Lean
error or a forbidden token in a proof file is located through the enclosing
Lean declaration: the corpus declarations its text names, resolved in the
corpus modules the file imports. A disallowed axiom and an UNPROVEN theorem
are located through the theorem's `about`. The text summary prints each
failure as `<lean file>:<line>:<col>: <message> [in <theorem>] — at
<ts file>:<line>:<col> (<decl id>)`.

## 6. Validation and regression

`validateReport` (`packages/cli/src/commands/verify.ts`) checks the shape
(every required key, no undeclared key, value domains; a register entry's
optional `discharge` has exactly the keys of §4), that the verdict is
`pass` exactly when every step passed, that every assumption id used is in the
register and every external hypothesis is registered, and then re-judges the
document through `claimInvariants` (`packages/cli/src/claims.ts`): each
theorem's status must be what `judgeTheorem` says of its recorded `kernelChecked`
and `axioms`, every register entry's level must be ASSUMED, every
`input-domain` entry must carry a `discharge` whose `before` is `ASSUMED`,
whose `evidence` is `null` or a well-formed record and whose `after` and
`reason` are what `judgeInputDomain` says of that evidence, no other entry may
carry a `discharge` (§4), the rows must agree about the build (a module has no
row at `not-built` beside one at `built` or `missing`; no row is `built` in a
module whose generated file holds a build failure; a failed or skipped build
has no theorem in any row), `project.claimLevels`
must be `CLAIM_LEVEL_DEFINITIONS`, and `project.modules` must be sorted, unique
and non-empty on a `pass`, with 64-hex hashes. It refuses any `format` other
than `tsl-report/1`: a `tsl-report/0` document is answered with `report.format:
"tsl-report/0" is not tsl-report/1: regenerate the report with ts-lean
verify`, and nothing else of it is read. `verify` validates the report
before writing it and fails without writing it otherwise.
The digest (`--digest`, format `tsl-report-digest/0`) of a report is its
sha256 and byte size (equal digests mean byte-identical reports) and its
claim-level content in reviewable form: the verdict, the step statuses, the
summary, every theorem's status and the register's ids with their kinds.
`packages/cli/test/verify.test.ts` compares the digest of the corpus report
with the golden `packages/cli/test/golden/corpus.report.digest.json`
(regenerated explicitly with `pnpm ts-lean verify --gate --report
.reports/tsl/verify/report.json --digest
packages/cli/test/golden/corpus.report.digest.json`; the report itself,
~1.1 MB restating the corpus and the proofs, is not committed), checks two
runs are byte-identical, and checks on scratch proof libraries that a proof
that does not check fails with the TypeScript source line; that `sorry`, a
local `axiom`, `native_decide`, `decide +native`, `implemented_by` and a
`sorry`-backed `Decidable` instance are never PROVEN; that a declaration the
kernel never checked fails the kernel replay; and that hypotheses on opaque
constants (through a definition of any name, a private definition, a
structure, a class, a corpus function, a local `opaque`) are external while
attribution follows private definitions, structures and inductive types.
For a project other than the corpus (T-P2-43) the same file checks that a
well-typed project passes every step with no theorem claimed and a
byte-identical second report; that an ill-typed one exits 2 with `TSL-E001`
at its TypeScript line and nothing translated; that a kernel-checked theorem
of a `--proof-dir` library is PROVEN about the TypeScript declaration and a
proof that does not check fails the build at the TypeScript source line;
that `translate` reads `extract --out` under a root namespace of its own,
removes what it no longer generates and refuses to touch a file it does not
generate; and that modules the layout cannot hold are refused (`TSL-E510`).

## 7. The combined claims report (`tsl-claims/1`)

`ts-lean report --verify <tsl-report/1> --smt <smt-analyze/4> --drt <tsl-drt-report/2> [--divergences <file>] --out <file>`
(`packages/cli/src/commands/report.ts`; the pure combination is `combineClaims`,
`packages/cli/src/claims.ts`) is the one place where the levels of one property
meet (ADR-EL-015, D-08 Decisions 3, 6, 7, 8 and 9). It reads the three evidence
documents, judges every property of every declaration through `claims`, and
writes the canonical `tsl-claims/1` (sorted keys, no timestamp: identical
inputs give identical bytes).

**Inputs and freshness.** Each input is refused unless its format is the
expected one: a `tsl-report/0`, an `smt-analyze/2`, an `smt-analyze/3` or a `tsl-drt-report/0`
document is answered with `unsupported document: <format> (regenerate the
report: <command>)`, and a DRT report of any format other than
`tsl-drt-report/2` is answered with `unsupported document: tsl-drt-report/0
(regenerate the report: ts-lean drt --profile pr --out <dir>)` (spelled for
the format it was given): `report` exits 2 and the gate (below) exits 1. The
TSIR that was verified is `project.modules` of the verify report. The smt and
DRT reports record the hash of every module they read; evidence whose hash of
a module differs, or that is missing for a verified module, or that names a
module that is not in the verified program, is `stale` per module (`stale[]`
lists source, module and reason; the properties it feeds are `stale`, never a
claim, and the verdict fails). The DRT report records every `apps/` module
even when the run used `--only` (EL-COMP-009 §8.6: `--only` narrows the
declarations run, never the scope), so freshness is judged against all of
them.

**One DRT report per zone (T-P6-77, EL-COMP-007 §10).** The DRT report of a
program that reads local time has a `zone`, the IANA name of the one zone its
run was in; the report of any other program has no such key. `ts-lean drt
--zone <name>` writes the report of that zone where a run without the option
writes its own, `<out>/<profile>.json`. `ts-lean drt --zones matrix` writes one
report per zone of the pinned matrix, `<out>/<zone>/<profile>.json` (with its
`divergences.json`), and none over them: a zone's report is an ordinary
`tsl-drt-report/2`, so every reader takes one, and its verdict is about that
zone only. The command exits 0 only when every zone passes, and runs the
remaining zones after one fails. `--pin` holds a run to a report of the same
zone (another `zone`, or a pin with none, is a pin of another run: exit 2) and
is refused with `--zones matrix`; the replay command of a divergence names the
`--zone`.

**Clock paths are PROVEN-only (H-18, T-P6-60, EL-COMP-007 §10).** The run of a
declaration that reads the host clock on some inputs is compared on the others
only: the DRT report counts the excluded cases under the `outside` reason
`clock-read` and its `warnings` name the declaration, the count and that those
paths are PROVEN-only. A `TESTED(K, seed)` of such a declaration therefore says
nothing about them (K counts agreeing cases), and one whose every run reads the
clock is `untested` ("every one of … cases was outside the model"). A theorem
about it quantifies over every clock and is PROVEN as any other: a clock read is
an input, so it has no entry in the assumption register (§4) and appears in no
theorem's `assumptions`.

**The analyze bench stays outside the report.** `ts-lean analyze --bench` adds
`bench.entries[]` to the smt document (EL-COMP-010 section 7): one entry per
seeded bug, each naming its `module` (`bench.ts`), its `fn` and its `bug`.
The combined report does not list them, and that is decided here (CCR-EL-238),
not an omission: a seeded function is not a declaration of the verified
program (it has no verify row and no TSIR hash in `modules`), and an entry
that is REFUTED by `spec` is the seeded bug being found, which a verdict that
fails on any REFUTED spec could not carry. `declarations[]`, `summary` and the
verdict are therefore the same with or without a bench in the smt input. The
report does check it: `claimInvariants` re-judges the smt input (above), whose
bench entries must be exactly the functions of the bench catalogue
(`BENCH_CATALOGUE`, `packages/cli/src/claims.ts`), each once, in the module
`bench.ts`, with the replay record and `replayStatus` rules of a function row
and a `confirmedCount` equal to the entries REFUTED by `spec`. An entry that
names a ghost function, a swapped module, a swapped bug or a repeated or
missing function is a located violation (`bench.entries[i]
("v:bench.ts#<fn>"): ...`), the verdict is `fail` with the reason `smt input:
...`, and the gate exits 1.

**The modules are bound to the declarations.** `modules` must name exactly
the module paths the document's declarations, smt rows and DRT functions
refer to: a declaration of a module with no entry is a violation, and so is
an entry that nothing refers to (the assumption register's per-module realm
entries count as a reference: a supporting module that declares nothing is
still named there). With the gate's no-argument mode each hash is also
recomputed from a freshly extracted corpus (below).

**Per declaration.** `declarations[]` (sorted by TSIR id: verify's declaration
id, the smt row's `v:<module>#<fn>`, the DRT `key`) carries:

- `extraction`, `translation` and `build`: verify's recorded row statuses,
  bound to verify's recorded `steps` (a row claiming extracted or translated
  needs the module's hash entry and a passing `extract` or `translate` step;
  one claiming `built` or `missing` the hash entry and a `build` step that
  ran, `not-built` one that failed (§1.2); a theorem needs a passing `build`; a
  refused declaration is `not-reached` after it) and to
  the codes and Lean name of the row;
- `spec`: the judgement of the declaration's smt queries. The `spec` and
  `no-fail` queries of one source combine by the weakest (`judgeSpec`:
  BOUNDED(N) only when every query is bounded, REFUTED as soon as one replay
  confirmed); independent sources of the same property are headlined by the
  strongest sound level (REFUTED over PROVEN over BOUNDED(N) over
  TESTED(K, seed)), the weaker ones are `supporting`, and a REFUTED beside a
  BOUNDED or PROVEN is a contradiction (`contradictions[]`), never resolved
  silently;
- `fidelity`: TESTED(K, seed) or REFUTED (`judgeFidelity`) from the DRT
  counts and divergence records of the declaration and from the oracle
  replays of its smt rows (a replay where the Lean oracle disagreed with the
  real TypeScript refutes the fidelity), otherwise `untested` with its
  reason (not run, flaky, harness failure, every case outside the model).
  TESTED(K, seed) is defined by EL-COMP-009 §8.6: K is the declaration's
  agreeing cases (`ok + throw`), never its out-of-model ones (printed as a
  parameter), the seed is the run seed, and it requires K ≥ 1 and no
  confirmed or flaky divergence and no harness failure for that declaration;
- `theorems[]`: verify's theorems about the declaration (its `about`
  attribution, never a match by name) judged by `judgeTheorem` (PROVEN or
  UNPROVEN) with the register ids they rest on and their boundaries; a
  theorem about a declaration that reaches (through verify's `deps`) a
  declaration whose fidelity is REFUTED keeps PROVEN and gains the boundary
  `fidelity-refuted`, and the verdict fails (ARCHITECTURE §6); a theorem about
  a function that no comparison of the combined DRT report reached keeps PROVEN
  and gains `not-compared` (§3), and the verdict does not fail;
- `assumed[]`: the trust points the declaration rests on, each ASSUMED
  (`judgeAssumption`), never a headline.

**The trust lists are bound.** A theorem is copied into the row of every
declaration it is about and must be IDENTICAL in each of them; its `about`
(sorted, unique) names only declarations of the document and each such row
lists it. Its `boundaries` are `model-fault`, `fidelity-refuted` and `not-compared` only:
`model-fault` is present iff a declaration it reaches (its `about` and their
direct `deps`, verify's rule) has a `modelFault` other than `none` (every
declaration row records verify's `modelFault` and `stops`, and the two agree: `possible` iff there is a place),
and the register holds the `model-boundary` entry `b:model-fault` iff a function may stop
or a theorem has the boundary; `fidelity-refuted` is re-derived from
the fidelity headlines of what it reaches, and `not-compared` from the fidelity
of the functions that reach what it is about (verify's own judgement of it is
replaced: it read another DRT report). Its `assumed` (sorted, unique, all
in the register) is exactly the union of the `assumed` register ids of the
declarations it reaches plus theorem-scoped `external-hypothesis` entries.
`combineClaims` applies the same checks to what verify recorded (an
inconsistent verify report fails the verdict) and `claimInvariants` applies
them to the document. What a document alone CANNOT bind, stated exactly: (1)
the `external-hypothesis` ids of a theorem, because the document does not embed
the theorem's Lean hypotheses (an id can be added or dropped without
detection by the path mode; the no-argument gate compares them with verify's
`assumptions`); (2) verify's own record: `about`, `deps`, `modelFault`, `stops`,
`kernelChecked`, `axioms`, a row without any property and the verify report's
row list are as recorded; only the gate's no-argument mode compares them with
the freshly produced verify report (`rowViolations`: statuses, `modelFault`,
`stops`, `deps`, assumptions, and per theorem `status`, `about`, `assumptions`,
`boundaries` apart from the derived `fidelity-refuted` and `not-compared`, `kernelChecked` and
`axioms`); (3) the confirmation of an smt row's replay
for a `spec` query whose replay returned (T-PS-25, CCR-EL-286, INV-EL-011's
stated limit): an `smt-analyze/4` row records it only as its verdict word,
`REFUTED` versus `unconfirmed` (`recordedConfirmation`,
`packages/cli/src/claims.ts`), because it rests on the function's ensures
clauses, which no input document carries. Such a row relabelled
`unconfirmed` → `REFUTED` whose smt summary is re-summed therefore passes
`claimInvariants`; the combined report headlines the property REFUTED from
it (the witness is the row's own input and result) and fails its verdict.
Every other replayed row's confirmation is re-derived from its recorded
facts, the way the replay decided it, and a verdict word that disagrees is
a violation naming the row (`smt input: functions[i]: …`): a replay that
threw (`replayStatus` `thrown`) confirms, and a returned `no-fail` replay
confirms iff its recorded result is not a safe integer (`result.actual` is
neither an `{int}` within ±(2^53 − 1) nor `{negZero: true}`: `-0` is a safe
integer, as `Number.isSafeInteger` in the replay judges it). What is also bound around the word: a
REFUTED row has its replay record (input and result) and a `replayStatus`
that ran (`ok` or `thrown`), and every summary count is re-judged (a relabel
that leaves the summary as recorded fails, BDD-S51). Only the gate's
no-argument mode, which re-runs `analyze` on the corpus, rules a relabelled
`spec` row out.

**Structure first.** `claimInvariants` validates the shape of every record a
derivation reads (declarations, properties, judgements, theorems, assumed
entries, the levels as own keys of `claimLevels`, never a prototype member such
as `constructor`) before any derivation runs; a malformed document is a
located violation, never an exception (a defect of the checker itself would
still fail closed as one `claims: internal error` violation). `summary` may
hold only the claim levels, as own keys.

**Size limits.** The checker is total on the size of a document too: it never spreads
an array into a call (`push(...x)`, `Math.min(...x)` overflow the stack at about 120,000
elements, a 1.5 MB document), so an array of 300,000 elements at any position of the
five documents (claims, verify, smt, drt, divergences) is judged, not thrown on, and the
gate reports its violations. `recorded` (every value a message prints) is cut after 200
characters with a `...[truncated]` marker, so naming a 1,000,000-key object costs a
bounded walk. `ts-lean report` refuses an input document with an array longer than
`MAX_DOCUMENT_ARRAY` = 50,000 elements (the corpus has 327 declarations and 47 modules),
or nested deeper than 256 levels, with a located exit 2 naming the flag, the path and
the length, before combining anything.

**By design (D-08).** An `unconfirmed` headline (a counterexample the replay
did not confirm: an encoder bug, TSL-S8) is never a claim and is printed as
"not a confirmed bug"; it does not fail the combined verdict, and
`ts-lean analyze` exits 0 with it (it counts it in its summary and in the KPI
TSL-S8). Only a REFUTED, which carries its confirming replay record, fails.

**Exactness is not evidence (C08.12, T-CLAIM-07).** The solver says whether a
model avoided every havoc value (`exact`, EL-COMP-010 section 6), and the replay
spends that fact (EL-COMP-010 section 7: an exact counterexample is never
re-solved; one that execution does not confirm is an encoder bug, a havoc one
may be an over-approximation artifact; the reason records which). The evidence
`claims` judges therefore has no `exact` flag, and the level of a counterexample
rests on its replay alone: REFUTED iff the replay confirmed it (a havoc model
that real TypeScript confirms is a real counterexample), `unconfirmed`
otherwise, never BOUNDED, whatever the exactness. The embedded evidence record is
`{query, tier, replay}`; a `tsl-claims/1` written with an `exact` key in it is
accepted and the key is ignored.

Every property embeds the exact evidence it judged and a reference into its
source document (`smt:functions[3,4]`, `drt:functions[12]`,
`verify:theorems[7]`). `summary` counts the headlines per level (ASSUMED
counts entries), `findings[]` copies the D-06 replay findings
(`translation-divergence`, `harness`).

**Verdict and exit codes.** `verdict` is `pass` iff the verify and DRT
reports' own verdicts pass, no input violates `claimInvariants`, nothing is
stale, there is no contradiction, no REFUTED headline, no `fidelity-refuted`
boundary, no replay finding and every row's statuses agree with verify's
steps; `verdictReasons` lists each cause (empty iff `pass`). `ts-lean report`
exits 0 on pass, 1 on fail (the document is written) or when the combined
document violates its own invariants (an internal error: nothing is
written), and 2 on usage, an unreadable input or an input of the wrong
format.

**The gate (TSL-S8).** `node scripts/check-report-claims.mjs <tsl-claims.json>`
decodes the document, re-judges every level from the evidence it records
(`claimInvariants`: a PROVEN whose axioms include `sorryAx` or whose kernel
replay is missing, a REFUTED without a replay record (input and result) or
with a replay that did not confirm, a BOUNDED over a non-bounded query, a
TESTED with a divergence or K = 0, a forged contradiction, freshness, summary
or row status, a `pass` beside any cause of failure) and requires
`verdict` = `pass`; each violation is printed as `check-report-claims:
<located violation>` and the exit code is 1. With a path it cannot recompute
a TSIR hash from the document and says so (the hashes were not re-derived).
Without an argument it builds the corpus's combined report in a temporary
directory (`verify --gate`, `analyze`, `drt --profile pr`, `report`), extracts
the corpus afresh and requires every `modules[].tsirHash` to equal the hash of
the freshly extracted module and every row to equal verify's: a hash edited
in the document, or evidence produced for another TSIR, fails. A failing
sub-command fails the gate with its exit code and output; nothing is skipped.
Check step `90-report-claims.mjs` runs this mode.

**An intended refutation (T-CLAIM-10, C08.13).** The corpus carries one spec that
is false on purpose, `fixtures/apps/spec-claims.ts#grantIgnoringRevocation`
(its sibling `grantWhenAllowed` is BOUNDED(N)), so the combined report, analyze,
DRT and step 90 exercise a real REFUTED end to end. A refuted spec is a claim
about the program, not a tool failure, and the combined report records it as it
is: headline REFUTED with its confirming replay record, `summary.REFUTED` counts
it, and `verdict` is `fail` with the reason `<id>: spec is REFUTED` (`ts-lean
report` exits 1), with no format change (D-08). The gate's no-argument mode
judges that document with `checkCorpusClaims`: a `fail` whose every reason is
`<id>: spec is REFUTED` for an id of `CORPUS_INTENDED_REFUTATIONS` (declaration id
to why the spec is false) passes, and only when each listed declaration is
present, REFUTED, and has a counterexample whose TypeScript replay confirmed it
(`replay.confirmed`) with the Lean oracle agreeing (`replay.lean.k` = `agree`).
A listed declaration that is gone, no longer REFUTED or not agreed by Lean fails
the gate, so the exhibit cannot rot; any other REFUTED, and every other reason,
fails as before; a forged REFUTED without its replay record fails
`claimInvariants`. The path mode never applies the list: another project's
declaration of the same id is not the corpus's exhibit.
