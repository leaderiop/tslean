# EL-COMP-013 — The verification report (`tsl-report/0`)

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-COMP-013 |
> | Revision | 1.0 |
> | Effective Date | 2026-09-30 |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |
> | Change History | 1.0 (2026-09-30): CCR-EL-166 — T-P2-10 establishes `ts-lean translate`, `ts-lean verify` and the `tsl-report/0` document: the pipeline steps and exit codes, the report shape, the PROVEN/UNPROVEN claim levels (BOUNDED, TESTED, REFUTED, ASSUMED reserved), the assumption register, how a theorem is attributed to TypeScript declarations and to the assumptions it rests on, and how failures are located at TypeScript source lines. |

This document specifies what `ts-lean verify` checks and what its report may
claim. The rule every clause serves: **the report never overstates**. A
declaration is reported with a theorem only when that theorem exists in the
built proof library; a theorem is PROVEN only on the kernel's own account of
its axioms; and every theorem lists what it rests on.

## 1. Commands

### 1.1 `ts-lean translate`

`ts-lean translate [--tsir <dir>] [--out <dir>] [--check]` reads TSIR goldens
(`manifest.json` in the `tsir-goldens/1` layout plus one module document per
module named by the manifest) and writes the Lean workspace
(`TsLeanCorpus.lean`, `TsLeanCorpus/**`: modules, `tsl-map/1` source maps
(EL-COMP-004), externals, shapes, DRT oracles). TSIR is consumed only through
the strict decoder (EL-COMP-005 §8.2): the manifest states the version, and a
version outside the accepted range, an undeclared key at any depth, or a
module document the manifest does not name is refused. The output is byte
for byte what `scripts/gen-corpus-lean.mjs` produces (one implementation,
`packages/cli/src/corpus.ts`).

| Exit | Meaning |
| --- | --- |
| 0 | every declaration translated (written, or identical under `--check`) |
| 1 | a declaration was refused by the translator (listed with its code and TS location; files written) |
| 2 | input refused: usage error, unreadable or undecodable TSIR |
| 3 | `--check`: a stale, missing or orphan file |

### 1.2 `ts-lean verify`

`ts-lean verify [--gate] [--report <file>] [--root <dir>] [--lake-root <dir>]
[--proofs <LeanLib>] [--project <tsconfig>]` runs five steps, always in this
order, and records each as `pass`, `fail` or `skipped`:

1. **extract** — the TypeScript project (`fixtures/tsconfig.json`) extracts
   to the committed TSIR goldens, byte for byte. A project that cannot be
   opened, or whose source no longer extracts to the goldens, fails.
2. **translate** — the committed goldens, strictly decoded, translate to the
   committed Lean corpus, byte for byte.
3. **build** — `lake build TsLeanCorpus <ProofLib>` succeeds.
4. **audit** — `scripts/check-lean-axioms.mjs` passes on `TsLeanCorpus` and
   on the proof library: no `axiom`, `sorry`, `admit` or `native_decide`
   token, no declaration depending on an axiom outside `propext`,
   `Classical.choice`, `Quot.sound`.
5. **theorems** — every theorem of the proof library is read from the BUILT
   environment (§3); the step fails if any is UNPROVEN or a translated
   declaration is missing from the environment.

A step whose input failed is `skipped` (audit and theorems need the build),
never assumed. The verdict is `pass` exactly when every step passed.

| Exit | Meaning |
| --- | --- |
| 0 | verdict `pass` |
| 1 | a step failed or was skipped |
| 2 | usage error, or the project was refused before anything was checked |

`--gate` prints only the step lines and located failures (the per-declaration
table is in the report). `--project` naming a project other than the corpus
extracts it and reports every other step `skipped` (no committed workspace
exists for it), so the verdict is `fail`. `--lake-root`/`--proofs` select a
proof library in another Lake workspace that requires this repository (a
scratch proof never touches the repository).

## 2. The report

Canonical JSON (sorted keys, two-space indent, trailing newline), no
timestamp, no absolute path: two runs on the same inputs are byte-identical.
The shape, with illustrative values (keys shown sorted by meaning, not as
serialized):

