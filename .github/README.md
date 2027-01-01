<p align="center">
  <img src="../docs/assets/readme/hero.svg" alt="ts-lean: a TypeScript function, sumBelow, is translated to Lean 4, and a theorem about it is checked by the Lean kernel" width="100%">
</p>

<p align="center">
  <a href="https://github.com/leaderiop/tslean/actions/workflows/check.yml"><img alt="check" src="https://github.com/leaderiop/tslean/actions/workflows/check.yml/badge.svg?branch=main"></a>
  <a href="https://github.com/leaderiop/tslean/blob/main/lean-toolchain"><img alt="Lean 4.34" src="https://img.shields.io/badge/Lean-4.34.0-4CC9A6"></a>
  <a href="https://github.com/leaderiop/tslean/blob/main/package.json"><img alt="TypeScript 7" src="https://img.shields.io/badge/TypeScript-7-3178C6"></a>
  <a href="https://github.com/leaderiop/tslean/blob/main/LICENSE"><img alt="Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-8E99B8"></a>
</p>

**ts-lean** translates ordinary TypeScript into Lean 4, so that you can state
properties of your code as theorems and have the Lean kernel check the proofs.

It reads your project with the official TypeScript 7 checker, lowers it to
TSIR, a versioned and typed intermediate representation, and emits Lean code
over **TsLean**, a Lean model of JavaScript semantics: IEEE-754 numbers,
UTF-16 strings, arrays, maps, sets, objects, exceptions and loops. A proof is
about the code you ship, not about a hand-written model of it.

Because the translation itself could be wrong, ts-lean checks it as well.
Differential random testing runs the same inputs through Node and through the
translated Lean and reports any disagreement as a translator bug. An SMT
analyzer (Z3) looks for counterexamples, and each one is replayed on both
sides before it is reported.

