# P6 generality library A: @std/semver, proven properties (T-P6-03a)

> **Task:** [T-P6-03a](../phases/P6-generality/tasks/T-P6-03a-generality-proofs-a.md) · **Library:** @std/semver, `denoland/std@f834d02`, `semver/` (D-13, H-14; vendored by T-P6-01b at `fixtures/generality/std-semver@f834d02`) · **Date:** 2026-12-15 · **Proofs:** [`proof/TsLeanProofs/Generality/A/SemverProofs.lean`](../../proof/TsLeanProofs/Generality/A/SemverProofs.lean)

## Command

```sh
pnpm -s ts-lean verify --project fixtures/generality/std-semver@f834d02/tsconfig.ts-lean.json \
  --proofs SemverProofs --proof-dir proof/TsLeanProofs/Generality/A \
  --report .tmp/semver/report.json --gate
```

Result (exit 0, verdict `pass`): `build: pass — lake build TsLeanProject SemverProofs: ok`, `audit: pass — check-lean-axioms TsLeanProject SemverProofs: clean`, `theorems: pass — 27 theorems in SemverProofs, 27 PROVEN, 0 UNPROVEN; kernel replay of 277 declarations ok`; summary: 195 declarations, 140 extracted, 139 translated, 27 theorems PROVEN (13 lemmas about no declaration), 3 declarations with PROVEN theorems. The report is a function of the fixture, the translator and the proof file; it is not committed (`.tmp/` is scratch).

## What extracts in the D-13 §6 core

D-13 §6 registered the core `compare` (`compare.ts`) with `compareNumber`, `checkIdentifier`, `compareIdentifier` (`_shared.ts`), and `equals`, `greaterThan`, `lessThan`. Measured before writing any proof (the same command without `--proofs`):

| Declaration | Outcome | Cause |
| --- | --- | --- |
| `compareNumber` | translated | |
| `compareIdentifier` | translated | |
| `checkIdentifier` | refused by the translator, `TSL-E500` | `if (v1.length && !v2.length)`: `&&` over a `number` and a `boolean`; filed as T-P6-50 |
| `compare` | refused by the front end, `TSL-E303` | `if (version1 === version2) return 0;`: identity comparison of two `SemVer` records (R-Identity, spec 007 §5, kept by H-11); the risk the 2026-12-01 plan entry named |
| `equals`, `greaterThan`, `lessThan` | refused, `TSL-E217` | callers of the refused `compare` |

Per the task's plan entry ("properties 1-3 must be stated on what does extract (the `_shared.ts` comparators)"), the properties are stated on the two translated comparators `compare` is built from. The fixture is unchanged (D-13 C6).

## Proven properties

Every theorem is about the emitted definitions `TsLeanProject.Semver.Shared.compareNumber` / `compareIdentifier`; the report ties each to its TS declaration (`about`), kernel-checked, axioms `propext`, `Quot.sound`, `Classical.choice` only.

| D-13 §6 / upstream test | Theorem (`SemverProofs.`) | About | Statement |
| --- | --- | --- | --- |
| 1. reflexivity (`compare_test.ts` "handles prerelease", `1.2.3` vs `1.2.3`) | `compareNumber_refl` | `v:semver/_shared.ts#compareNumber` | `compareNumber a a = pure 0` for every `a` other than `NaN` and `frac` |
| 2. antisymmetry (`compare_test.ts` tables, both directions) | `compareNumber_antisymm` | `#compareNumber` | `compareNumber b a = compareNumber a b >>= neg` for **every** `a b` (throws and model faults included) |
| "compare() throws on NaN" | `compareNumber_nan` | `#compareNumber` | a `NaN` operand throws `Error("Cannot compare against non-numbers")` |
| 1. reflexivity (`1.2.3-alpha.0.pr.1` vs itself) | `compareIdentifier_refl` | `#compareIdentifier` | `compareIdentifier o o = pure 0` for every identifier list without a `frac` element (`NaN` allowed) |
| 2. antisymmetry | `compareIdentifier_antisymm` | `#compareIdentifier` | `compareIdentifier o2 o1 = compareIdentifier o1 o2 >>= neg` for every pair of lists |
| "handles prerelease", `1.2.3-alpha.0.pr.1` vs `1.2.3-alpha.0.2` is 1 (SemVer §11.4.3) | `compareIdentifier_string_above_number` | `#compareIdentifier` | after any common prefix, a string identifier ranks above a numeric one, whatever follows |
| "handles prerelease", `1.2.3-alpha.0.pr.1` vs `1.2.3-beta.0.pr.1` is -1 | `compareIdentifier_alpha_below_beta` | `#compareIdentifier` | the table row on the pre-release lists |

The loop is not re-modelled: `compareIdentifier_eq` proves the emitted `TsLean.Loop.run` equal to a structural recursion `cmpSpec` over the two lists (induction on the iterations left), and the properties follow by induction over `cmpSpec`.

**Premises, and why each is honest.** `frac` is the model's erased fraction: comparing it stops with the fault `nonIntegral`, so reflexivity excludes it; antisymmetry needs no premise. `ArrLen` (each array has fewer than 2^32 elements) holds for every JavaScript array (ECMA-262 §10.4.2) and keeps the loop index inside the checked-arithmetic range. Realm assumptions `a:realm.1`–`a:realm.6` and `a:trust-1` ("compareNumber: numeric inputs range over all JS numbers") are attached by the report.

**Sensitivity (mutants of a scratch copy of the fixture, not committed; same command with `--project .tmp/mutN/tsconfig.ts-lean.json`):** M1 `if (a === undefined) return -1` → `return 1` and M3 deleting `if (a > b) return 1` each fail the build at `compareIdentifier_eq`; M2 `a < b ? -1 : 1` → `a < b ? -1 : 0` fails `compareNumber_antisymm`. All three exit 1 with the error located at the TS declaration.

## Not proven, and why

- D-13 §6.3 (build metadata ignored), §6.5 (`greaterThan`/`lessThan` against `compare`): about `compare` and its callers, refused `TSL-E303` by design (H-11). Re-admitting them needs an owner decision on R-Identity for a reference-equality fast path; not proposed here.
- D-13 §6.4 (a pre-release below its release): carried by `checkIdentifier`, refused `TSL-E500`; T-P6-50.
- DRT TESTED / SMT BOUNDED evidence: `ts-lean drt` and the SMT path take the repository corpus only (no `--project`), so they do not reach a D-13 library; not applicable with today's tooling.
- No `pnpm check` step rebuilds this proof library (it imports the generated project namespace, outside `TsLeanProofs`): T-P6-51.