```json
{
  "format": "tsl-report/0",
  "verdict": "pass",
  "project": { "tsconfig": "fixtures/tsconfig.json", "sourceRoot": "fixtures", "scope": "fixtures/apps",
               "tsirSchemaVersion": "tsir/0.2", "tsirProducedVersion": "tsir/0.2",
               "leanToolchain": "leanprover/lean4:4.34.0", "proofLibrary": "TsLeanProofs",
               "claimLevels": { "PROVEN": "…", "UNPROVEN": "…" } },
  "steps": [ { "step": "extract", "status": "pass", "detail": "…", "failures": [] } ],
  "summary": { "declarations": 323, "extracted": 248, "extractionRefused": 75, "translated": 248,
               "translationRefused": 0, "built": 248, "declarationsWithProvenTheorems": 155,
               "theorems": 595, "proven": 595, "unproven": 0,
               "theoremsAboutNoDeclaration": 125, "theoremsWithExternalHypotheses": 49 },
  "assumptions": [ { "id": "a:realm.6.simplify.1", "kind": "realm-reliance", "statement": "…",
                     "scope": "declaration", "modules": ["apps/simplify-policy.ts"],
                     "decls": ["v:apps/simplify-policy.ts#simplify"], "source": { "file": "…", "line": 1, "column": 1 } } ],
  "declarations": [ { "id": "v:apps/simplify-policy.ts#simplify", "module": "apps/simplify-policy.ts",
                      "kind": "function", "span": { "file": "…", "start": 0, "end": 0, "line": 1, "column": 1 },
                      "extraction": { "status": "extracted", "codes": [] },
                      "translation": { "status": "translated", "codes": [], "lean": "TsLeanCorpus.Apps.SimplifyPolicy.simplify" },
                      "build": "built", "modelFault": "possible", "opaques": [], "deps": ["…"],
                      "assumptions": ["a:realm.1", "a:realm.6.simplify.1"],
                      "theorems": [ { "name": "TsLeanProofs.SimplifyPolicy.…", "status": "PROVEN" } ] } ],
  "theorems": [ { "name": "…", "file": "proof/TsLeanProofs/SimplifyPolicy.lean", "line": 1, "status": "PROVEN",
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
repository.

### 2.1 Declarations

Every TSIR function, constant and type of the goldens, and every front-end
refusal of the manifest, is one row — a refused declaration is reported,
never absent. Per row:

- `extraction`: `extracted`, or `refused` with the `TSL-E` codes;
- `translation`: `translated` (with the Lean name), `refused` by the
  translator (codes), `not-reached` (refused before TSIR), or `missing`;
- `build`: `built` (present in the built environment), `missing`,
  `not-reached`, or `not-determined` (the build did not pass);
- `modelFault`: `possible` when the definition's dependency closure through
  `TsLeanCorpus` and `TsLean` reaches `TsLean.JsFault.model` or an opaque
  constant, `none` when no such path exists (a syntactic over-approximation),
  `not-determined` otherwise; `opaques` lists the opaque constants reached;
- `deps`: the corpus declarations the definition reaches;
- `assumptions`: register ids in force for the declaration (§4);
- `theorems`: the theorems about it (§3), each with its status.

## 3. Theorems and claim levels

Theorems are read by a metaprogram (`lake env lean`) from the built
environment: every theorem of the proof library's namespace with a
declaration range (auto-generated ones such as `brecOn` and equation lemmas
have none and are not claims).

- **PROVEN**: `collectAxioms` (what `#print axioms` prints) is within
  {`propext`, `Classical.choice`, `Quot.sound`}. It holds under the
  hypotheses and assumptions listed with it.
- **UNPROVEN**: anything else, `sorryAx` included. Never a claim; the
  theorems step fails.
- **BOUNDED(N)**, **TESTED(K, seed)**, **REFUTED**, **ASSUMED**: reserved
  (ARCHITECTURE §6; SMT and DRT evidence, T-PS-07). A report never prints
  PROVEN for a property resting on bounded or tested evidence.

**About.** A theorem is about the corpus declarations its statement names,
through the proof library's own definitions (unfolded transitively), mapped to
TSIR ids by the source maps (a constructor or projection maps to its type). A
theorem about no corpus declaration is a lemma (`about: []`).

**Hypotheses.** Every Prop binder of the statement is classified. It is
**external** when its type, with the proof library's definitions unfolded,
mentions an opaque external of `TsLeanCorpus.External` (e.g. `ExtEvery`,
`ExtSlice`, `SortSpec`, the `Number.is*` `Specs`): the theorem assumes a
behaviour of code the model does not define, and the hypothesis enters the
register as `h:<constant>`. Otherwise it is a **premise** (a precondition on
the inputs, e.g. `colonFree s`), part of what the statement says, not an
assumption.

**Rests on.** A theorem's `assumptions` are the union, over the declarations
it is about and every corpus declaration they reach (`deps`), of those
declarations' assumptions, plus its external hypotheses. `boundaries` holds
`model-fault` when any of them has `modelFault` other than `none`: the model
stops with a model fault where JavaScript computes outside it, and an opaque
external may return anything, so the theorem speaks about JavaScript behaviour on
such inputs only as far as its statement says.

## 4. The assumption register

| Kind | Id | Scope | Source |
| --- | --- | --- | --- |
| `realm` | `a:realm.1` … `a:realm.6` | every module | TSIR module `assumptions` (EL-COMP-007 §10) |
| `realm-reliance` | `a:realm.6.<name>.<n>` | the relying declaration | manifest `realmReliances` (T-P3-11) |
| `exact-boundary` | `a:exact.<fn>.<param>` | `<fn>` | a `//@ exact` boundary, a `cast` assumption |
| `cast`, `nonNull`, `any`, `tsIgnore`, `external`, `numberInput`, `compilerOption` | `a:…` | the declaration whose span contains the assumption or whose TSIR names it; the module otherwise | TSIR module `assumptions` |
| `fixture-deviation` | `d:fixture.<module>` | the module | a `fixtures/README.md` provenance row saying the fixture **Deviates from** its origin, with its human gate (e.g. H-11) |
| `external-hypothesis` | `h:<constant>` | the theorems using it | §3 |
| `model-boundary` | `b:model-fault` | the theorems it bounds | §3 |

Each entry has `statement`, `modules`, `decls` and `source` (repository
location or `null`).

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
(every required key, no undeclared key, value domains) and the claim
invariants: a PROVEN theorem has only allowed axioms, the verdict is `pass`
exactly when every step passed, every assumption id used is in the register,
every external hypothesis is registered. `verify` validates the report
before writing it and fails without writing it otherwise.
`packages/cli/test/verify.test.ts` compares the corpus report with the golden
`packages/cli/test/golden/corpus.report.json` (regenerated explicitly with
`pnpm ts-lean verify --gate --report packages/cli/test/golden/corpus.report.json`),
checks two runs are byte-identical, and checks that a scratch proof that does
not check, and one using `sorry`, fail with the TypeScript source line.