> [!NOTE]
> ts-lean is research software, under active development and not yet
> published to npm. The supported TypeScript subset grows with each phase:
> see [what is supported](#what-is-supported) before you rely on it.

## Contents

- [How it works](#how-it-works)
- [An example](#an-example)
- [Quick start](#quick-start)
- [What is supported](#what-is-supported)
- [Project status](#project-status)
- [Repository layout](#repository-layout)
- [Documentation](#documentation)
- [Contributing](#contributing)
- [License](#license)

## How it works

<p align="center">
  <img src="../docs/assets/readme/pipeline.svg" alt="The ts-lean pipeline: your TypeScript, the front end on the TypeScript 7 checker, TSIR, the translator, and the Lean kernel, which checks your proofs against the generated code and the TsLean library. smt and drt are untrusted bug finders beside the path." width="100%">
</p>

| Stage | Package | What it does |
|---|---|---|
| front | [`packages/front`](../packages/front) | Loads a `tsconfig` project through the TypeScript 7 checker and lowers every declaration to TSIR. An ill-typed project is refused, with the TypeScript diagnostic. |
| TSIR | [`packages/tsir`](../packages/tsir) | The versioned IR: a schema, a strict decoder and golden files. Everything after this point reads TSIR, never TypeScript. |
| translate | [`packages/translate`](../packages/translate) | Emits Lean 4 for each declaration it supports, or refuses it with a reason and the TypeScript location. |
| TsLean | [`lean/TsLean`](../lean/TsLean) | The Lean library the generated code is written in: JavaScript values and operations, with reasoning principles (loop invariants, specs) for proofs. |
| verify | [`packages/cli`](../packages/cli) | `ts-lean verify` builds the generated code and your proofs with `lake`, audits the axioms each theorem depends on, and reports every theorem as PROVEN or UNPROVEN against the TypeScript it is about. |
| drt | [`packages/drt`](../packages/drt) | Differential random testing: Node against the Lean oracle on the same inputs. The nightly CI run covers at least 10⁶ cases. |
| smt | [`packages/smt`](../packages/smt) | `ts-lean analyze`: Z3 searches for counterexamples, which are replayed in Node and in Lean before they are reported. |

Colour in the diagram is trust. Only the teal parts are trusted: the Lean
kernel and what it checks. drt and smt find bugs, and prove nothing.

## An example

The TypeScript is a plain function, unchanged
([`loops/input.ts`](../packages/translate/test/fixtures/loops/input.ts)):

```ts
export const sumBelow = (n: number): number => {
  let s = 0
  let i = 0
  while (i < n) {
    s = s + i
    i = i + 1
  }
  return s
}
```

ts-lean translates it to a Lean `def sumBelow` over `TsLean.JsNum`
([`EmittedLoops.lean`](../lean/TsLean/Examples/EmittedLoops.lean)). A proof
then states, for every non-negative integer `m` whose result is a safe
integer, that the loop computes `m(m−1)/2`
([`EmittedLoopProofs.lean`](../lean/TsLean/Examples/EmittedLoopProofs.lean)):

```lean
theorem sumBelow_eq {ε : Type} (m : Int) (h0 : 0 ≤ m)
    (hsum : JsNum.safeInt (m * (m - 1) / 2)) :
    sumBelow (ε := ε) (JsNum.int m) = pure (JsNum.int (m * (m - 1) / 2)) := by
  have hm := safe_of_tri m h0 hsum
  unfold sumBelow
  dsimp only
  apply run_bind_eq_of_measure
  -- …a loop invariant, 2·s = i·(i − 1), and a decreasing measure
```

`pnpm check` regenerates the Lean from the TypeScript and compares it byte
for byte, so the theorem is always about the current translation. It also
re-runs the function in Node to confirm each proved statement.

## Quick start

You need [Node](https://nodejs.org) ≥ 22.12 (CI uses the version in
[`.node-version`](../.node-version)), [pnpm](https://pnpm.io) 10 and
[elan](https://github.com/leanprover/elan), the Lean version manager. elan
installs the Lean version pinned in [`lean-toolchain`](../lean-toolchain).

```sh
git clone https://github.com/leaderiop/tslean.git
cd tslean
pnpm install --frozen-lockfile
pnpm ts-lean --help
```

Verify a project of your own, with a proof library:

```sh
pnpm ts-lean verify --project path/to/tsconfig.json \
  --proofs MyProofs --proof-dir path/to/proofs
```

[Getting started](../docs/getting-started.md) walks through this from an
empty folder: a TypeScript function, a theorem about it, a PROVEN report,
and what a proof that does not check looks like.

| Command | Purpose |
|---|---|
| `ts-lean verify` | Extract, translate, build, audit and report theorem status |
| `ts-lean drt` | Differential random testing, Node against the Lean oracle |
| `ts-lean analyze` | SMT counterexample search, every finding replayed |
| `ts-lean extract` / `translate` | Run one stage: TypeScript to TSIR, TSIR to Lean |
| `ts-lean report` | Combine the verify, drt and analyze reports into one claim per property |

The [CLI reference](../docs/cli.md) has every flag, exit code and report
format.

## What is supported

The front end and the translator handle a growing subset of TypeScript:

- functions, arrow functions and closures, `let` and `const`;
- `if`, `switch`, and the loops `while`, `do`, `for` and `for…of` (over
  arrays and sets), with labelled `break` and `continue`;
- `throw` and `try`/`catch`/`finally`;
- interfaces, type aliases, string enums and discriminated unions;
- numbers and strings with JavaScript's exact semantics, template literals,
  arrays, `Map`, `Set`, and `Date` in UTC;
- classes whose instances behave as values (no mutable fields);
- Effect programs, through an adapter.

Anything else is refused one declaration at a time, with a `TSL-E` code at
its TypeScript location, and the rest of the project is still translated:

```text
index.ts:5:1: TSL-E107 Class types are outside the verified subset: class Counter:
  TSL-E121 member is a mutable field (count): a write to it mutates the instance
  (TSL-E311), which a record value does not model
extract: 2 declarations, 1 extracted, 1 refused, 2 error diagnostics
```

Code that depends on the host is refused on purpose: the clock, the local
time zone, `await`. So are `this` outside methods, `delete`, `for…in`, `with`,
regular expression literals and tagged templates.

To show that this is not limited to hand-picked code, the
[generality corpus](../fixtures/generality) measures it on five open-source
libraries: compare-versions, luxon, std-semver, tempo and zod.

Of a larger program, an authorization library written with Effect:

<!-- qadi-figure: made by `node scripts/tsl-census.mjs --translate`, do not edit -->
qadi at commit `e0365e0d`, its core opened as one project
(`packages/core/tsconfig.src.json`): of 995 declarations, 115 functions and
values are extracted, 115 of them translated to Lean and 115 accepted by Lean,
and nothing is proven about them, because no proof was written. 512 declarations
are refused. The others are 309 types, 111 of them accepted by Lean, and 59
re-exports.
<!-- /qadi-figure -->

The specifications are the authority:
[construct coverage](../spec/components/016-construct-coverage.md) gives the
status of every TypeScript construct,
[diagnostics](../spec/components/008-tsl-diagnostics.md) explains every
`TSL-E` code with a suggested rewrite, and
[the Effect adapter](../spec/components/011-effect-adapter.md) covers Effect.

## Project status

The work is planned in phases, each with a measured exit gate
([`.plan/README.md`](../.plan/README.md); live status in
[`.plan/TRACKER.md`](../.plan/TRACKER.md)).

| Phase | Goal | Status |
|---|---|---|
| M0 | Stabilise the original effect-lean prototype | done |
| P0 | Front end on the TypeScript 7 checker, emitting TSIR | nearly done |
| P1 | TsLean: JavaScript semantics in Lean | done |
| P2 | TSIR to Lean translator | in progress |
| P3 | Ownership and aliasing analysis | nearly done |
| P4 | Differential random testing | nearly done |
| PS | SMT analyzer (Z3) | nearly done |
| P5 | Effect, Promise, JSON and Schema adapters | nearly done |
| P6 | Generality on open-source libraries | in progress |
| P7 | Cut-over: remove the legacy pipeline | not started |

**About the names.** The project started as *effect-lean*, a translator for a
curated dialect of Effect code. It is becoming *ts-lean*, which works on
ordinary TypeScript. Until phase P7 both live here: `src/` and
`lean/EffectLean` are the legacy pipeline, and `packages/` is ts-lean.

## Repository layout

| Path | Contents |
|---|---|
| [`packages/`](../packages) | ts-lean: `front`, `tsir`, `translate`, `drt`, `smt` and the `cli` |
| [`lean/`](../lean) | Lean sources: `TsLean` (the semantics library), `TsLeanCorpus` (generated), `EffectLean` (legacy) |
| [`proof/`](../proof) | Proof libraries about the corpus and the generality libraries |
| [`spec/`](../spec) | Normative specifications, decisions and the traceability matrix |
| [`fixtures/`](../fixtures) | Test corpora, goldens and the generality libraries |
| [`scripts/`](../scripts) | `pnpm check` and its gates |
| [`docs/`](../docs) | User guides |
| [`.plan/`](../.plan), [`.tasks/`](../.tasks) | The development plan, one file per task, with its review history |
| [`.harness/`](../.harness), [`.agents/`](../.agents) | The development process and the roles it draws on |
| [`.reports/`](../.reports) | Recorded measurements: CI, DRT, mutation testing, nightly runs |

## Documentation

- [Getting started](../docs/getting-started.md): from an empty folder to a PROVEN theorem
- [CLI reference](../docs/cli.md): every command, flag, exit code and report format
- [Construct coverage](../spec/components/016-construct-coverage.md) and [diagnostics](../spec/components/008-tsl-diagnostics.md): what is supported, and what each `TSL-E` code means
- [Specifications](../spec/README.md): the normative documents, which win over the guides
- [Vision](../VISION.md) and [product requirements](../PRD.md)

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first:
`pnpm check` must pass, and a change to behaviour starts from its
specification. Please follow the [code of conduct](CODE_OF_CONDUCT.md), and
report security issues as described in [SECURITY.md](SECURITY.md), not in
public issues.

## License

ts-lean is licensed under the [Apache License 2.0](../LICENSE). Third-party
components are listed in [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).
