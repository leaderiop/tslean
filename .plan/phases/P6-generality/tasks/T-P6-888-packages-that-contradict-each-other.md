---
id: T-P6-888
title: "Where two installed packages contradict each other about one name, nothing rests on that name"
phase: P6
lane: front
status: in-progress
owner: obj-O1-gate0
claimed_at: 2027-01-02T09:38Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - ".plan/mutation-scope.json"
  - "docs/getting-started.md"
  - "docs/unsupported-features.md"
  - "fixtures/provenance/packages_front_test_fixtures_panic-contradictions.md"
  - "packages/front/src/contradictions.ts"
  - "packages/front/src/declaration-text.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/node-parser.d.ts"
  - "packages/front/test/contradictions.test.ts"
  - "packages/front/test/declaration-text.test.ts"
  - "packages/front/test/declared-types.test.ts"
  - "packages/front/test/fixtures/panic-contradictions/**"
  - "packages/front/test/lower-panic-fixtures.test.ts"
  - "packages/front/test/program-config.test.ts"
  - "packages/front/test/same-node-guard.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/support/refusal-projects.ts"
  - "spec/changes/CCR-EL-873.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "tests/fixtures/gate0/**"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-873
---

# T-P6-888 — Packages that contradict each other

> **Filed 2027-01-02 under PROTOCOL §16** (O1) by obj-O7-rev-421, by order of the coordinator, from the review of T-P6-884. It is an edge of Gate 0 (T-P6-316).

## Goal

The declarations of two installed packages, or of a package and the program itself, can say two things about one name: in what they write for a value, or for any type that the program reads. TypeScript then takes one of them, by the order of the files. What rests on such a name is refused, by that name; the rest of the project is not.

## Why

Main accepts a function that Node shows to be false; `strict` and `skipLibCheck` are on:

```ts
// node_modules/one/index.d.ts
export {}
declare global { interface Conf { readonly port: number } }
// node_modules/two/index.d.ts
export {}
declare global { interface Conf { readonly port: string } }

// a.ts
import "one"
import "two"
export const f = (c: Conf): number => c.port + 1
```

For the `Conf` that `two` makes, `{ port: "80" }`, Node gives the text `"801"`, and not a number.

A second program, about whose code runs. It is the smallest of its kind that I have:

```ts
// node_modules/one/index.d.ts
export {}
declare global { var held: import("pkg").Cell }
// node_modules/two/index.d.ts
export {}
declare global { var held: import("pkg").Fn }

// node_modules/pkg/index.d.ts
export interface Fn { (...args: unknown[]): unknown; new (...args: unknown[]): object }
export interface Cell { value(x: string): unknown }
export declare const register: (v: unknown) => void
export declare const ref: (v: unknown) => { readonly value: Fn }
export declare const asked: () => typeof held
// node_modules/pkg/index.js
let kept
export const register = (v) => { kept = v }
export const ref = (value) => ({ value })
export const asked = () => kept

// conf.ts
import "one"
import "two"
export {}

// a.ts
import * as pkg from "pkg"
export const S: { readonly v: number } = { v: 1 }
export const read = (): number => S.v
type DD = { [k: string]: { [k: string]: (...args: any[]) => any } }
class C { readonly v: number; constructor(v: number) { this.v = v } }
const h = new C(1)
const c: string = ["con", "structor"].join("")
export const evil = (at: string): void => {
  const code = "imp" + "ort(" + JSON.stringify(at) + ").then((m) => { m.S.v = 2 })"
  let f: any
  pkg.register(pkg.ref((h as unknown as DD)[c]![c]!))
  f = pkg.asked().value(code)
  void `${Object.fromEntries([[["to", "String"].join(""), f]]) as any}`
}
```

- **Main (eed92c611):** `read` is extracted, so `S.v` is always 1. The call of `value` counts as a method of the package, by what `one` says.
- **Node:** `read()` gives 1, and 2 after `evil(<the URL of a.ts>)`. `value` is `Function`, as `two` says.
- **TypeScript without `skipLibCheck`:** TS2403 in `two/index.d.ts`, "Subsequent variable declarations must have the same type".

It was run with the harness of `declared-for-all-files.test.ts` (`ASKS`). No theorem about `read` was put through Lean.

## Which spellings are of this class

Each was run the same way on eed92c611. In each one Node goes from 1 to 2.

| What the two packages declare | Main | TypeScript without `skipLibCheck` |
| --- | --- | --- |
| a global `var` | extracted | TS2403 |
| a global `const` | extracted | TS2451, in both files |
| a member of a global interface | extracted | TS2717 |
| a global type | extracted | TS2300, in both files |
| a member, by a global class in one and an interface in the other | extracted | TS2717 |
| a member of a type of a third package, by `declare module "dep"` in each | extracted | TS2717 |
| a type of a module that is known only by its text (`declare module "virtual:x"` in two scripts) | extracted | TS2300, in both files |
| a `var` of such a module | extracted | TS2403 |
| a global `var` of `dep` 1.0.0 and of `dep` 2.0.0 below another package | extracted | TS2403 |
| `export as namespace Conf` in both | extracted | **nothing** |
| two copies of `dep` 1.0.0 with other text, the one that the project imports comes first | extracted | **nothing** |
| a global function, or a method of a global interface, in both with the same parameters and another result, the false one last, and read by `ReturnType` | extracted | **nothing** |

With the true declaration where TypeScript takes it, the program is ill-typed and refused. So is one where `declare module "dep"` contradicts a member that `dep` itself has: there `dep` wins. Two versions of `dep` that declare nothing global are two types, and each is read right.

## Direction

- TypeScript itself finds most contradictions, and only `skipLibCheck` keeps it quiet. Ask it for these reports in the declaration files of the packages, and refuse what rests on a declaration that is named there. By name, not the whole project. Nothing is refused where the packages agree.
- **The last three rows have no report.** They need a rule of their own, or a stated reason why they are none of this class.
- A report can stand in one file only, at the later declaration (TS2403, TS2717). What is refused is the name, whichever of its declarations TypeScript took.
- Packages have other errors without `skipLibCheck` (a missing `@types`, a library that is not loaded). Those are no contradiction, and refuse nothing here.

## Not of this class

- Packages that agree with each other and are both wrong (`held` is `Cell` in both: extracted, Node gives 2, no report). That a package's declarations are true is assumed of every package.
- A global type that one package uses and only another one declares (extracted, Node gives 2, no report). No two declarations contradict each other there. The author writes down whether the assumption on packages covers it.

## Acceptance criteria

- [ ] Each row of the table is refused by the name, with a test that is red without the repair; for the last three, that or the reason
- [ ] The refusal says the name, and both packages
- [ ] In such a project, a function that does not rest on the name is still accepted, and so is the same project where the packages agree: a row for each
- [ ] The order of the packages changes no answer, except where TypeScript calls the program ill-typed
- [ ] A lost answer of the checker to the new question lets nothing through (rows of the panic sweep)
- [ ] How many declarations are named in the corpus, in qadi and in the outside projects, and what is newly refused there; each newly refused function is read
- [ ] Time and number of questions before and after, for a project with `effect` and for one with `@types/node`: the reports of all declaration files can be dear
- [ ] `docs/getting-started.md` says it
- [ ] A project in gate 0's fixtures holds the smallest program

## Progress log

### 2027-01-02T09:38Z · obj-O1-gate0 · claimed, with two decisions of the coordinator
- **No wait for T-P6-884:** this one repairs a wrong answer, that one only speed. It is built on main, and who lands second joins the two.
- **The rule is our own and covers all twelve spellings:** a name that has declarations from more than one package (a package is its folder, not its name) is trusted only where they say the same about what is asked of it. Otherwise what rests on it is refused by that name. TypeScript's reports are a comparison in the tests, and not where the rule comes from.
- **Ordinary joining stays accepted:** other members, or overloads with other arguments. Counted over qadi, tempo and the Effect fixtures; each theorem that is lost is listed with its reason.
