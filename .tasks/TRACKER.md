# .tasks tracker

> **Generated view** of `.tasks/epics/*/tasks/*.md` front matter (the source of truth, PROTOCOL §2). Regenerate with `node scripts/check-plan.mjs --write` (it writes both trackers); `node scripts/check-plan.mjs --check-trackers` exits 1 on any error or a stale file. Rules: D-01 §2 (V1–V10) and D-11 (regenerated artifacts, §10).

## 1. Totals

| Epic | Programme | `todo` | `claimed` | `in-progress` | `blocked` | `needs-human` | `review` | `done` | `dropped` | total | done (size-weighted) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| [TRK](epics/TRK/README.md) | R1 | 2 | 0 | 0 | 1 | 0 | 0 | 56 | 0 | 59 | 92 % |
| [BUG](epics/BUG/README.md) | R1 | 0 | 0 | 0 | 0 | 0 | 0 | 7 | 0 | 7 | 100 % |
| [FLOW](epics/FLOW/README.md) | R1 | 0 | 0 | 0 | 0 | 0 | 0 | 38 | 0 | 38 | 100 % |
| [REF](epics/REF/README.md) | R1 | 0 | 0 | 0 | 0 | 0 | 0 | 2 | 0 | 2 | 100 % |
| [BLT](epics/BLT/README.md) | R1 | 0 | 0 | 0 | 0 | 0 | 0 | 38 | 0 | 38 | 100 % |
| [VAL](epics/VAL/README.md) | R1 | 0 | 0 | 0 | 0 | 0 | 0 | 10 | 0 | 10 | 100 % |
| [NAME](epics/NAME/README.md) | R1 | 0 | 0 | 0 | 0 | 0 | 0 | 2 | 0 | 2 | 100 % |
| [RUN](epics/RUN/README.md) | R1 | 0 | 0 | 0 | 0 | 0 | 0 | 15 | 0 | 15 | 100 % |
| [PIPE](epics/PIPE/README.md) | R1 | 0 | 0 | 0 | 0 | 0 | 0 | 13 | 0 | 13 | 100 % |
| [CLAIM](epics/CLAIM/README.md) | R1 | 0 | 0 | 0 | 0 | 0 | 0 | 11 | 0 | 11 | 100 % |
| [CHK](epics/CHK/README.md) | R1 | 0 | 0 | 0 | 0 | 0 | 0 | 48 | 0 | 48 | 100 % |
| [OUT](epics/OUT/README.md) | R1 | 0 | 0 | 0 | 0 | 0 | 0 | 27 | 0 | 27 | 100 % |
| [SRC](epics/SRC/README.md) | R1 | 0 | 0 | 0 | 0 | 0 | 0 | 6 | 0 | 6 | 100 % |
| **all** | — | 2 | 0 | 0 | 1 | 0 | 0 | 273 | 0 | 276 | 99 % |

Sizes: S = 165, M = 88, L = 23 · remaining effort ≈ 3.5 agent-days (S = ½, M = 1½, L = 4).

## 2. Eligible now

> `todo`, every dependency `done` (either root), human gate null or resolved, no touch overlap with any active task (either root) outside the append-only and regenerated files (PROTOCOL §8) and the shared hubs within their cap (§8.1: fewer than 2 active holders, none of them and not the candidate listing it in `hub_exclusive`), every `fulfils` target `todo`/`done`, every decision decided. Soundness-bearing (`critical-path`) first.

| ID | Task | Pri | Size | Lane | Fulfils |
|---|---|---|---|---|---|
| [T-TRK-58](epics/TRK/tasks/T-TRK-58-member-tables-outside-the-catalogue-again.md) | The tables of built-in members kept in front lowering and in the translator's builders read catalogue facts, and the facts guard covers member names |  | M | front | — |

Shared hubs (PROTOCOL §8.1), active holders in either root:

- `packages/front/src/lower/expr.ts`: 0/2
- `packages/translate/src/expr.ts`: 1/2 (T-P6-164)
- `packages/tsir/src/builtins/forms.ts`: 0/2
- `packages/translate/src/facade.ts`: 0/2

## 3. External waits

> `.plan` tasks that `.tasks` work depends on and that are not done.

| .plan task | Status | Owner | Waiting |
|---|---|---|---|
| T-P6-163 | `claimed` | wf155-impl-T-P6-163 | T-TRK-57 |

## 4. Fulfils ledger

> A `.tasks` task that delivers a `.plan` task's acceptance; both are claimed and merged together (D-01 §3).

| .plan task | .plan status | Fulfilled by | .tasks status |
|---|---|---|---|
| T-P0-67 | `done` | T-CHK-06 | `done` |
| T-P2-34 | `done` | T-REF-01 | `done` |
| T-P2-57 | `done` | T-FLOW-06 | `done` |
| T-P2-58 | `done` | T-PIPE-04 | `done` |
| T-P2-59 | `done` | T-BLT-08 | `done` |
| T-P3-12 | `done` | T-BUG-05 | `done` |
| T-P4-12 | `done` | T-BUG-03 | `done` |
| T-PS-07 | `done` | T-CLAIM-05 | `done` |

## 5. Findings coverage

> A finding is closed when every task that closes it is done. Each programme has its own register and exit (PROTOCOL §15).

### Programme R1: `.tasks/FINDINGS.md`, closed by T-TRK-EXIT

| Finding | Summary | Closed by | State |
|---|---|---|---|
| T1 | The `.tasks` root is validated by a stand-alone script outside `pnpm check`; `.plan` agen… | T-TRK-01 (`done`) | closed |
| T2 | Phase exits would accept ADRs (EL-012, EL-014, EL-015) while the code violates them; noth… | T-TRK-01 (`done`) | closed |
| T3 | `pnpm check` cannot run to the end: 3 tests of `tests/differential/evaluate-decision.diff… | T-TRK-02 (`done`) | closed |
| T4 | `pnpm check` is slow and oversubscribes the machine: vitest is more than 80% of the chain… | T-TRK-02 (`done`), T-TRK-03 (`done`) | closed |
| T5 | Full `pnpm check` is flaky because a test writes inside the tree another test walks: `pac… | T-TRK-04 (`done`) | closed |
| T6 | `main` went red when two merges crossed: `tests/check-translate-imports.test.ts` (T-OUT-0… | T-TRK-05 (`done`) | closed |
| T7 | The `gherkin` vitest project was left at the 5000 ms default `testTimeout` when T-TRK-02 … | T-TRK-06 (`done`) | closed |
| T8 | A BDD step rewrites a repository fixture in place: `features/step-definitions/PaymentStep… | T-TRK-07 (`done`) | closed |
| T9 | A script rewrites a repository fixture in place: `scripts/mutation-demo.mjs` overwrites `… | T-TRK-08 (`done`) | closed |
| T10 | The whole-demo poller `scripts/check-mutation-demo-copy.mjs` (T-TRK-08) is hand-run only:… | T-TRK-09 (`done`) | closed |
| T11 | `.tasks/tracker.mjs` survives as a compatibility shim after T-TRK-01 (accepted amendment)… | T-TRK-10 (`done`) | closed |
| T12 | Check-step 10 (`scripts/check-steps/10-plan-lint.mjs`) runs `check-plan.mjs` without `--c… | T-TRK-11 (`done`) | closed |
| T13 | The PROTOCOL §9 merge step ("regenerate TRACKER"), the §6.5 filing step ("add it to TRACK… | T-TRK-12 (`done`) | closed |
| T14 | The step-10 tracker guard added by T-TRK-11 is pinned only by source-text assertions, bec… | T-TRK-13 (`done`) | closed |
| T15 | The real spawn adapter (`scripts/lib/plan-lint-spawn.mjs`) and step wrapper (`scripts/che… | T-TRK-14 (`done`) | closed |
| T16 | The accepted exception of T-TRK-08 (`.ts-lean-specs-*` created in the project ROOT by `pa… | T-TRK-15 (`done`) | closed |
| T17 | `scripts/tsl-census.mjs` writes `../qadi/node_modules/.cache/tsl-census` (the per-file ts… | T-TRK-16 (`done`) | closed |
| T18 | check-plan rejects a CCR reservation at or below the register high-water mark (`CCR-EL-19… | T-TRK-17 (`done`), T-TRK-18 (`done`), T-TRK-21 (`done`) | closed |
| T19 | The corpus report cites the `fixtures/README.md` fixture-deviation row by line number (`s… | T-TRK-19 (`done`) | closed |
| T20 | PROTOCOL §7 says the cheap gate runs "the `--check` form of every generator whose output … | T-TRK-20 (`done`) | closed |
| T21 | `packages/smt/test/replay-inputs.test.ts` ("a * a + b * b + 1 ... the NaN counterexample … | T-TRK-22 (`done`) | closed |
| T22 | PROTOCOL §7/§9 leave three process gaps: (a) nothing says an acceptance box may be ticked… | T-TRK-20 (`done`) | closed |
| T23 | Test stability. `packages/drt/test/probe.test.ts` "an oracle line with no request pending… | T-TRK-23 (`done`) | closed |
| T24 | Test stability. `packages/drt/test/tsrunner.test.ts` settle and timer-chain tests (the "a… | T-TRK-24 (`done`) | closed |
| T25 | Test stability. `packages/cli/test/report.test.ts` F6 asserts absolute wall-clock bounds:… | T-TRK-25 (`done`) | closed |
| T26 | Test stability. The smt and cli tests that run a real Z3 solve or re-solve and were not c… | T-TRK-26 (`done`) | closed |
| T27 | Three PROTOCOL text gaps found by the T-TRK-12 review: (a) §11 rule 9 ('Never edit a file… | T-TRK-27 (`done`) | closed |
| T28 | Four snippet gaps found by the T-TRK-27 review (G1 to G3) and its filer (G4): (G1) `git s… | T-TRK-28 (`done`) | closed |
| T29 | The census and check-step 14-determinism read the live `../qadi` working tree, which anot… | T-TRK-29 (`done`) | closed |
| T30 | Two gaps left by the T-TRK-28 review (its G5): (a) the snippet rules T-TRK-28 wrote (own-… | T-TRK-30 (`done`) | closed |
| T31 | Gate gap (false green). Direction A of `spec/scripts/check-dod-table.mjs` (check-step 11,… | T-TRK-31 (`done`) | closed |
| T32 | Known limits of the snippet lint (`scripts/lib/plan-lint-snippets.mjs`, merged by T-TRK-3… | T-TRK-32 (`done`) | closed |
| T33 | Test stability, residue of T24. (a) `packages/drt/test/tsrunner.fixtures.ts` keeps fixed … | T-TRK-33 (`done`) | closed |
| T34 | Test stability, residue of T25. The 18 default-stack child cases of `packages/cli/test/re… | T-TRK-34 (`done`) | closed |
| T35 | Test gap, residue of T34. The 4 default-stack child cases `claims.theorems`, `claims.decl… | T-TRK-35 (`done`) | closed |
| T36 | Test stability: the T-TRK-03 late-answer verdict of `packages/translate/test/oracle.test.… | T-TRK-36 (`done`) | closed |
| T37 | Test stability, possibly a real adapter defect: `packages/cli/test/oracle-build.test.ts` … | T-TRK-37 (`done`) | closed |
| T38 | Test stability: `packages/translate/test/scale-translate.test.ts` `linearIn` (T-OUT-22) a… | T-TRK-38 (`done`) | closed |
| T39 | Process tooling gap: PROTOCOL §7's pre-review gate (amended in 7f022380) asks the impleme… | T-TRK-39 (`done`) | closed |
| T40 | Gate gap and needless serialisation: the committed generality census `.reports/tsl/census… | T-TRK-40 (`done`) | closed |
| T41 | Stale evidence: the committed end-to-end qadi census `.reports/tsl/census/qadi-e2e.json` … | T-TRK-41 (`done`) | closed |
| T42 | Needless serialisation and unsound eligibility: PROTOCOL §3 rule 4 compared whole paths a… | T-TRK-42 (`done`) | closed |
| T43 | Stale hub: `packages/front/src/types.ts` stays in the closed D-19 `HUBS` list (`scripts/c… | T-TRK-43 (`done`) | closed |
| T44 | Unrecorded regenerated artifact: since T-RUN-07 (82708ab17) check-step 86 (`node scripts/… | T-TRK-44 (`done`) | closed |
| T45 | The DRT mutation report gate accepts a report that is not a complete run: `checkFresh` (c… | T-TRK-45 (`done`) | closed |
| T46 | A plain local `pnpm check` still starts Stryker while D-21 defers mutation: step 68 and t… | T-TRK-46 (`done`) | closed |
| T47 | Test isolation race: `tests/tsl-census-readonly.test.ts` reports any `tsl-census-run-*` d… | T-TRK-50 (`done`) | closed |
| B1 | `ts-lean analyze` crashes (exit 1, no report) on `f(x: number, u: bigint)` with an `ensur… | T-BUG-01 (`done`) | closed |
| B2 | `ts-lean analyze` extracts with `extractProgram` and skips `extractTypeValid`, so an ill-… | T-BUG-02 (`done`) | closed |
| B3 | tsl-value/0 does not round-trip strings spelled `"NaN"`, `"+Inf"` or `"-Inf"`: `toJson` w… | T-BUG-03 (`done`) | closed |
| B4 | The translator matches callees by bare name. A local lambda sharing a module declaration'… | T-BUG-04 (`done`) | closed |
| C01.1 | Flow positions (where a value of type S meets a declared type T) are enumerated by five h… | T-FLOW-03 (`done`), T-FLOW-04 (`done`), T-FLOW-05 (`done`), T-FLOW-09 (`done`), T-FLOW-12 (`done`), T-FLOW-13 (`done`), T-FLOW-14 (`done`) | closed |
| C01.2 | `wideningFlows` and `lambdaResults` copy by hand the translator's `resultType`/`thrownTyp… | T-FLOW-03 (`done`), T-FLOW-04 (`done`) | closed |
| C01.3 | `tsir-walk.ts` makes traversal total, but classifies fields only as `child` or `data`. No… | T-FLOW-01 (`done`), T-FLOW-02 (`done`) | closed |
| C01.4 | Argument-to-parameter flows are checked in two places depending on the callee: same-progr… | T-FLOW-04 (`done`), T-FLOW-06 (`done`) | closed |
| C01.5 | The lists are tied together only by `translate/test/widening-flows.test.ts`. It is a cros… | T-FLOW-07 (`done`), T-FLOW-19 (`done`), T-FLOW-20 (`done`) | closed |
| C01.6 | Record flows the translator neither converts nor refuses emit ill-typed Lean: callback ty… | T-FLOW-05 (`done`), T-FLOW-06 (`done`) | closed |
| C01.7 | `call-flows.ts` rebuilds TS assignability one type constructor at a time (`flowInto`, `si… | T-FLOW-11 (`done`) | closed |
| C01.8 | `libraryCallFlowRefusal` is wired into `lowerCall` by hand at two sites, so a new library… | T-FLOW-08 (`done`) | closed |
| C01.9 | Suspected, not yet reproduced: `structuralFlows` checks assignment only to a whole local,… | T-FLOW-04 (`done`) | closed |
| C01.10 | **Miscompile (non-elaboration).** The non-null assertion `x!` lowers to `assumeCast` whos… | T-FLOW-05 (`done`) | closed |
| C01.11 | **Crash (internal error on valid TypeScript).** `ProgramFlowWalk#parameter` reads a local… | T-FLOW-15 (`done`) | closed |
| C01.12 | The `as` assertion from an option to its payload (`xs[i] as number`, `m.get(k) as V`) is … | T-FLOW-16 (`done`) | closed |
| C01.13 | **Ill-typed Lean, no refusal.** The translator's call emission applies `ctx.lean.ref(call… | T-FLOW-17 (`done`) | closed |
| C01.14 | **Unchecked flow; silent wrong or ill-typed translation.** Explicit type arguments and de… | T-FLOW-18 (`done`) | closed |
| C01.15 | **Widening-check hole; loud failure (ill-typed Lean), not a wrong value.** `rs.flatMap<No… | T-FLOW-21 (`done`) | closed |
| C01.16 | **Relation gap (soundness, package callees only).** A parameter `<T extends Iterable<Len>… | T-FLOW-22 (`done`) | closed |
| C01.17 | **Spec/code disagreement (refusal, sound).** `TypeAssertionExpression` (`<number>x`) is `… | T-FLOW-23 (`done`) | closed |
| C01.18 | **Common idiom refused (sound).** The union-arm projection `u as Circle` (variant narrowi… | T-FLOW-24 (`done`) | closed |
| C01.19 | **Ill-typed Lean, no refusal (loud).** `a ?? b` whose left operand is not an `Option` and… | T-FLOW-25 (`done`) | closed |
| C01.20 | **Ill-typed Lean, no refusal (loud); breaks D-02 Decision 6.** In `emitSpreadMerge`, the … | T-FLOW-26 (`done`) | closed |
| C01.21 | **Ill-typed Lean, no refusal (loud).** A call that omits a trailing optional parameter (`… | T-FLOW-27 (`done`) | closed |
| C01.22 | **Completeness (sound refusal at translate).** A function declared `void` whose body retu… | T-FLOW-28 (`done`) | closed |
| C01.23 | **Relation gap (soundness, package callees; also the catalogue's constrained callees).** … | T-FLOW-29 (`done`) | closed |
| C01.24 | **Completeness (sound refusal).** A callback that returns an exact fresh value and lands … | T-FLOW-30 (`done`) | closed |
| C01.25 | **Loud failure (ill-typed Lean).** `libraryArgTypes` reads a library callback's calling t… | T-FLOW-31 (`done`) | closed |
| C01.26 | **Completeness refusal and a loud failure (ill-typed Lean).** `c && p` (`c: boolean`, `p:… | T-FLOW-32 (`done`) | closed |
| C01.27 | **Relation gap (soundness, library and package callees).** `libraryCallFlowRefusal` skips… | T-FLOW-33 (`done`) | closed |
| C01.28 | **Relation gap (soundness).** A recursive constraint whose base constraint mentions its o… | T-FLOW-34 (`done`) | closed |
| C01.29 | **Loud failure (ill-typed Lean, 0 refused; pre-existing).** An empty array literal under … | T-FLOW-35 (`done`) | closed |
| C01.30 | **Relation gap (soundness, library and package callees; pre-existing).** R7 (`indexRule`)… | T-FLOW-36 (`done`) | closed |
| C02.1 | "Who references which declaration" is recomputed by six untyped JSON walkers, each with i… | T-TRK-57 (`todo`), T-REF-01 (`done`) | open |
| C02.2 | `moduleDependencies` counts only `call` nodes, so a module read only through a `var` refe… | T-REF-01 (`done`) | closed |
| C02.3 | Throwers and TSL-E507 refusal reach are closed per module, so a call to another module's … | T-REF-01 (`done`) | closed |
| C02.4 | `externalReach` misses functions passed as values. | T-REF-01 (`done`) | closed |
| C02.5 | Each declaration is emitted up to three times (module emission, `oracle.ts#translatorRefu… | T-REF-01 (`done`), T-OUT-01 (`done`) | closed |
| C03.1 | Facts about built-ins sit in about 19 tables across front-end lowering, four ownership pa… | T-TRK-51 (`done`), T-TRK-52 (`done`), T-TRK-53 (`done`), T-TRK-54 (`done`), T-TRK-58 (`todo`), T-FLOW-11 (`done`), T-BLT-01 (`done`), T-BLT-02 (`done`), T-BLT-03 (`done`), T-BLT-04 (`done`), T-BLT-07 (`done`), T-BLT-11 (`done`) | open |
| C03.2 | At least six places parse model id strings by hand: regexes such as `(?:Readonly)?Array#p… | T-BLT-01 (`done`), T-BLT-05 (`done`), T-BLT-07 (`done`), T-BLT-09 (`done`), T-BLT-17 (`done`) | closed |
| C03.3 | Owner aliases (Array/ReadonlyArray, Set/ReadonlySet, Map/ReadonlyMap, Object/ObjectConstr… | T-TRK-49 (`done`), T-BLT-01 (`done`) | closed |
| C03.4 | `ELEMENT_CALLBACKS` and `FOLD_CALLBACKS` match on the member name only and ignore the own… | T-TRK-58 (`todo`), T-BLT-02 (`done`) | open |
| C03.5 | Constructors sit outside the registry. `lib:es/Map#constructor` is created in `lower/expr… | T-BLT-08 (`done`) | closed |
| C03.6 | The front end's shape checks (`unmodelledCallShape`, `typedShapeRejection`) and the trans… | T-TRK-54 (`done`), T-BLT-03 (`done`), T-BLT-06 (`done`), T-BLT-07 (`done`), T-BLT-18 (`done`), T-BLT-19 (`done`), T-RUN-05 (`done`) | closed |
| C03.7 | Adding one built-in touches two packages, the Lean library and the grids, across several … | T-BLT-09 (`done`) | closed |
| C03.8 | Dead registry data: `LibraryModelEntry.arity` is never read, and six rows (`lib:es/Number… | T-BLT-03 (`done`) | closed |
| C03.9 | **Soundness (R-Exact, ADR-EL-012).** `Object.hasOwn(p, "x")` and `Reflect.has(p, "x")` on… | T-BUG-05 (`done`), T-BLT-05 (`done`) | closed |
| C03.10 | **Soundness (realm assumptions, spec 007 §10).** TSL-E310 is never enforced. `reflectedOp… | T-BUG-05 (`done`), T-BLT-05 (`done`) | closed |
| C03.11 | `new Set(s)` with a set argument and `new Set("ab")` with a string argument extract and e… | T-BLT-08 (`done`) | closed |
| C03.12 | **Soundness (ASSUMED register).** `module.externals` leaves out opaque `extCall`s whose i… | T-BUG-06 (`done`) | closed |
| C03.13 | `.length` under an optional chain bypasses the built-in length rows. `xs[0]?.length ?? 0`… | T-BLT-10 (`done`) | closed |
| C03.14 | Method calls on an optional-chain receiver (`o?.a.map(f)`, `o?.s.toUpperCase()`, `o?.m.ge… | T-BLT-12 (`done`) | closed |
| C03.15 | **Soundness (silent wrong answer).** The bracket `index` node lowers to `TsLean.Array.atI… | T-BLT-13 (`done`), T-BLT-14 (`done`) | closed |
| C03.16 | Nested option. For `xs: (W \ | T-BLT-15 (`done`) | closed |
| C03.17 | Test gap (soundness-adjacent). Nothing pins the evaluation order of the two operands of a… | T-BLT-16 (`done`) | closed |
| C03.18 | Stale names after T-BLT-05: the `reflective-reads` fixture comment says "The `REFLECTIVE_… | T-BLT-20 (`done`) | closed |
| C03.19 | Test gap. T-BLT-07 deleted `libcall-rows.test.ts` and with it the pins that specific regi… | T-BLT-21 (`done`) | closed |
| C03.20 | Evidence gap. The `pkg:` libCall `form: null` goldens (T-BLT-18) live in `packages/tsir/t… | T-BLT-22 (`done`) | closed |
| C03.21 | Soundness-adjacent latent fragility. `findCallRefusal` does not reject `libCall` nodes in… | T-BLT-23 (`done`) | closed |
| C03.22 | Latent type confusion. `lower/expr.ts#typeAt` casts a lowering `Diagnostic` to `TsirType`… | T-BLT-24 (`done`) | closed |
| C03.23 | Ill-typed Lean (loud, not silent). The `Set.new:array` accepts rule does not compare the … | T-BLT-24 (`done`) | closed |
| C03.24 | Coverage gap. The Map entries form refuses enum and literal-union keys (`new Map<Color, V… | T-BLT-25 (`done`) | closed |
| C03.25 | Loud Lean failure (pre-existing). `new Map<K, V>()` and `new Map(new Map<K, V>())` emit a… | T-BLT-25 (`done`) | closed |
| C03.26 | Diagnostic quality. When the constructor's result type is unmapped (`new Map(null)`, `new… | T-BLT-24 (`done`) | closed |
| C03.27 | Test gap. The exported standalone `TsirExpr` codec skips `validateForms` (only `decodeTsi… | T-BLT-26 (`done`) | closed |
| C03.28 | Gate gap (neither present in the tree). Rule (a) of `scripts/check-builtin-ids.mjs` lexes… | T-BLT-27 (`done`) | closed |
| C03.29 | Test gap (four surviving mutants of the T-BLT-09 gate). Dropping the `@effect/` import-pr… | T-BLT-27 (`done`) | closed |
| C03.30 | Gate gap (false green; benign in the tree today). `scripts/check-builtin-ids.mjs` reads a… | T-BLT-28 (`done`) | closed |
| C03.31 | Gate gap (false green). The assembled-text rule of `scripts/check-builtin-ids.mjs` treats… | T-BLT-28 (`done`) | closed |
| C03.32 | Dishonest catalogue rows (unreachable today, so no wrong verdict yet). `factsFor` gives e… | T-BLT-29 (`done`) | closed |
| C03.33 | Gate false red (new in T-BLT-28). The 64-readings bound of the assembled-text reader in `… | T-BLT-30 (`done`) | closed |
| C03.34 | Gate worst-case time (new in T-BLT-28). 50,000 nested `"a" + (` take 3.3 s CPU (about 6 s… | T-BLT-30 (`done`) | closed |
| C03.35 | Gate false green. The chain of the assembled-text rule stops at any operand that is not a… | T-BLT-30 (`done`) | closed |
| C03.36 | Gate lexer misreads. A word after `.` or `?.` is read as the keyword (`o.in / 2 + "x/y" +… | T-BLT-30 (`done`) | closed |
| C03.37 | Gate lexer misreads (negligible). `yield /re/` and `await /re/` where the word is a plain… | T-BLT-30 (`done`) | closed |
| C03.38 | Completeness gap (T-BLT-12 open item 1). The front never selects a call form for a member… | T-BLT-31 (`done`) | closed |
| C03.39 | Loud Lean failure and a completeness refusal (pre-existing; T-BLT-12 open item 2). `c \ | T-BLT-32 (`done`) | closed |
| C03.40 | Documentation gap (T-BLT-12 open items 3 and 4). `o?.a.find(f)!.toFixed()`: the `!` insid… | T-BLT-33 (`done`) | closed |
| C03.41 | Loud Lean elaboration gaps (pre-existing, reproduced on `main`; T-BLT-15 reviewer's Open … | T-BLT-34 (`done`) | closed |
| C03.42 | Test gap (T-BLT-15 reviewer's Open 3, mutant M13). No test fails if a future pure (non-mo… | T-BLT-34 (`done`) | closed |
| C03.43 | Loud Lean elaboration gap (pre-existing, reproduced on `main` @ fcd33bfd; found by the T-… | T-BLT-34 (`done`) | closed |
| C03.44 | Loud Lean elaboration gap (pre-existing, found by the T-CHK-14 implementer): `const xs: n… | T-BLT-35 (`done`) | closed |
| C03.45 | Coverage regression of T-BLT-24 (C03.23): `Set.new:array` requires `sameType` of the arra… | T-BLT-36 (`done`) | closed |
| C03.46 | Loud Lean elaboration gap (pre-existing, found by the T-BLT-34 implementer): `x ?? d` wit… | T-BLT-37 (`done`) | closed |
| C04.1 | Because of B3, three consumers each patch around the codec: DRT's `unambiguousJson`, `ana… | T-BUG-03 (`done`), T-VAL-01 (`done`) | closed |
| C04.2 | "Is type T encodable, and how?" has three owners that disagree: the oracle's `codec()`; `… | T-TRK-55 (`done`), T-VAL-03 (`done`), T-VAL-04 (`done`), T-VAL-05 (`done`), T-VAL-06 (`done`) | closed |
| C04.3 | Alias resolution is implemented five times (`compare.resolveType`, `reify.recordOf`, `enc… | T-VAL-04 (`done`), T-SRC-01 (`done`) | closed |
| C04.4 | Converting a string to UTF-16 units is re-implemented five times. | T-VAL-02 (`done`) | closed |
| C04.5 | `oracle.ts#numLiteral` duplicates `expr.ts#numLit`, and `oracle.ts#leanStr` is a second L… | T-VAL-05 (`done`) | closed |
| C04.6 | The TS codec and the generated Lean oracle decoders agree only as far as real-Lean tests … | T-VAL-02 (`done`), T-VAL-05 (`done`) | closed |
| C04.7 | Latent codec defects confirmed by probe, none of which changes a corpus result today: a M… | T-VAL-03 (`done`) | closed |
| C04.8 | The T-VAL-05 throw-values fixture and test still state that tuples are refused until T-CH… | T-VAL-07 (`done`) | closed |
| C04.9 | Gap against the T-VAL-EXIT alias criterion and D-10's "one alias resolver" (behaviour-pre… | T-VAL-08 (`done`) | closed |
| C04.10 | Gate wording and one name. D-04's deletion grep (`SENTINEL_SPELLINGS\ | T-VAL-09 (`done`) | closed |
| C05.1 | A `var` reference to another module's declaration is printed unqualified through `refLean… | T-NAME-01 (`done`) | closed |
| C05.2 | `layout.ts` holds a module-global `leanRoot` that `namespacePrefix`, `isEmitterVocabulary… | T-NAME-01 (`done`) | closed |
| C05.3 | Callers re-spell qualified names by hand (`oracle.ts:448,470`; `sourcemap.ts:145,154`). `… | T-TRK-47 (`done`), T-NAME-01 (`done`), T-OUT-02 (`done`), T-OUT-05 (`done`), T-OUT-09 (`done`), T-OUT-10 (`done`) | closed |
| C05.4 | Callers must keep a naming call order (`withEmissionNames` → `declarationNames` on the re… | T-NAME-01 (`done`) | closed |
| C05.5 | `types.leanName` is a pure pass-through to `mangleIdent`, and `declName` has its own `ᵤXX… | T-NAME-01 (`done`) | closed |
| C05.6 | `backward.ts` is a dormant second emitter with a third naming scheme (unmangled `def ${fn… | T-OUT-03 (`done`) | closed |
| C06.1 | Two TypeScript runners behave differently. `runTs` starts a fresh worker per call; `Modul… | T-RUN-01 (`done`), T-RUN-07 (`done`) | closed |
| C06.2 | Replay turns JS values into tsl-value and back into JS through a second decoder, `tslToJs… | T-RUN-01 (`done`) | closed |
| C06.3 | Replay never asks the Lean oracle, although ADR-EL-015 says counterexamples are "replayed… | T-RUN-03 (`done`), T-RUN-04 (`done`) | closed |
| C06.4 | `@ts-lean/smt` imports the DRT runner, although ARCHITECTURE §3 and ADR-EL-002 limit smt … | T-RUN-02 (`done`) | closed |
| C06.5 | A stack overflow in the real TS confirms a counterexample; it should count as out of mode… | T-RUN-02 (`done`) | closed |
| C06.6 | The encoder and `reify` share a wire contract that no module owns. `__result` is spelled … | T-RUN-05 (`done`) | closed |
| C06.7 | The DRT oracle protocol has no post-state channel. The Lean oracle answers only a declara… | T-RUN-06 (`done`) | closed |
| C06.8 | A fault that belongs to no call (an unhandled rejection or timer throw after a call retur… | T-RUN-08 (`done`) | closed |
| C06.9 | Oracle-build robustness of `analyze` (found by the T-RUN-04 review): (a) the oracle `lake… | T-RUN-09 (`done`) | closed |
| C06.10 | **Soundness (silent wrong BOUNDED).** A `string` parameter is a `(Seq (_ BitVec 16))` ass… | T-RUN-10 (`done`) | closed |
| C06.11 | Test-evidence gap (T-RUN-06 follow-up). `scripts/drt-mutation.mjs` (the harness mutation … | T-RUN-11 (`done`) | closed |
| C06.12 | Test-evidence gaps in the post-state mutant class (T-RUN-11 reviewer's Open 1 and 2, impl… | T-RUN-12 (`done`) | closed |
| C06.13 | The `drt` and `verify` commands still run `lake` synchronously with no bound (`commands/d… | T-RUN-13 (`done`) | closed |
| C06.14 | A lake bound above `setTimeout`'s maximum (2^31 - 1 ms, about 24.8 days) is accepted by `… | T-RUN-14 (`done`) | closed |
| C07.1 | Pipeline steps (extract, translate, build, audit) are wired separately in each command. N… | T-PIPE-04 (`done`) | closed |
| C07.2 | The Lean toolchain path is hard-coded: 24 `…/.elan/bin/lake` spellings in 24 files, plus … | T-PIPE-01 (`done`), T-PIPE-03 (`done`), T-PIPE-06 (`done`) | closed |
| C07.3 | `verify` spawns `node scripts/check-lean-axioms.mjs` and regex-parses its stdout, althoug… | T-PIPE-02 (`done`) | closed |
| C07.4 | The lakefile is parsed in three places. | T-PIPE-02 (`done`) | closed |
| C07.5 | Corpus conventions (`fixtures`, `apps/`, goldens paths) are restated in four places. | T-PIPE-04 (`done`) | closed |
| C07.6 | `verifyCorpus` and `verifyProject` duplicate the extract and translate step bodies and th… | T-PIPE-04 (`done`) | closed |
| C07.7 | `corpusFunctions` lives in a CLI command, yet drt's `run.test.ts` imports it. | T-PIPE-05 (`done`) | closed |
| C07.8 | `verify --project` reuses a workspace whose `lake-manifest.json` pins another checkout, s… | T-PIPE-04 (`done`) | closed |
| C07.9 | `analyze` derives the project root from the tsconfig path with a regex, so a tsconfig not… | T-BUG-02 (`done`) | closed |
| C07.10 | **Soundness (PROVEN evidence).** The kernel audit trusts "the running `lean`'s `lib/lean`… | T-PIPE-01 (`done`) | closed |
| C07.11 | Type-valid extraction is not the only extraction. Outside `packages/cli/src` (which T-PIP… | T-PIPE-07 (`done`) | closed |
| C07.12 | Two behaviours of `runVerifyPipeline` have no test: `relativeTo` (dropping it leaves abso… | T-PIPE-08 (`done`) | closed |
| C07.13 | Mutations of T-PIPE-05's code survive every test: `runDrtCommand` returns 0 instead of 2 … | T-PIPE-09 (`done`) | closed |
| C07.14 | The TSIR golden layout has two owners: `goldenFileName` is defined in `cli/src/corpus.ts`… | T-PIPE-10 (`done`) | closed |
| C07.15 | Nine scripts and check steps (`gen-lean-tokens`, `drt-mutation`, `extraction-dashboard`, … | T-PIPE-11 (`done`) | closed |
| C07.16 | Three scripts still run the resolved `lake` binary outside the toolchain module (`run-che… | T-PIPE-12 (`done`) | closed |
| C08.1 | The PROVEN rule (kernel replay passes and every axiom is allowed) is written four times. | T-CLAIM-01 (`done`), T-CLAIM-02 (`done`), T-CLAIM-06 (`done`) | closed |
| C08.2 | `ALLOWED_AXIOMS` is re-declared in `verify.ts` instead of imported from `kernel-audit.ts`… | T-PIPE-02 (`done`), T-CLAIM-02 (`done`) | closed |
| C08.3 | The SMT verdict ladder is split over three modules: `solveOne` (query tiers), `replayOnce… | T-CLAIM-03 (`done`) | closed |
| C08.4 | No component produces TESTED(K, seed), although ADR-EL-015 and ARCHITECTURE §6 define it. | T-CLAIM-04 (`done`), T-CLAIM-05 (`done`) | closed |
| C08.5 | No component produces ASSUMED, although the front end records an assumption register in T… | T-CLAIM-02 (`done`), T-CLAIM-05 (`done`) | closed |
| C08.6 | No report combines PROVEN, BOUNDED, TESTED, REFUTED and ASSUMED per property; the rule "n… | T-TRK-56 (`done`), T-CLAIM-05 (`done`) | closed |
| C08.7 | Evidence documents (`tsl-report/0`, `smt-analyze/2`, the DRT report) do not record which … | T-CLAIM-01 (`done`), T-CLAIM-02 (`done`), T-CLAIM-03 (`done`), T-CLAIM-04 (`done`), T-CLAIM-05 (`done`) | closed |
| C08.8 | `claimInvariants` prints a recorded non-finite summary count (NaN, Infinity) as "recorded… | T-CLAIM-05 (`done`) | closed |
| C08.9 | Spec/diagnostic gap. T-CLAIM-04 cites "EL-COMP-013 §7" for `judgeFidelity` and EL-COMP-00… | T-CLAIM-05 (`done`) | closed |
| C08.10 | **Test gap (pin missing).** No default-stack child test sends a 300,000-element `declarat… | T-CLAIM-08 (`done`) | closed |
| C08.11 | **Format gap (anonymous bench entries).** `smt-analyze/3` `bench.entries[i]` carry no `mo… | T-CLAIM-09 (`done`) | closed |
| C08.12 | **Soundness-adjacent (dead evidence field).** `QueryEvidence.exact` is declared (`claims.… | T-CLAIM-07 (`done`) | closed |
| C08.13 | **Coverage gap (headline claim untested end to end).** The fixtures corpus has no `//@ re… | T-CLAIM-10 (`done`) | closed |
| C08.14 | **Test gap (wide VALID rows unexercised; copy-walk invisible).** The F6 sweep of `package… | T-CLAIM-09 (`done`) | closed |
| C09.1 | `tsapi.ts` only re-exports. About 113 checker calls are spread over 11 front files: `type… | T-CHK-01 (`done`), T-CHK-03 (`done`), T-CHK-04 (`done`), T-CHK-05 (`done`), T-CHK-07 (`done`) | closed |
| C09.2 | Checker API shapes are adapted outside the adapter: `as unknown as` casts (`call-flows.ts… | T-CHK-03 (`done`), T-CHK-04 (`done`), T-CHK-06 (`done`) | closed |
| C09.3 | `call-flows.ts#withScratch` snapshots and rolls back the type mapper's private caches fro… | T-CHK-02 (`done`) | closed |
| C09.4 | No test imports `call-flows.ts`. It runs only through full extraction of `fixtures/owners… | T-CHK-04 (`done`) | closed |
| C09.5 | Checker panic containment (`try { … } catch { return undefined }`) is re-implemented arou… | T-CHK-03 (`done`), T-CHK-04 (`done`) | closed |
| C09.6 | `collectExternals` never records an external's parameter types: it reads `getText` off `p… | T-CHK-08 (`done`) | closed |
| C09.7 | `lower/stmt.ts#lowerDeclarationList` lowers `await using x = …` inside a function body as… | T-CHK-09 (`done`) | closed |
| C09.8 | `lower/stmt.ts#lowerForOf` reads the `for…of` head's declaration list without decoding it… | T-CHK-10 (`done`) | closed |
| C09.9 | **Soundness (record identity).** Anonymous object types are named and keyed by their sort… | T-CHK-11 (`done`) | closed |
| C09.10 | **Crash (internal error on valid input).** A tsconfig that includes (or whose files impor… | T-CHK-12 (`done`) | closed |
| C09.11 | **Test evidence.** The bounded panic sweep does not kill 7 of the 54 round-4 `certain` wr… | T-CHK-13 (`done`) | closed |
| C09.12 | **Over-refusal; fix changes acceptance.** `mono.ts#defaultOfType` reads `typeParameter.de… | T-CHK-14 (`done`) | closed |
| C09.13 | **Gate weaker than its header.** Three mutations of the hygiene gate survive (test-seam r… | T-CHK-15 (`done`) | closed |
| C09.14 | **Crash (stack overflow / internal error on valid or ill-typed input).** `lower/extract.t… | T-CHK-16 (`done`) | closed |
| C09.15 | **Test evidence.** The recorded external parameters (T-CHK-08) are pinned only on the sha… | T-CHK-17 (`done`), T-CHK-18 (`done`) | closed |
| C09.16 | **Soundness (recorded external narrower than the call).** An external rest typed as a tup… | T-CHK-19 (`done`) | closed |
| C09.17 | **Test evidence.** The union-of-tuples rest branch of `externalParameters` has no discrim… | T-CHK-19 (`done`) | closed |
| C09.18 | **Latent absolute-path id.** `types.ts#declIdFor` falls back to an absolute path when the… | T-CHK-11 (`done`) | closed |
| C09.19 | **Crash (whole program lost).** `export function emptyLit(): [] { return [] }` (and `cons… | T-CHK-20 (`done`) | closed |
| C09.20 | **Silent disagreement risk.** A source function with an array-typed rest parameter (`...x… | T-CHK-21 (`done`) | closed |
| C09.21 | **Invalid Lean on synthetic TSIR.** A `switch` with no cases and only a default emits a d… | T-CHK-22 (`done`) | closed |
| C09.22 | **Crash (synthetic TSIR).** An index place into a heterogeneous tuple with a non-literal … | T-CHK-16 (`done`) | closed |
| C09.23 | Two T-CHK-20 mutation survivors: not walking the children of an unknown node in `scanAnyT… | T-CHK-23 (`done`) | closed |
| C09.24 | **Capability gap (rest parameters).** TSIR has no rest flag, so after T-CHK-21 every rest… | T-CHK-25 (`done`) | closed |
| C09.25 | **Soundness (type-level mismatch).** A function TYPE with a rest parameter used only as a… | T-CHK-24 (`done`) | closed |
| C09.26 | **Invariant (no unsound effect found).** `types.ts` consults `ids` before `refusedEnums`:… | T-CHK-26 (`done`) | closed |
| C09.27 | **Red main (test pin).** `packages/translate/test/tuples.test.ts` row `callRestTuple` sti… | T-CHK-27 (`done`) | closed |
| C09.28 | Spec text is stale after T-CHK-11: `spec/components/011-effect-adapter.md` line 393 names… | T-CHK-28 (`done`) | closed |
| C09.29 | **Soundness-adjacent (dropped signature).** A named interface or object type with a call … | T-CHK-29 (`done`) | closed |
| C09.30 | **Soundness-adjacent (hidden overload).** `mapType` maps only `callSignatures[0]`, so an … | T-CHK-30 (`done`) | closed |
| C09.31 | **Soundness-adjacent (scrutinee evaluated N+1 times; latent).** `emitSwitch` binds the sc… | T-CHK-31 (`done`) | closed |
| C09.32 | **Silent wrong value.** `lowerSwitchCases` checks `completesNormally` for every case but … | T-CHK-32 (`done`) | closed |
| C09.33 | **Completeness (sound refusal, misleading message).** `lowerSwitchCases` takes a case lab… | T-CHK-33 (`done`) | closed |
| C09.34 | **Completeness (sound refusal, wrong message).** `completesNormally` (`lowerSwitchCases`'… | T-CHK-34 (`done`) | closed |
| C09.35 | **Completeness (sound refusal, wrong cause).** A numeric literal past the double range (`… | T-CHK-35 (`done`) | closed |
| C09.36 | **Completeness (translation that does not compile).** `emitTry` writes the result type of… | T-CHK-36 (`done`) | closed |
| C09.37 | **Crash (whole project, latent).** `collectTypeDecls` contains only the native infinite-l… | T-CHK-13 (`done`) | closed |
| C09.38 | **Completeness (sound refusal, wrong declaration, silent omission).** A multi-declarator … | T-CHK-37 (`done`) | closed |
| C09.39 | **Crash (whole project).** A service port typed by an infinite literal (`Context.Service<… | T-CHK-38 (`done`) | closed |
| C09.40 | **Completeness (spurious refusal).** T-CHK-35's `TSL-E218` guard (`firstNonFiniteLiteral`… | T-CHK-39 (`done`) | closed |
| C09.41 | **Diagnostic masking (verdict unchanged).** Declarations refused by an older syntactic ca… | T-CHK-39 (`done`) | closed |
| C09.42 | **Wording.** (a) A dependent `TSL-E218` (`export const o = { 1e999: 1 }; export type K = … | T-CHK-39 (`done`) | closed |
| C09.43 | **Test evidence (latent).** The `certain` wraps of the call-flow relation (`call-flows.ts… | T-CHK-40 (`done`) | closed |
| C09.44 | **Hygiene (verdict unchanged).** `scanAnyTypedValues` catches every error from its type q… | T-CHK-41 (`done`) | closed |
| C09.45 | **Coverage (located refusal, misleading code).** A call whose callee reads a function-typ… | T-CHK-42 (`done`) | closed |
| C09.46 | Planner inference differs from TypeScript's (found by the T-CHK-14 implementer; pre-exist… | T-CHK-43 (`done`) | closed |
| C09.47 | **Crash (whole project, latent).** Nine `push(...list)` call spreads of `packages/front/s… | T-CHK-16 (`done`) | closed |
| C09.48 | **Performance (quadratic in the declarations of a module).** `containFailure` takes a who… | T-CHK-45 (`done`) | closed |
| C09.49 | **Crash (whole project, verify).** An overloaded function declaration (`export function f… | T-CHK-46 (`done`) | closed |
| C09.50 | **Test evidence (latent).** The T-CHK-40 census (every `certain` wrap of `lower/call-flow… | T-CHK-47 (`done`) | closed |
| C09.51 | **Hygiene (verdict unchanged).** Four bare `catch { … }` blocks around checker-reaching c… | T-CHK-48 (`done`) | closed |
| C10.1 | `translateProgram` is close to a pass-through, and its three-file layout is not what ship… | T-OUT-01 (`done`), T-OUT-02 (`done`), T-OUT-06 (`done`), T-OUT-07 (`done`) | closed |
| C10.2 | `sourcemap.ts` re-parses refusal comments and `def` lines out of the emitted Lean text. | T-OUT-02 (`done`) | closed |
| C10.3 | `oracle.ts#translatorRefusals` re-runs the whole emission with a copied context to learn … | T-REF-01 (`done`), T-OUT-01 (`done`), T-OUT-04 (`done`) | closed |
| C10.4 | `EmitContext` has 13 fields, 12 of them optional, and is built by hand in 9 places. Leavi… | T-OUT-01 (`done`) | closed |
| C10.5 | Translator unit tests pass `{fresh}` only and assert substrings; about 20 test files spaw… | T-OUT-01 (`done`) | closed |
| C10.6 | Packages and scripts deep-import `packages/translate/src/*`: `cli/corpus.ts`, `cli/comman… | T-OUT-02 (`done`) | closed |
| C10.7 | **Crash (emitter throw on valid TypeScript).** `emitSpreadMerge` folds the sources left t… | T-OUT-08 (`done`) | closed |
| C10.8 | **Ill-typed Lean, no refusal (loud).** A function that applies a function value read from… | T-OUT-11 (`done`) | closed |
| C10.9 | **Wrong source-map line (no wrong value).** `assembleFunctions#place` records `sites.set(… | T-OUT-12 (`done`) | closed |
| C10.10 | **Ill-typed Lean, no refusal (loud).** A module constant whose initialiser names a module… | T-OUT-13 (`done`) | closed |
| C10.11 | **Ill-typed Lean, no refusal (loud).** A record literal with a block-bodied lambda field … | T-OUT-14 (`done`) | closed |
| C10.12 | **Coverage (located refusal).** A module constant whose initialiser calls a module functi… | T-OUT-15 (`done`) | closed |
| C10.13 | **Coverage (located refusal).** A module constant whose initialiser calls a hoisted `func… | T-OUT-16 (`done`) | closed |
| C10.14 | **Loud failure (elaboration error, no value invented).** A constant that calls a callee w… | T-OUT-17 (`done`) | closed |
| C10.15 | **Soundness (silent).** A module constant that reads a constant declared after it (`expor… | T-OUT-18 (`done`) | closed |
| C10.16 | **Coverage (located refusal).** A module constant that calls a module function containing… | T-OUT-19 (`done`) | closed |
| C10.17 | **Soundness (silent).** A module constant that READS an arrow `const` function declared a… | T-OUT-20 (`done`) | closed |
| C10.18 | **Coverage (loud).** A function whose body holds about a hundred sequential statements (`… | T-OUT-21 (`done`) | closed |
| C10.19 | **Performance.** `translate()` is quadratic in two places: `bind` (`scoped-names.ts`) cop… | T-OUT-22 (`done`) | closed |
| C10.20 | **Coverage (loud).** An `else if` ladder of 68 or more branches, or a ` | T-OUT-23 (`done`) | closed |
| C10.21 | **Coverage (loud).** A function with 12 or more sequential `while` loops (`while (s < k) … | T-OUT-24 (`done`) | closed |
| C10.22 | **Documentation.** Spec 008's `TSL-E500` trigger list does not name the function-body dep… | T-OUT-25 (`done`) | closed |
| C10.23 | **Coverage (located refusal).** A numeric `switch` of 67 or more cases (`switch (x) { cas… | T-OUT-26 (`done`) | closed |
| C10.24 | **Decision drift (structural; no wrong output).** D-05 Decision 6 says "No test builds a … | T-FLOW-37 (`done`) | closed |
| C11.1 | Four ownership helpers decide differently which subexpressions pass a value through: `isA… | T-FLOW-10 (`done`), T-SRC-03 (`done`), T-SRC-04 (`done`) | closed |
| C11.2 | The set of primitive type kinds is declared four times. | T-SRC-02 (`done`) | closed |
| C11.3 | TSIR alias, record and field lookups are duplicated: `exact.ts` (`unaliased`, `recordOf`,… | T-TRK-48 (`done`), T-SRC-01 (`done`), T-SRC-02 (`done`) | closed |
| C11.4 | The helpers disagree, so programs are refused more often than needed. Example: `const t =… | T-SRC-04 (`done`) | closed |
| C11.5 | Gap against D-10's "one alias resolver (`decls.ts`)" (behaviour-preserving). Two hand-wri… | T-TRK-48 (`done`), T-SRC-05 (`done`) | closed |
| C11.6 | An alias walk with a depth cut-off survives (a looser type, not an unsound translation). … | T-SRC-05 (`done`) | closed |
| C11.7 | Gate wording. The deletion `rg` of T-SRC-EXIT (`valueFlow | T-SRC-05 (`done`) | closed |

## 6. Waves

> wave(t) = 0 without `.tasks` dependencies, else 1 + the highest wave among them. `.plan` dependencies appear under External waits.

- **W0** — T-TRK-01 ✓, T-TRK-02 ✓, T-TRK-04 ✓, T-TRK-05 ✓, T-TRK-07 ✓, T-TRK-11 ✓, T-TRK-17 ✓, T-TRK-36 ✓, T-TRK-37 ✓, T-TRK-38 ✓, T-TRK-39 ✓, T-TRK-42 ✓, T-TRK-43 ✓, T-TRK-44 ✓, T-TRK-47 ✓, T-TRK-48 ✓, T-TRK-49 ✓, T-TRK-50 ✓, T-TRK-51 ✓, T-TRK-53 ✓, T-TRK-54 ✓, T-TRK-55 ✓, T-TRK-56 ✓, T-TRK-57, T-TRK-58, T-BUG-01 ✓, T-BUG-02 ✓, T-BUG-04 ✓, T-BUG-05 ✓, T-FLOW-15 ✓, T-FLOW-37 ✓, T-PIPE-01 ✓, T-CHK-35 ✓, T-SRC-01 ✓
- **W1** — T-TRK-06 ✓, T-TRK-08 ✓, T-TRK-13 ✓, T-TRK-18 ✓, T-TRK-40 ✓, T-TRK-45 ✓, T-TRK-52 ✓, T-BUG-03 ✓, T-BUG-06 ✓, T-REF-01 ✓, T-BLT-01 ✓, T-PIPE-02 ✓
- **W2** — T-TRK-24 ✓, T-BUG-EXIT ✓, T-FLOW-01 ✓, T-REF-EXIT ✓, T-VAL-01 ✓, T-PIPE-03 ✓, T-CLAIM-01 ✓
- **W3** — T-TRK-33 ✓, T-FLOW-02 ✓, T-BLT-04 ✓, T-VAL-02 ✓, T-CHK-01 ✓, T-SRC-02 ✓
- **W4** — T-FLOW-03 ✓, T-VAL-03 ✓, T-CHK-02 ✓, T-CHK-09 ✓, T-SRC-03 ✓
- **W5** — T-FLOW-12 ✓, T-VAL-04 ✓, T-CHK-03 ✓, T-CHK-10 ✓
- **W6** — T-FLOW-04 ✓, T-FLOW-09 ✓, T-NAME-01 ✓, T-CHK-04 ✓
- **W7** — T-FLOW-10 ✓, T-FLOW-14 ✓, T-NAME-EXIT ✓, T-CHK-05 ✓, T-OUT-01 ✓
- **W8** — T-FLOW-08 ✓, T-BLT-02 ✓, T-BLT-10 ✓, T-RUN-01 ✓, T-CHK-07 ✓, T-OUT-02 ✓, T-OUT-04 ✓
- **W9** — T-BLT-03 ✓, T-BLT-13 ✓, T-RUN-08 ✓, T-PIPE-04 ✓
- **W10** — T-FLOW-05 ✓, T-BLT-16 ✓, T-RUN-02 ✓, T-PIPE-05 ✓, T-PIPE-08 ✓, T-CHK-08 ✓
- **W11** — T-FLOW-07 ✓, T-BLT-05 ✓, T-VAL-05 ✓, T-PIPE-09 ✓, T-PIPE-10 ✓, T-CHK-17 ✓
- **W12** — T-FLOW-19 ✓, T-BLT-06 ✓, T-BLT-17 ✓, T-RUN-03 ✓, T-CLAIM-02 ✓, T-CHK-18 ✓
- **W13** — T-TRK-23 ✓, T-BLT-20 ✓, T-RUN-04 ✓, T-CLAIM-04 ✓, T-CLAIM-06 ✓, T-CHK-06 ✓
- **W14** — T-FLOW-06 ✓, T-VAL-06 ✓, T-CLAIM-03 ✓, T-CLAIM-08 ✓, T-CHK-19 ✓, T-CHK-20 ✓, T-CHK-21 ✓
- **W15** — T-FLOW-11 ✓, T-BLT-07 ✓, T-CLAIM-05 ✓, T-CHK-27 ✓
- **W16** — T-FLOW-13 ✓, T-BLT-18 ✓, T-BLT-19 ✓, T-CHK-11 ✓, T-OUT-05 ✓
- **W17** — T-BLT-08 ✓, T-CLAIM-07 ✓, T-CHK-24 ✓, T-CHK-28 ✓, T-OUT-06 ✓
- **W18** — T-BLT-09 ✓, T-RUN-05 ✓, T-OUT-03 ✓, T-SRC-04 ✓
- **W19** — T-TRK-12 ✓, T-TRK-22 ✓, T-TRK-25 ✓, T-FLOW-21 ✓, T-BLT-11 ✓, T-BLT-12 ✓, T-BLT-22 ✓, T-BLT-27 ✓, T-RUN-06 ✓, T-CHK-12 ✓, T-OUT-10 ✓, T-SRC-05 ✓
- **W20** — T-TRK-27 ✓, T-TRK-31 ✓, T-TRK-34 ✓, T-BLT-14 ✓, T-BLT-28 ✓, T-OUT-07 ✓, T-SRC-EXIT ✓
- **W21** — T-TRK-28 ✓, T-BLT-15 ✓, T-BLT-29 ✓, T-BLT-30 ✓
- **W22** — T-TRK-30 ✓, T-RUN-11 ✓, T-CHK-22 ✓, T-OUT-08 ✓
- **W23** — T-TRK-32 ✓, T-FLOW-16 ✓, T-RUN-12 ✓, T-CHK-31 ✓, T-CHK-32 ✓
- **W24** — T-FLOW-17 ✓, T-FLOW-20 ✓, T-CHK-33 ✓
- **W25** — T-CHK-13 ✓, T-CHK-34 ✓, T-OUT-11 ✓, T-OUT-12 ✓
- **W26** — T-FLOW-18 ✓, T-PIPE-06 ✓, T-CHK-36 ✓, T-OUT-13 ✓
- **W27** — T-TRK-03 ✓, T-CHK-16 ✓, T-OUT-15 ✓
- **W28** — T-TRK-19 ✓, T-BLT-23 ✓, T-RUN-09 ✓, T-CHK-14 ✓, T-OUT-18 ✓
- **W29** — T-CLAIM-09 ✓, T-CHK-15 ✓, T-OUT-17 ✓
- **W30** — T-FLOW-22 ✓, T-RUN-13 ✓, T-PIPE-07 ✓, T-OUT-16 ✓
- **W31** — T-TRK-26 ✓, T-VAL-07 ✓, T-RUN-14 ✓, T-CLAIM-10 ✓, T-CHK-23 ✓, T-CHK-25 ✓, T-OUT-20 ✓
- **W32** — T-TRK-35 ✓, T-BLT-24 ✓, T-VAL-09 ✓, T-RUN-10 ✓, T-CLAIM-EXIT ✓, T-CHK-26 ✓, T-CHK-43 ✓, T-OUT-09 ✓, T-OUT-19 ✓
- **W33** — T-FLOW-30 ✓, T-BLT-25 ✓, T-BLT-26 ✓, T-CHK-29 ✓, T-CHK-37 ✓, T-CHK-40 ✓, T-OUT-21 ✓
- **W34** — T-TRK-14 ✓, T-BLT-31 ✓, T-BLT-33 ✓, T-CHK-30 ✓, T-CHK-41 ✓, T-OUT-22 ✓, T-OUT-25 ✓
- **W35** — T-FLOW-23 ✓, T-BLT-32 ✓, T-BLT-36 ✓, T-CHK-38 ✓, T-CHK-48 ✓
- **W36** — T-FLOW-24 ✓, T-BLT-34 ✓, T-CHK-39 ✓, T-CHK-42 ✓
- **W37** — T-FLOW-25 ✓, T-FLOW-29 ✓, T-CHK-45 ✓
- **W38** — T-FLOW-26 ✓, T-FLOW-33 ✓, T-CHK-46 ✓, T-CHK-47 ✓
- **W39** — T-FLOW-27 ✓, T-FLOW-34 ✓, T-CHK-EXIT ✓
- **W40** — T-FLOW-28 ✓, T-FLOW-36 ✓, T-OUT-14 ✓
- **W41** — T-BLT-35 ✓
- **W42** — T-TRK-16 ✓, T-FLOW-35 ✓, T-OUT-23 ✓
- **W43** — T-BLT-21 ✓, T-VAL-08 ✓, T-OUT-24 ✓
- **W44** — T-TRK-29 ✓, T-FLOW-31 ✓, T-VAL-EXIT ✓, T-OUT-26 ✓
- **W45** — T-TRK-41 ✓, T-FLOW-32 ✓, T-OUT-EXIT ✓
- **W46** — T-FLOW-EXIT ✓, T-BLT-37 ✓
- **W47** — T-BLT-EXIT ✓
- **W48** — T-RUN-07 ✓
- **W49** — T-TRK-09 ✓, T-RUN-EXIT ✓, T-PIPE-11 ✓
- **W50** — T-TRK-15 ✓, T-PIPE-12 ✓
- **W51** — T-TRK-46 ✓, T-PIPE-EXIT ✓
- **W52** — T-TRK-10 ✓
- **W53** — T-TRK-20 ✓, T-TRK-21 ✓
- **W54** — T-TRK-EXIT

## 7. Critical path

> Longest open chain by size weight: **3 agent-days** (★ in the tables).

T-TRK-58 → T-TRK-EXIT

## 8. Epics

### [TRK — Tracking and programme closure](epics/TRK/README.md)

| ID | Task | Status | Owner | Size | Pri | Wave | Depends on | Decision | Findings | Fulfils |
|---|---|---|---|---|---|---|---|---|---|---|
| [T-TRK-01](epics/TRK/tasks/T-TRK-01-federate-tasks-root.md) | Federate `.tasks` into check-plan and pnpm check; order the .plan phase exits after the epics that restore their ADRs | `done` | impl-trk-01 | M |  | W0 | — | D-01, D-10, D-11, D-12 | T1, T2 | — |
| [T-TRK-02](epics/TRK/tasks/T-TRK-02-faster-runnable-check.md) | Make `pnpm check` runnable to the end and parallel: vitest projects, a strict known-failures ratchet, pooled steps, a load cap | `done` | claude-impl-trk02 | L |  | W0 | — | D-01 | T3, T4 | — |
| [T-TRK-03](epics/TRK/tasks/T-TRK-03-check-test-side-waste.md) | Remove the test-side waste of `pnpm check`: duplicate corpus gate, fixed oracle waits, sequential kill-timeout children | `done` | impl-trk03 | M |  | W27 | T-PIPE-06, T-TRK-02, T-OUT-07 | D-01, D-11 | T4 | — |
| [T-TRK-04](epics/TRK/tasks/T-TRK-04-test-tree-purity.md) | Stop tests writing into the tree other tests walk: move the specs.test.ts scratch files out of `packages/` and pin it | `done` | impl-T-TRK-04 | S |  | W0 | — | D-01 | T5 | — |
| [T-TRK-05](epics/TRK/tasks/T-TRK-05-classify-translate-imports-test.md) | Hotfix: classify tests/check-translate-imports.test.ts as a spawning test (main is red on vitest-projects rule (d)) | `done` | impl-T-TRK-05 | S |  | W0 | — | D-01 | T6 | — |
| [T-TRK-06](epics/TRK/tasks/T-TRK-06-gherkin-project-timeouts.md) | The gherkin vitest project times out at its 5 s default under load: characterize the slow steps, then bound or remove the slowness, and pin the project timeouts | `done` | impl-T-TRK-06 | S |  | W1 | T-TRK-05 | D-01 | T7 | — |
| [T-TRK-07](epics/TRK/tasks/T-TRK-07-steps-mutate-copies.md) | BDD steps mutate a COPY of a repo fixture under a temp dir, never the fixture in place; extend the test-tree purity pin to features/** and fixtures/ | `done` | claude-impl7 | S |  | W0 | — | D-01 | T8 | — |
| [T-TRK-08](epics/TRK/tasks/T-TRK-08-scripts-mutate-copies.md) | scripts/mutation-demo.mjs mutates a temp copy, not fixtures/apps/permission-key.ts; the purity pin covers scripts/** mutation demos; el-check scratch dir investigated; static-tripwire survivors hardened | `done` | impl-T-TRK-08 | S |  | W1 | T-TRK-07 | D-01 | T9 | — |
| [T-TRK-09](epics/TRK/tasks/T-TRK-09-wire-mutation-demo-poller.md) | Wire the whole-demo poller (scripts/check-mutation-demo-copy.mjs) into pnpm check as check-step 87 with a DoD row, and refresh the stale .reports/pilot/mutation-demo.json | `done` | wf120-impl-T-TRK-09 | S |  | W49 | T-TRK-08, T-PIPE-07, T-RUN-07 | D-01 | T10 | — |
| [T-TRK-10](epics/TRK/tasks/T-TRK-10-delete-tracker-shim.md) | Delete the .tasks/tracker.mjs shim and its tests, rewrite live citations, and make 'no live citation of tracker.mjs' a gate | `done` | wf129-impl-T-TRK-10 | M |  | W52 | T-TRK-17, T-TRK-11, T-TRK-12, T-BUG-EXIT, T-FLOW-EXIT, T-REF-EXIT, T-BLT-EXIT, T-VAL-EXIT, T-NAME-EXIT, T-RUN-EXIT, T-PIPE-EXIT, T-CLAIM-EXIT, T-CHK-EXIT, T-OUT-EXIT, T-SRC-EXIT, T-TRK-18, T-TRK-27, T-TRK-28, T-TRK-30, T-TRK-32, T-TRK-39, T-TRK-40, T-P2-96, T-P2-101, T-TRK-42, T-TRK-43, T-TRK-44, T-TRK-45 | D-01 | T11 | — |
| [T-TRK-11](epics/TRK/tasks/T-TRK-11-step10-checks-trackers-on-main.md) | Check-step 10 passes --check-trackers on main, so PROTOCOL's 'gate: check-step 10' for stale trackers is true | `done` | claude-impl-TRK11 | S |  | W0 | — | D-01 | T12 | — |
| [T-TRK-12](epics/TRK/tasks/T-TRK-12-federated-tracker-snippets.md) | Update claim/merge snippets for federated trackers (PROTOCOL §5/§9 and .tasks/README.md) | `done` | claude-impl-TRK12 | S |  | W19 | T-TRK-17, T-BLT-09, T-TRK-11 | D-01 | T13 | — |
| [T-TRK-13](epics/TRK/tasks/T-TRK-13-step10-spawn-adapter.md) | Move the child-process import out of check-step 10 behind a thin spawn adapter, so a behavioural test drives run() with injected git and runNode (kills the P1/P2 survivors of the source-text pin) | `done` | claude-impl-TRK13 | S |  | W1 | T-TRK-11 | D-01 | T14 | — |
| [T-TRK-14](epics/TRK/tasks/T-TRK-14-step10-spawn-adapter-test.md) | Test the real check-step 10 spawn adapter and step wrapper in a SPAWNING_TESTS test (exit-status propagation, cwd, stderr, root) | `done` | wf2-impl-T-TRK-14 | S |  | W34 | T-TRK-13, T-FLOW-05, T-PIPE-07, T-FLOW-19, T-OUT-16, T-CHK-25, T-BLT-25 | D-01 | T15 | — |
| [T-TRK-15](epics/TRK/tasks/T-TRK-15-spec-scratch-under-tmpdir.md) | The spec-bench scratch directories live under os.tmpdir(), not the project root; the purity guard stays strict | `done` | wf122-impl-T-TRK-15 | S |  | W50 | T-TRK-08, T-TRK-09, T-RUN-05, T-P3-13, T-BLT-23, T-P0-27, T-P0-45, T-P0-79, T-P6-20, T-P5-20 | D-01 | T16 | — |
| [T-TRK-16](epics/TRK/tasks/T-TRK-16-census-read-only-qadi.md) | The qadi census builds its Lean cache outside ../qadi, so ../qadi is read-only for every census run | `done` | wf14-impl-T-TRK-16 | S |  | W42 | T-PIPE-07, T-P0-64, T-P6-02, T-TRK-14, T-FLOW-19, T-OUT-16, T-CHK-25, T-OUT-21, T-FLOW-25, T-FLOW-24, T-FLOW-28, T-BLT-35 | D-01 | T17 | — |
| [T-TRK-17](epics/TRK/tasks/T-TRK-17-ccr-reservation-order-free.md) | CCR reservations are unique but order-free: check-plan no longer forces independent tasks to merge in CCR order | `done` | impl-T-TRK-17 | S | soundness | W0 | — | D-01 | T18 | — |
| [T-TRK-18](epics/TRK/tasks/T-TRK-18-ccr-check-survivor-tests.md) | Pin checkCcr: a 4-digit CCR is rejected and a duplicate register row is rejected | `done` | impl-T-TRK-18 | S |  | W1 | T-TRK-17 | D-01 | T18 | — |
| [T-TRK-19](epics/TRK/tasks/T-TRK-19-report-cites-deviation-row-by-id.md) | The corpus report cites a fixture-deviation row by its module id, not by its line in fixtures/README.md | `done` | impl-T-TRK-19 | S |  | W28 | T-BLT-19, T-TRK-03, T-CLAIM-02, T-CLAIM-05, T-CLAIM-07, T-CHK-16 | D-01, D-11 | T19 | — |
| [T-TRK-20](epics/TRK/tasks/T-TRK-20-protocol-cheap-gate-lists-all-generators.md) | PROTOCOL §7 cheap gate names every generator --check a translator or tsir change can move | `done` | wf129-impl-T-TRK-20 | S |  | W53 | T-TRK-10, T-TRK-12, T-BLT-09, T-P2-96, T-P2-101 | D-01 | T20, T22 | — |
| [T-TRK-21](epics/TRK/tasks/T-TRK-21-ccr-shape-boundary-rows.md) | Pin the checkCcr shape boundaries: a two-digit and a five-digit CCR are rejected as malformed | `done` | wf129-impl-T-TRK-21 | S |  | W53 | T-TRK-18, T-TRK-10 | D-01 | T18 | — |
| [T-TRK-22](epics/TRK/tasks/T-TRK-22-smt-replay-solver-timeout-under-load.md) | The smt replay-inputs NaN-counterexample test bounds its solver per test, so Z3 `unknown` at high load cannot flake it and a real `unknown` is still a failure | `done` | T-TRK-22-impl | S |  | W19 | T-TRK-06, T-RUN-05 | D-01 | T21 | — |
| [T-TRK-23](epics/TRK/tasks/T-TRK-23-probe-unsolicited-line-assertion-deterministic.md) | The probe test for an unsolicited oracle line awaits an explicit event instead of a time window, and a real regression still fails it | `done` | impl-T-TRK-23 | S |  | W13 | T-RUN-03 | D-01 | T23 | — |
| [T-TRK-24](epics/TRK/tasks/T-TRK-24-tsrunner-settle-tests-load-tolerant.md) | The drt tsrunner settle and timer-chain tests have load-tolerant bounds that still fail on a real regression | `done` | impl-T-TRK-24 | S |  | W2 | T-TRK-06 | D-01 | T24 | — |
| [T-TRK-25](epics/TRK/tasks/T-TRK-25-report-wide-input-bounds-not-wall-clock.md) | The report wide-input tests (F6 seeded sweep and recorded()) prove boundedness by operation count or a same-process ratio, not by absolute wall-clock bounds, and still fail on a quadratic or unbounded walk | `done` | impl-T-TRK-25 | S |  | W19 | T-TRK-06, T-RUN-05 | D-01 | T25 | — |
| [T-TRK-26](epics/TRK/tasks/T-TRK-26-smt-tests-bound-solver-per-call.md) | The remaining smt and cli tests that run a real Z3 solve or re-solve pass an explicit solver bound from one shared test constant, so Z3 `unknown` at high load cannot flake them and a real `unknown` is still a failure | `done` | wf-impl-T-TRK-26 | S |  | W31 | T-TRK-22, T-PIPE-07 | D-01 | T26 | — |
| [T-TRK-27](epics/TRK/tasks/T-TRK-27-protocol-primary-checkout-rule-merge-guard-branch-trackers.md) | PROTOCOL §11 rule 9 allows the §5 plan commits, the §9 merge snippet guards a failed ff-only merge, and a branch-side tracker edit is a reviewer bounce | `done` | impl-T-TRK-27 | S |  | W20 | T-TRK-12 | D-01 | T27 | — |
| [T-TRK-28](epics/TRK/tasks/T-TRK-28-protocol-snippets-guard-switch-main-run-as-script.md) | The PROTOCOL and .tasks/README claim, filing and merge snippets guard `git switch main`, carry no executable or unparseable comments, and are stated to be run as a script, never pasted | `done` | impl-T-TRK-28 | S |  | W21 | T-TRK-12, T-TRK-27 | D-01 | T28 | — |
| [T-TRK-29](epics/TRK/tasks/T-TRK-29-census-reads-pinned-qadi-commit.md) | Every census run reads a pinned qadi commit exported from git into a scratch directory, so step 14-determinism and every `census cmp` acceptance line are deterministic and ../qadi drift stops being a failure | `done` | wf30-impl-T-TRK-29 | M |  | W44 | T-TRK-16, T-CHK-46, T-FLOW-33, T-PIPE-07, T-TRK-14, T-BLT-21, T-CLAIM-10, T-CHK-14, T-CHK-25, T-OUT-21, T-FLOW-25, T-FLOW-24, T-FLOW-28, T-P6-02, T-P0-64, T-OUT-23, T-P2-52, T-P0-69, T-P6-28, T-P6-27, T-P6-29 | D-01 | T29 | — |
| [T-TRK-30](epics/TRK/tasks/T-TRK-30-check-plan-lints-protocol-and-readme-sh-snippets.md) | check-plan lints every sh fence of PROTOCOL and .tasks/README: no unsafe comment character, no trailing comment, every git switch main guarded; the README claim guard prints a message | `done` | impl-T-TRK-30 | S |  | W22 | T-TRK-28 | D-01 | T30 | — |
| [T-TRK-31](epics/TRK/tasks/T-TRK-31-dod-table-resolves-step-imports.md) | check-dod-table direction A counts what a step runs, not what its comments say: comments are dropped from the executed surface and each step's import closure is added to it | `done` | impl-T-TRK-31 | S |  | W20 | T-BLT-27 | D-01 | T31 | — |
| [T-TRK-32](epics/TRK/tasks/T-TRK-32-snippet-lint-parses-quoting-and-heredocs.md) | The snippet lint parses shell quoting and heredocs, matches git switch main in every spelling, lints every fence spelling, is total on any input and linear on a long guard line | `done` | impl-T-TRK-32 | S |  | W23 | T-TRK-30 | D-01 | T32 | — |
| [T-TRK-33](epics/TRK/tasks/T-TRK-33-tsrunner-fixtures-scaled-and-negative-proofs-event-driven.md) | The tsrunner test fixtures take a scale factor or wait for events, and the negative-proof sleeps become event-based or ratio proofs that cannot pass vacuously under load | `done` | impl-T-TRK-33 | S |  | W3 | T-TRK-24 | D-01 | T33 | — |
| [T-TRK-34](epics/TRK/tasks/T-TRK-34-report-default-stack-children-load-tolerant.md) | The report F6 default-stack child cases carry a hang detector (spawn timeout, no assertion carries time) instead of 120 s per-test timeouts, and still fail on a naive recursive implementation | `done` | impl-T-TRK-34 | S |  | W20 | T-TRK-25 | D-01 | T34 | — |
| [T-TRK-35](epics/TRK/tasks/T-TRK-35-report-default-stack-children-fail-on-internal-error.md) | The report F6 default-stack child programs fail on a CLAIMS_INTERNAL violation (a swallowed RangeError), pin their expected violations, and the spawn hang detector gets killSignal in the node typings and more headroom | `done` | wf4-impl-T-TRK-35 | S |  | W32 | T-TRK-34, T-CLAIM-09, T-CLAIM-10 | D-01 | T35 | — |
| [T-TRK-36](epics/TRK/tasks/T-TRK-36-oracle-late-answer-verdict-is-not-a-wall-clock-race.md) | The oracle late-answer verdict (T-TRK-03) does not race a 20 s wall clock: sumUpTo(+Inf) answers a model failure after about 16 s of CPU, so the test fails on an idle machine and passes only when the machine is slow | `done` | wf3-impl-T-TRK-36 | S |  | W0 | — | D-01 | T36 | — |
| [T-TRK-37](epics/TRK/tasks/T-TRK-37-lake-async-adapter-reads-output-until-close.md) | The async lake adapter returns everything lake wrote: oracle-build.test.ts 'processProgramOracleAsync (SIGTERM ignored ...)' and drt.test.ts 'the right version but lake build tsl-oracle fails' stop seeing an empty fake-lake output under load | `done` | wf9-impl-T-TRK-37 | S |  | W0 | — | D-01, D-07 | T37 | — |
| [T-TRK-38](epics/TRK/tasks/T-TRK-38-scale-translate-ratio-deterministic-under-load.md) | scale-translate.test.ts linearIn gives the same verdict under load: the n / (n/2) wall-clock ratio stops crossing 3 on a loaded full check (3.41, 3.27) while a quadratic translator still fails | `done` | wf12-impl-T-TRK-38 | S |  | W0 | — | D-01 | T38 | — |
| [T-TRK-39](epics/TRK/tasks/T-TRK-39-run-check-step-mode.md) | node scripts/run-check.mjs --step <name>... runs only the named check-step modules as a PARTIAL run (exit 3 unless TSL_PARTIAL_OK=1), and PROTOCOL §7's pre-review gate names it instead of the one-line import workaround | `done` | wf18-impl-T-TRK-39 | S |  | W0 | — | D-01 | T39 | — |
| [T-TRK-40](epics/TRK/tasks/T-TRK-40-generality-census-staleness-gate-and-regenerated-class.md) | The generality census gets a pnpm check staleness gate (check-step 88, `tsl-census.mjs --corpus generality --check`), is refreshed, and joins the D-11 regenerated class (REGENERATED, PROTOCOL §8) under D-14 | `done` | wf22-impl-T-TRK-40 | S | soundness | W1 | T-TRK-39, T-P6-01b | D-14, D-11 | T40 | — |
| [T-TRK-41](epics/TRK/tasks/T-TRK-41-qadi-e2e-census-at-pin.md) | Regenerate the end-to-end qadi census qadi-e2e.json at the qadi pin (it records qadi dd4d2479; the pin is a3ac039a) | `done` | wf33-impl-T-TRK-41 | S |  | W45 | T-TRK-29 | D-01 | T41 | — |
| [T-TRK-42](epics/TRK/tasks/T-TRK-42-touches-granularity-and-hub-tooling.md) | check-plan enforces D-19: V11 (file-granular touches, PROTOCOL §5.1), `--touches-diff <id>` against the task file on `main`, the closed HUBS list with the cap of 2 and `hub_exclusive` in "Eligible now", and the V8/V10 hub exemption within the cap | `done` | wf85-impl-T-TRK-42 | M | soundness | W0 | — | D-19 | T42 | — |
| [T-TRK-43](epics/TRK/tasks/T-TRK-43-drop-split-front-types-from-hub-list.md) | Drop `packages/front/src/types.ts` from the §8.1 shared-hub list: after the T-P0-80 split it is a 13-line re-export entry, not a hub | `done` | wf106-impl-T-TRK-43 | S |  | W0 | — | D-19 | T43 | — |
| [T-TRK-44](epics/TRK/tasks/T-TRK-44-drt-mutation-report-regenerated-class.md) | Record the DRT mutation report (`.reports/tsl/drt/mutation.json`, generator `scripts/drt-mutation.mjs`, gate check-step 86) in the D-11 regenerated class, or rule it out, by a superseding decision | `done` | wf124-impl-T-TRK-44 | S |  | W0 | — | D-11, D-14 | T44 | — |
| [T-TRK-45](epics/TRK/tasks/T-TRK-45-drt-mutation-report-gate-content.md) | Make `drt-mutation.mjs --check-fresh` (check-step 86) refuse a partial, non-default or failed DRT mutation report, and make `--only` refuse the default `--out` | `done` | wf128-impl-T-TRK-45 | M |  | W1 | T-TRK-44, T-P2-138 | D-11, D-14 | T45 | — |
| [T-TRK-46](epics/TRK/tasks/T-TRK-46-check-default-no-stryker.md) | A plain `pnpm check` starts no Stryker while D-21 defers mutation: the default profile skips what the `ci` profile skips | `done` | wf126-impl-T-TRK-46 | S |  | W51 | T-PIPE-12 | D-21 | T46 | — |
| [T-TRK-47](epics/TRK/tasks/T-TRK-47-one-id-parser-again.md) | No source outside `ids.ts` parses a TSIR id by hand, and a guard test keeps it so | `done` | wf134-impl-T-TRK-47 | S |  | W0 | T-P6-60, T-P6-84, T-P6-91, T-P6-101 | D-05, D-10 | C05.3 | — |
| [T-TRK-48](epics/TRK/tasks/T-TRK-48-one-declaration-lens-again.md) | The record and alias lookups that grew back outside `decls.ts` read the declaration lens, and a guard test keeps it so | `done` | wf134-impl-T-TRK-48 | S |  | W0 | T-P6-60, T-P6-82, T-P6-83, T-P6-95 | D-09, D-10 | C11.3, C11.5 | — |
| [T-TRK-49](epics/TRK/tasks/T-TRK-49-one-owner-alias-site.md) | No source outside `builtins/ref.ts` compares a canonical built-in owner with a `Readonly*` spelling, and check-step 83 refuses one | `done` | wf131-impl-T-TRK-49 | S |  | W0 | — | D-03 | C03.3 | — |
| [T-TRK-50](epics/TRK/tasks/T-TRK-50-census-readonly-private-tmp.md) | `tests/tsl-census-readonly.test.ts` counts only the census runs it started: its children get a private temp root | `done` | wf133-impl-T-TRK-50 | S |  | W0 | — | D-01 | T47 | — |
| [T-TRK-51](epics/TRK/tasks/T-TRK-51-form-id-sets-in-front-lowering-again.md) | The FormId sets and the form-id branch that grew back in front lowering become catalogue form facts, and a guard test keeps it so | `done` | wf143-impl-T-TRK-51 | M |  | W0 | — | D-03 | C03.1 | — |
| [T-TRK-52](epics/TRK/tasks/T-TRK-52-per-form-branches-in-ownership-and-lowering-again.md) | The per-form branches and FormId sets of the ownership passes and lowering helpers read catalogue facts, and the guard covers them | `done` | wf147-impl-T-TRK-52 | M |  | W1 | T-TRK-51, T-P6-108, T-P6-141 | D-03 | C03.1 | — |
| [T-TRK-53](epics/TRK/tasks/T-TRK-53-total-reference-and-rounding-tables.md) | Every call form's reference evaluation and SMT rounding entry are compile-checked total tables: an unclassified form is a tsc error, not a runtime Undecided | `done` | wf145-impl-T-TRK-53 | M |  | W0 | T-P6-107, T-P6-129 | D-03 | C03.1 | — |
| [T-TRK-54](epics/TRK/tasks/T-TRK-54-per-form-branches-in-the-translator-again.md) | The per-form branches of translate/src/expr.ts and builders.ts become FACADE row properties, and a guard test keeps it so | `done` | wf146-impl-T-TRK-54 | M |  | W0 | — | D-03 | C03.1, C03.6 | — |
| [T-TRK-55](epics/TRK/tasks/T-TRK-55-one-owner-of-no-codec.md) | One owner decides 'no tsl-value/0 codec': the oracle, the thrown-value encoder and record fields agree | `done` | wf145-impl-T-TRK-55 | M | soundness | W0 | T-P6-129 | D-04 | C04.2 | — |
| [T-TRK-56](epics/TRK/tasks/T-TRK-56-drt-carries-no-level-words.md) | DRT returns input-domain counts only; no producer spells ASSUMED, and a guard test keeps D-08's check | `done` | wf143-impl-T-TRK-56 | S | soundness | W0 | — | D-08 | C08.6 | — |
| [T-TRK-57](epics/TRK/tasks/T-TRK-57-untyped-walks-in-the-translator-again.md) | The three untyped walks over TSIR that the translator grew outside program.ts go through walk.ts, and the walk guard catches their spelling | `todo` | — | S |  | W0 | T-P6-163 | D-05 | C02.1 | — |
| [T-TRK-58](epics/TRK/tasks/T-TRK-58-member-tables-outside-the-catalogue-again.md) ★ | The tables of built-in members kept in front lowering and in the translator's builders read catalogue facts, and the facts guard covers member names | `todo` | — | M |  | W0 | T-P6-152 | D-03 | C03.1, C03.4 | — |
| [T-TRK-EXIT](epics/TRK/tasks/T-TRK-EXIT-programme-exit.md) ★ | Close the programme: re-run the architecture review over the touched areas and prove every finding closed | `blocked` | wf137-impl-T-TRK-EXIT | M |  | W54 | T-TRK-01, T-TRK-02, T-TRK-03, T-TRK-04, T-TRK-05, T-TRK-06, T-TRK-07, T-TRK-08, T-TRK-09, T-TRK-10, T-TRK-11, T-TRK-12, T-TRK-13, T-TRK-14, T-TRK-15, T-TRK-16, T-TRK-17, T-BUG-EXIT, T-FLOW-EXIT, T-REF-EXIT, T-BLT-EXIT, T-VAL-EXIT, T-NAME-EXIT, T-RUN-EXIT, T-PIPE-EXIT, T-CLAIM-EXIT, T-CHK-EXIT, T-OUT-EXIT, T-SRC-EXIT, T-TRK-18, T-TRK-19, T-TRK-20, T-TRK-21, T-TRK-22, T-TRK-23, T-TRK-24, T-TRK-25, T-TRK-26, T-TRK-27, T-TRK-28, T-TRK-29, T-TRK-30, T-TRK-31, T-TRK-32, T-TRK-33, T-TRK-34, T-TRK-35, T-TRK-36, T-TRK-37, T-TRK-38, T-TRK-39, T-TRK-40, T-TRK-41, T-TRK-42, T-TRK-43, T-TRK-44, T-TRK-45, T-TRK-46, T-TRK-47, T-TRK-48, T-TRK-49, T-TRK-50, T-TRK-51, T-TRK-52, T-TRK-53, T-TRK-54, T-TRK-55, T-TRK-56, T-TRK-57, T-TRK-58 | D-01, D-10, D-11, D-12 | — | — |

### [BUG — Confirmed bugs](epics/BUG/README.md)

| ID | Task | Status | Owner | Size | Pri | Wave | Depends on | Decision | Findings | Fulfils |
|---|---|---|---|---|---|---|---|---|---|---|
| [T-BUG-01](epics/BUG/tasks/T-BUG-01-runts-total-outcome.md) | `runTs` always resolves: a post-state value outside the model no longer crashes `ts-lean analyze` | `done` | claude-impl-bug01 | S | soundness | W0 | — | D-01, D-06, D-10 | B1 | — |
| [T-BUG-02](epics/BUG/tasks/T-BUG-02-analyze-type-valid.md) | `ts-lean analyze` extracts type-valid input only (ADR-EL-006) and derives the project root like every other command | `done` | claude-impl-bug02 | S | soundness | W0 | — | D-01, D-07, D-10 | B2, C07.9 | — |
| [T-BUG-03](epics/BUG/tasks/T-BUG-03-canonical-sentinel-strings.md) | Canonical tsl-value/0: strings spelled NaN, +Inf or -Inf encode as {utf16} in TS and Lean and round-trip | `done` | claude-impl-bug03 | S | soundness | W1 | T-BUG-02 | D-01, D-04, D-10 | B3, C04.1 | T-P4-12 |
| [T-BUG-04](epics/BUG/tasks/T-BUG-04-id-keyed-use-closure.md) | Callee and use closures keyed by declaration id: a local lambda named like a module declaration no longer changes its caller's error type or refusal | `done` | claude-impl-bug04 | S | soundness | W0 | T-P2-55 | D-01, D-05, D-10 | B4 | — |
| [T-BUG-05](epics/BUG/tasks/T-BUG-05-reflective-reads-and-realm-refusals.md) | Reflective reads on non-exact values are refused (TSL-E305) and realm operations and accessor/valueOf data types fire TSL-E310, keyed by origin | `done` | claude-impl-bug05 | M | soundness | W0 | — | D-01, D-03, D-10, D-11 | C03.9, C03.10 | T-P3-12 |
| [T-BUG-06](epics/BUG/tasks/T-BUG-06-externals-register-complete.md) | The externals register lists every opaque call the lowering emits | `done` | claude-impl-bug06 | S | soundness | W1 | T-BUG-05, T-P2-56 | D-01, D-03, D-10, D-11 | C03.12 | — |
| [T-BUG-EXIT](epics/BUG/tasks/T-BUG-EXIT-bug-exit.md) | Close BUG: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms | `done` | claude-impl-bugexit | S |  | W2 | T-BUG-01, T-BUG-02, T-BUG-03, T-BUG-04, T-BUG-05, T-BUG-06 | D-01, D-10 | — | — |

### [FLOW — One home for flow positions](epics/FLOW/README.md)

| ID | Task | Status | Owner | Size | Pri | Wave | Depends on | Decision | Findings | Fulfils |
|---|---|---|---|---|---|---|---|---|---|---|
| [T-FLOW-01](epics/FLOW/tasks/T-FLOW-01-walker-into-tsir.md) | Move the total TSIR walker and the position tables into @ts-lean/tsir | `done` | claude-impl-flow01 | S |  | W2 | T-BUG-05, T-BUG-06, T-P2-56 | D-02, D-10 | C01.3 | — |
| [T-FLOW-02](epics/FLOW/tasks/T-FLOW-02-field-roles.md) | FIELD_ROLES: every field of every TSIR node kind is data, operand or a flow rule, checked by the compiler | `done` | claude-impl-flow02 | M |  | W3 | T-FLOW-01 | D-02, D-10 | C01.3 | — |
| [T-FLOW-03](epics/FLOW/tasks/T-FLOW-03-program-flows.md) | programFlows: the one enumeration of flow sites and their targets, specified in spec 005 | `done` | claude-impl-flow03 | M |  | W4 | T-FLOW-02, T-SRC-01 | D-02, D-10 | C01.1, C01.2 | — |
| [T-FLOW-04](epics/FLOW/tasks/T-FLOW-04-exactness-reads-sites.md) | Exactness checks every flow site; the four hand-kept lists are deleted | `done` | claude-impl-flow04 | L | soundness | W6 | T-FLOW-03, T-SRC-02, T-FLOW-12 | D-02, D-10, D-11 | C01.1, C01.2, C01.4, C01.9 | — |
| [T-FLOW-05](epics/FLOW/tasks/T-FLOW-05-translator-conversion-point.md) | The translator converts or refuses at every flow site through one conversion point | `done` | impl-T-FLOW-05 | L | soundness | W10 | T-FLOW-03, T-FLOW-04, T-OUT-01, T-BLT-10, T-BLT-13, T-P2-55 | D-02, D-10, D-11 | C01.1, C01.6, C01.10 | — |
| [T-FLOW-06](epics/FLOW/tasks/T-FLOW-06-library-flow-facts.md) | Library flow facts from the built-in catalogue: library callbacks are converted and checked on both sides | `done` | impl-T-FLOW-06 | M |  | W14 | T-FLOW-04, T-FLOW-05, T-BLT-01, T-BLT-05, T-CHK-06, T-P2-55, T-BLT-17 | D-02, D-03, D-10, D-11 | C01.4, C01.6 | T-P2-57 |
| [T-FLOW-07](epics/FLOW/tasks/T-FLOW-07-conversion-point-guard.md) | Replace the black-box widening guard with the conversion-point guard and recorded mutation checks | `done` | impl-T-FLOW-07 | S |  | W11 | T-FLOW-04, T-FLOW-05 | D-02, D-10 | C01.5 | — |
| [T-FLOW-08](epics/FLOW/tasks/T-FLOW-08-lower-opaque-call.md) | lowerOpaqueCall: the one constructor of opaque call nodes always runs the resolved-signature relation | `done` | claude-impl-FLOW08 | S |  | W8 | T-CHK-05 | D-02, D-10 | C01.8 | — |
| [T-FLOW-09](epics/FLOW/tasks/T-FLOW-09-smt-reads-flow-sites.md) | The SMT encoder checks sort agreement at every flow site | `done` | claude-impl-flow09 | M | soundness | W6 | T-FLOW-03, T-VAL-04, T-PS-17 | D-02, D-10 | C01.1 | — |
| [T-FLOW-10](epics/FLOW/tasks/T-FLOW-10-flow-exact-identity-sources.md) | flowExact follows identity sources; the as-cast stop is a named rule | `done` | claude-impl-flow10 | S |  | W7 | T-FLOW-04, T-SRC-03 | D-09, D-02, D-10 | C11.1 | — |
| [T-FLOW-11](epics/FLOW/tasks/T-FLOW-11-total-opaque-relation.md) | The opaque-site relation is total: every residual parameter is related, refused, or a located ASSUMED reliance | `done` | impl-T-FLOW-11 | M | soundness | W15 | T-FLOW-08, T-CHK-06, T-BLT-05, T-BLT-01, T-FLOW-06 | D-02, D-09, D-10, D-11 | C01.7, C03.1 | — |
| [T-FLOW-12](epics/FLOW/tasks/T-FLOW-12-one-container-shape-table.md) | One container-shape table, read by both the walker and the flow enumeration | `done` | claude-impl-flow12 | S |  | W5 | T-FLOW-03 | D-02 | C01.1 | — |
| [T-FLOW-13](epics/FLOW/tasks/T-FLOW-13-stale-flow-list-pointer.md) | call-flows.ts stops pointing at the deleted exact.ts#structuralFlows | `done` | impl-T-FLOW-13 | S |  | W16 | T-FLOW-04, T-FLOW-08, T-FLOW-11, T-CHK-04 | D-02 | C01.1 | — |
| [T-FLOW-14](epics/FLOW/tasks/T-FLOW-14-one-program-flow-context.md) | One ProgramFlowContext builder, exported from tsir and read by the SMT encoder | `done` | claude-impl-flow14 | S |  | W7 | T-FLOW-09, T-FLOW-12 | D-02 | C01.1 | — |
| [T-FLOW-15](epics/FLOW/tasks/T-FLOW-15-flow-walk-never-throws.md) | The flow enumeration never throws an internal error on valid TypeScript: a call of a narrowed optional function local lowers, and the internal-error sweep pins the class | `done` | claude-impl-flow15 | M | soundness | W0 | — | D-02 | C01.11 | — |
| [T-FLOW-16](epics/FLOW/tasks/T-FLOW-16-as-option-unwrap.md) | Lower `x as T` from an option to its payload with the same total semantics as `x!` (model failure on none), instead of refusing it | `done` | impl-FLOW-16 | M |  | W23 | T-FLOW-05, T-FLOW-06, T-OUT-08, T-FLOW-19 | D-02 | C01.12 | — |
| [T-FLOW-17](epics/FLOW/tasks/T-FLOW-17-option-callee-unwrap.md) | A call whose callee has an Option type unwraps it with the narrowing unwrap (`getDM NARROW_FAIL`), `g?.(x)` short-circuits, a detached library method is refused, and the translator can never emit a call on an Option-typed callee | `done` | claude-flow17-implementer | M | soundness | W24 | T-FLOW-16, T-OUT-08, T-FLOW-07, T-BLT-14, T-BLT-15, T-CHK-21, T-SRC-05 | D-02 | C01.13 | — |
| [T-FLOW-18](epics/FLOW/tasks/T-FLOW-18-gen-explicit-type-arguments-are-flow-sites.md) | Explicit type arguments and declared return types of Effect.gen blocks are flow sites: `Effect.gen<never, Len>(function* () { return xs })` is related, converted, or refused with a located code | `done` | impl-flow18 | M | soundness | W26 | T-FLOW-08, T-FLOW-11, T-FLOW-13, T-FLOW-17, T-CHK-13, T-BLT-06 | D-02, D-10 | C01.14 | — |
| [T-FLOW-19](epics/FLOW/tasks/T-FLOW-19-conversion-rule-probes.md) | Fix the stale timing comment in vitest.config.ts and add end-to-end probes for the result, thrown, slot and element conversion rules | `done` | impl-T-FLOW-19 | S |  | W12 | T-FLOW-07 | D-02 | C01.5 | — |
| [T-FLOW-20](epics/FLOW/tasks/T-FLOW-20-convert-rule-probes-spread-castto.md) | End-to-end probes that kill a castTo rule-skip and a spreadReadAt identity-skip, and a tripwire for the thrown conversion rule | `done` | impl-flow20 | S |  | W24 | T-FLOW-16, T-FLOW-19, T-OUT-08 | D-02, D-10 | C01.5 | — |
| [T-FLOW-21](epics/FLOW/tasks/T-FLOW-21-flatmap-callback-result-is-related-to-result-element.md) | Exactness relates a flatMap callback result (T \| readonly T[]) to the result element | `done` | impl-flow21 | M | soundness | W19 | T-FLOW-06, T-P2-57, T-BLT-07, T-BLT-08, T-OUT-05, T-SRC-04, T-P3-13 | D-02, D-03 | C01.15 | — |
| [T-FLOW-22](epics/FLOW/tasks/T-FLOW-22-relation-through-generic-constraints.md) | The opaque-site relation relates a generic parameter through its constraint, not through the instantiated type | `done` | impl-flow22 | M | soundness | W30 | T-FLOW-11, T-FLOW-18, T-CHK-13, T-CHK-14, T-CHK-15, T-CHK-24 | D-02, D-09 | C01.16 | — |
| [T-FLOW-23](epics/FLOW/tasks/T-FLOW-23-type-assertion-expression.md) | Lower the angle-bracket type assertion `<T>x` through the same `assumeCast` as `x as T` (spec 016 lists `TypeAssertionExpression` as modelled; `lowerExpr` refuses it TSL-E214) | `done` | wf5-impl-T-FLOW-23 | S |  | W35 | T-FLOW-16, T-FLOW-17, T-BLT-24, T-BLT-31, T-CHK-13, T-CHK-25, T-PIPE-07 | D-02 | C01.17 | — |
| [T-FLOW-24](epics/FLOW/tasks/T-FLOW-24-variant-narrowing-cast.md) | Convert a union-arm projection `u as Circle` (variant narrowing by assertion) with the total unwrap of `x!` instead of refusing it TSL-E512 | `done` | wf6-impl-T-FLOW-24 | M |  | W36 | T-FLOW-16, T-FLOW-17, T-FLOW-23, T-FLOW-20, T-BLT-25, T-BLT-33 | D-02 | C01.18 | — |
| [T-FLOW-25](epics/FLOW/tasks/T-FLOW-25-nullish-non-option-left.md) | `n ?? e` with a non-option left operand and a fallible right operand emits `match n with \| some v` on a non-option (ill-typed Lean, 0 refused) | `done` | wf5-impl-T-FLOW-25 | S |  | W37 | T-FLOW-16, T-FLOW-17, T-BLT-25, T-BLT-31, T-BLT-32, T-BLT-34, T-CHK-25 | D-02 | C01.19 | — |
| [T-FLOW-26](epics/FLOW/tasks/T-FLOW-26-optional-spread-source-converts-at-slot.md) | An optional spread source's field is not converted to the merged slot in `emitSpreadMerge` (ill-typed Lean, 0 refused) | `done` | wf6-impl-T-FLOW-26 | S |  | W38 | T-FLOW-20, T-FLOW-24, T-FLOW-25 | D-02 | C01.20 | — |
| [T-FLOW-27](epics/FLOW/tasks/T-FLOW-27-omitted-trailing-optional-argument.md) | A call that omits a trailing optional parameter passes `none` for it (ill-typed Lean, 0 refused) | `done` | wf7-impl-T-FLOW-27 | S |  | W39 | T-FLOW-26, T-FLOW-17 | D-02 | C01.21 | — |
| [T-FLOW-28](epics/FLOW/tasks/T-FLOW-28-void-function-discards-optional-void-call.md) | A function declared `void` may discard the value of an optional void call (`(cb?: () => void): void => cb?.()` is refused TSL-E512) | `done` | wf7-impl-T-FLOW-28 | S |  | W40 | T-FLOW-26, T-FLOW-17, T-FLOW-27 | D-02 | C01.22 | — |
| [T-FLOW-29](epics/FLOW/tasks/T-FLOW-29-nested-type-parameter-through-constraint.md) | The opaque-site relation relates a type parameter NESTED in a parameter type through its constraint (`xs: ReadonlyArray<T>` with `T extends Len`) | `done` | wf10-impl-T-FLOW-29 | M | soundness | W37 | T-FLOW-22, T-CHK-25, T-CHK-39, T-CHK-40, T-P5-05 | D-02, D-09 | C01.23 | — |
| [T-FLOW-30](epics/FLOW/tasks/T-FLOW-30-lambda-result-exactness.md) | Exactness judges a lambda's returned values at a widening function site (a fresh exact literal returned by a map/flatMap callback is accepted) | `done` | wf3-impl-T-FLOW-30 | M |  | W33 | T-FLOW-21, T-CHK-25, T-BLT-24 | D-02 | C01.24 | — |
| [T-FLOW-31](epics/FLOW/tasks/T-FLOW-31-flatmap-arm-classified-in-translator.md) | The translator reads a library callback's calling type with the declaration table (a flatMap callback returning a declared reference is declared at the element, not at its own result) | `done` | wf31-impl-T-FLOW-31 | S |  | W44 | T-FLOW-30, T-FLOW-25, T-FLOW-26, T-FLOW-27, T-BLT-25, T-BLT-31, T-BLT-32, T-BLT-34, T-BLT-35, T-CHK-25, T-OUT-14, T-OUT-23, T-VAL-08, T-P5-05, T-P5-10, T-P2-36 | D-02 | C01.25 | — |
| [T-FLOW-32](epics/FLOW/tasks/T-FLOW-32-and-left-operand-flow-site.md) | The left operand of `&&` is a flow site when it is a `boolean` and the result is optional, so `c && p` (`p: boolean \| undefined`) lowers; and `n \|\| p` tests a converted left operand at the type it landed at | `done` | wf36-impl-T-FLOW-32 | S |  | W45 | T-BLT-32, T-BLT-34, T-BLT-35, T-FLOW-25, T-FLOW-26, T-FLOW-27, T-FLOW-31, T-VAL-08, T-OUT-14, T-OUT-23, T-P5-10, T-P2-36, T-P6-08, T-P6-14, T-P0-36 | D-02 | C01.26 | — |
| [T-FLOW-33](epics/FLOW/tasks/T-FLOW-33-unmapped-argument-is-related.md) | An opaque-site argument the type mapper does not map is related by its checker type, not skipped (`Readonly<Record<string, ReadonlyArray<number>>>` into `Readonly<Record<string, Len>>`) | `done` | wf16-impl-T-FLOW-33 | M | soundness | W38 | T-FLOW-29 | D-02, D-09 | C01.27 | — |
| [T-FLOW-34](epics/FLOW/tasks/T-FLOW-34-recursive-constraint-taken-apart.md) | A recursive constraint whose base constraint mentions the type parameter (`T extends Sized<T>`) is taken apart by the opaque-site relation | `done` | wf17-impl-T-FLOW-34 | M | soundness | W39 | T-FLOW-29, T-FLOW-33 | D-02, D-09 | C01.28 | — |
| [T-FLOW-35](epics/FLOW/tasks/T-FLOW-35-empty-array-literal-into-optional-slot.md) | An empty array literal under an optional or nullable contextual type (`const xs: number[] \| undefined = []`) is typed by the non-nullish constituent and lands through the one conversion point as `some …`, like `= [n]` | `done` | wf16-impl-T-FLOW-35 | S |  | W42 | T-BLT-35 | D-02 | C01.29 | — |
| [T-FLOW-36](epics/FLOW/tasks/T-FLOW-36-mapped-index-argument-against-parameter-properties.md) | R7 relates a mapped record argument against every member of an index-signature parameter, not its index signatures alone (`{ a: [1, 2] }` into `{ readonly a?: Len; readonly [k: string]: unknown }`) | `done` | wf17-impl-T-FLOW-36 | S | soundness | W40 | T-FLOW-33, T-FLOW-34 | D-02, D-09 | C01.30 | — |
| [T-FLOW-37](epics/FLOW/tasks/T-FLOW-37-no-hand-built-scope-and-d05-literal-gates.md) | No translator test builds a DeclarationScope by hand, and D-05's literal deletion gates hold (or are corrected at the decision level) | `done` | wf37-impl-T-FLOW-37 | S |  | W0 | T-P6-08, T-P6-14, T-P0-36 | D-05 | C10.24 | — |
| [T-FLOW-EXIT](epics/FLOW/tasks/T-FLOW-EXIT-flow-exit.md) | Close FLOW: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms | `done` | wf55-impl-T-FLOW-EXIT | S |  | W46 | T-FLOW-01, T-FLOW-02, T-FLOW-03, T-FLOW-04, T-FLOW-05, T-FLOW-06, T-FLOW-07, T-FLOW-08, T-FLOW-09, T-FLOW-10, T-FLOW-11, T-FLOW-12, T-FLOW-13, T-FLOW-14, T-FLOW-15, T-FLOW-16, T-FLOW-17, T-FLOW-18, T-FLOW-19, T-FLOW-20, T-FLOW-21, T-FLOW-22, T-FLOW-23, T-FLOW-24, T-FLOW-25, T-FLOW-26, T-FLOW-27, T-FLOW-28, T-FLOW-29, T-FLOW-30, T-FLOW-31, T-FLOW-32, T-FLOW-33, T-FLOW-34, T-FLOW-35, T-FLOW-36, T-FLOW-37 | D-02, D-03, D-09, D-10 | — | — |

### [REF — Declaration reference graph](epics/REF/README.md)

| ID | Task | Status | Owner | Size | Pri | Wave | Depends on | Decision | Findings | Fulfils |
|---|---|---|---|---|---|---|---|---|---|---|
| [T-REF-01](epics/REF/tasks/T-REF-01-program-reference-graph.md) | The program reference graph: built once per translation, keyed by id, closed across modules; every declaration emitted once | `done` | claude-impl-ref01 | L | soundness | W1 | T-BUG-04, T-P2-55 | D-05, D-10 | C02.1, C02.2, C02.3, C02.4, C02.5, C10.3 | T-P2-34 |
| [T-REF-EXIT](epics/REF/tasks/T-REF-EXIT-ref-exit.md) | Close REF: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms | `done` | claude-impl-refexit | S |  | W2 | T-REF-01 | D-05, D-10 | — | — |

### [BLT — One row per built-in](epics/BLT/README.md)

| ID | Task | Status | Owner | Size | Pri | Wave | Depends on | Decision | Findings | Fulfils |
|---|---|---|---|---|---|---|---|---|---|---|
| [T-BLT-01](epics/BLT/tasks/T-BLT-01-builtin-catalogue.md) | The ES built-in catalogue in @ts-lean/tsir/builtins, proven equal to today's tables by a parity test | `done` | claude-impl-blt01 | L |  | W1 | T-SRC-01 | D-03, D-10 | C03.1, C03.2, C03.3 | — |
| [T-BLT-02](epics/BLT/tasks/T-BLT-02-ownership-facts-from-catalogue.md) | Ownership facts from the catalogue: mutating-members.ts and the local fact tables are deleted | `done` | claude-impl-blt02 | L |  | W8 | T-BLT-01, T-BLT-04, T-FLOW-10, T-SRC-03 | D-03, D-09, D-10 | C03.1, C03.4 | — |
| [T-BLT-03](epics/BLT/tasks/T-BLT-03-lowering-from-catalogue.md) | Lowering from the catalogue: forms selected once, constructors and constants are rows, the registry derives from the catalogue | `done` | impl-BLT-03 | L |  | W9 | T-BLT-02, T-FLOW-08, T-BUG-06, T-P2-56 | D-03, D-10, D-11 | C03.1, C03.6, C03.8 | — |
| [T-BLT-04](epics/BLT/tasks/T-BLT-04-lib-classification-test.md) | Exhaustive lib classification: every member of every catalogued owner is classified against the pinned .d.ts | `done` | claude-impl-blt04 | M |  | W3 | T-BLT-01, T-FLOW-01 | D-03, D-10 | C03.1 | — |
| [T-BLT-05](epics/BLT/tasks/T-BLT-05-reflective-and-realm-facts.md) | Reflective reads and realm refusals come from catalogue facts; the text-keyed tables are deleted | `done` | impl-T-BLT-05 | M |  | W11 | T-BLT-03, T-BUG-05, T-FLOW-05 | D-03, D-10, D-11 | C03.9, C03.10, C03.2 | — |
| [T-BLT-06](epics/BLT/tasks/T-BLT-06-tsir-0-3-form.md) | tsir/0.3: libCall.form records the selected call form, and 0.2 documents read losslessly | `done` | impl-T-BLT-06 | M |  | W12 | T-BLT-05, T-FLOW-03 | D-03, D-10, D-11 | C03.6 | — |
| [T-BLT-07](epics/BLT/tasks/T-BLT-07-facade-by-form.md) | The translator and SMT emit by form: FACADE replaces the library tables | `done` | implementer-T-BLT-07 | M |  | W15 | T-BLT-06, T-FLOW-06, T-CHK-06, T-FLOW-09, T-FLOW-14, T-P2-55, T-PS-17, T-CHK-21 | D-03, D-10 | C03.1, C03.2, C03.6 | — |
| [T-BLT-08](epics/BLT/tasks/T-BLT-08-constructor-forms.md) | Constructor forms: new Map(m), new Map(entries) and new Set(s) are translated and agree with Node; other arguments are refused | `done` | impl-T-BLT-08 | M |  | W17 | T-BLT-07, T-CHK-06, T-FLOW-06, T-P2-55, T-BLT-17, T-CHK-21, T-FLOW-11, T-BLT-18 | D-03, D-10, D-11 | C03.5, C03.11 | T-P2-59 |
| [T-BLT-09](epics/BLT/tasks/T-BLT-09-close-the-catalogue.md) | Close the catalogue: parity test deleted, an id-literal gate, a form-to-spec check, and the process documents updated | `done` | impl-T-BLT-09 | S |  | W18 | T-TRK-17, T-BLT-08, T-TRK-01 | D-03, D-10 | C03.2, C03.7 | — |
| [T-BLT-10](epics/BLT/tasks/T-BLT-10-optional-chain-length.md) | Lower `.length` under an optional chain through the built-in length rows | `done` | impl-T-BLT-10 | S |  | W8 | T-FLOW-04, T-OUT-01 | D-03 | C03.13 | — |
| [T-BLT-11](epics/BLT/tasks/T-BLT-11-constructor-throw-and-freshness-widening.md) | Admit modelled-form constructors: `new Map()`/`new Set(xs)` are no throw site, an opaque `new X()` is a fresh temporary | `done` | impl-T-BLT-11 | S |  | W19 | T-BLT-02, T-SRC-04 | D-03 | C03.1 | — |
| [T-BLT-12](epics/BLT/tasks/T-BLT-12-optional-chain-method-calls.md) | Lower method calls on an optional-chain receiver (`o?.a.map(f)`, `o?.s.toUpperCase()`, `o?.m.get(k)`) instead of refusing them | `done` | impl-T-BLT-12 | M |  | W19 | T-BLT-10, T-BLT-08, T-OUT-03, T-CHK-11 | D-03 | C03.14 | — |
| [T-BLT-13](epics/BLT/tasks/T-BLT-13-bracket-index-is-not-at.md) | Bracket indexing `xs[i]` / `s[i]` gets its own semantics (negative, fractional, NaN, out-of-range are `undefined`), no longer `.at()`'s | `done` | impl-T-BLT-13 | M | soundness | W9 | T-BLT-10 | D-03 | C03.15 | — |
| [T-BLT-14](epics/BLT/tasks/T-BLT-14-at-call-row.md) | `xs.at(i)` and `s.at(i)` get their own lowering row: negative counts from the end, through `atIndex` / `atIdx` | `done` | impl-T-BLT-14 | M |  | W20 | T-BLT-13, T-BLT-07, T-BLT-08, T-BLT-12, T-OUT-03, T-BLT-17 | D-03 | C03.15 | — |
| [T-BLT-15](epics/BLT/tasks/T-BLT-15-nested-option-never-reaches-lean.md) | An `Option (Option T)` never reaches Lean: indexing an array of optionals and optional chains over it flatten (`undefined` is one value) or are refused | `done` | impl-T-BLT-15 | M |  | W21 | T-BLT-13, T-BLT-14, T-BLT-12, T-FLOW-05 | D-03 | C03.16 | — |
| [T-BLT-16](epics/BLT/tasks/T-BLT-16-index-evaluation-order-pin.md) | Pin left-to-right evaluation of the two operands of an index read: `f(a)[g(b)]` with two failing or side-effecting operands, Node vs Lean | `done` | impl-T-BLT-16 | S |  | W10 | T-BLT-13 | D-03 | C03.17 | — |
| [T-BLT-17](epics/BLT/tasks/T-BLT-17-reflect-readers-comments-and-real-shape.md) | Fix the stale reflective-table comments in the catalogue and drive ownership-exact from the real extCall shape, deleting the arg0 receiver fallback | `done` | impl-T-BLT-17 | S |  | W12 | T-BLT-05 | D-03 | C03.2 | — |
| [T-BLT-18](epics/BLT/tasks/T-BLT-18-pkg-libcall-corpus-fixture.md) | A corpus module that builds a `pkg:` libCall expression, so `form: null` over `pkg:` is covered by a golden | `done` | T-BLT-18-impl | S |  | W16 | T-BLT-06, T-BLT-07 | D-03 | C03.6 | — |
| [T-BLT-19](epics/BLT/tasks/T-BLT-19-tsir-0-3-doc-fixes.md) | Fix the stale tsir/0.3 text: spec 005 §8.2 last sentence, the spec 013 report example, and state what a migrated document's contentHash means | `done` | impl-T-BLT-19 | S |  | W16 | T-BLT-06, T-CLAIM-02, T-CLAIM-05, T-CHK-06 | D-03 | C03.6 | — |
| [T-BLT-20](epics/BLT/tasks/T-BLT-20-stale-realm-and-reflective-names.md) | Reword the stale REFLECTIVE_READERS comment in the reflective-reads fixture and the local REALM_REFUSED_IDS name in builtins-lib.test.ts | `done` | impl-T-BLT-20 | S |  | W13 | T-BLT-17, T-P0-67 | D-03 | C03.18 | — |
| [T-BLT-21](epics/BLT/tasks/T-BLT-21-opaque-entries-pin.md) | A catalogue-level pin that the formerly pinned opaque built-ins stay opaque: no form, an opaque external from the facade/translator, one real-Lean elaboration | `done` | wf16-impl-T-BLT-21 | S |  | W43 | T-BLT-07, T-BLT-09, T-TRK-14, T-TRK-16, T-PIPE-07, T-OUT-16, T-CHK-25, T-OUT-21, T-FLOW-25, T-FLOW-24, T-FLOW-28, T-CHK-46 | D-03 | C03.19 | — |
| [T-BLT-22](epics/BLT/tasks/T-BLT-22-pkg-goldens-follow-the-e400-gate.md) | When T-P5-03b lifts the TSL-E400 gate, move or supersede the pkg: libCall adapter goldens into the corpus and re-point their tests | `done` | wf102-impl-T-BLT-22 | S |  | W19 | T-BLT-08, T-BLT-18, T-CHK-11, T-P5-03b, T-RUN-05, T-P3-13, T-P6-08, T-P6-14, T-P3-17, T-P0-27, T-P0-45, T-P4-17, T-P0-79 | D-03 | C03.20 | — |
| [T-BLT-23](epics/BLT/tasks/T-BLT-23-spec-libcall-guard.md) | Guard libCall nodes in spec expressions: findCallRefusal refuses them by kind (or accepts them deliberately), with a test | `done` | impl-blt-23 | S | soundness | W28 | T-BLT-18, T-RUN-05, T-P3-13, T-SRC-05, T-CHK-16 | D-03 | C03.21 | — |
| [T-BLT-24](epics/BLT/tasks/T-BLT-24-constructor-forms-refusals-by-kind.md) | Constructor forms refuse by kind: typeAt returns an explicit refusal, Set.new:array compares element types, and TSL-E205 names the argument kind | `done` | claude-blt24 | S | soundness | W32 | T-BLT-08, T-FLOW-17, T-CHK-13, T-CHK-25, T-RUN-05 | D-03 | C03.22, C03.23, C03.26 | — |
| [T-BLT-25](epics/BLT/tasks/T-BLT-25-map-empty-annotation-and-enum-keys.md) | Constructor forms in Lean: annotate the empty Map/Set so Lean synthesizes the key type, and decide enum and literal-union keys of the entries form | `done` | wf2-impl-T-BLT-25 | S |  | W33 | T-BLT-08, T-BLT-24, T-FLOW-16, T-FLOW-17, T-BLT-12, T-BLT-14, T-BLT-15, T-CHK-25, T-OUT-03, T-OUT-08, T-RUN-05 | D-03 | C03.24, C03.25 | — |
| [T-BLT-26](epics/BLT/tasks/T-BLT-26-standalone-tsirexpr-codec-validates-forms.md) | The exported standalone TsirExpr codec runs validateForms (or is not exported), with a test | `done` | wf3-impl-T-BLT-26 | S |  | W33 | T-BLT-08, T-BLT-24, T-CHK-25, T-P3-13 | D-03 | C03.27 | — |
| [T-BLT-27](epics/BLT/tasks/T-BLT-27-harden-builtin-id-gate.md) | Harden the built-in id gate: regex literals after ) and }, split-string ids, and four named tests for the surviving mutants | `done` | impl-T-BLT-27 | M |  | W19 | T-BLT-09 | D-03 | C03.28, C03.29 | — |
| [T-BLT-28](epics/BLT/tasks/T-BLT-28-gate-postfix-slash-and-grouped-operands.md) | Close two false greens of the built-in id gate: a slash after a postfix !, ++ or -- is read both ways, and literals inside groups, indexed arrays and template substitutions are assembled | `done` | impl-T-BLT-28 | M |  | W20 | T-BLT-27 | D-03 | C03.30, C03.31 | — |
| [T-BLT-29](epics/BLT/tasks/T-BLT-29-constructor-result-rows-are-honest.md) | Make the constructor rows' `result` honest: a constructor that can return an existing reference (`Object`, `Proxy`, a typed-array or `DataView` view of a buffer, a `RegExp` of a `RegExp`) is no longer `fresh`, and a catalogue invariant keeps it so | `done` | impl-T-BLT-29 | S |  | W21 | T-BLT-14 | D-03 | C03.32 | — |
| [T-BLT-30](epics/BLT/tasks/T-BLT-30-gate-readings-bound-operands-and-lexer-misreads.md) | Harden the built-in id gate again: no false red from the 64-readings bound, linear worst-case time, chains read through unary, postfix and optional-chain operands, a keyword after a dot is a property name, and the last lexer misreads fixed or pinned | `done` | implementer-T-BLT-30 | M |  | W21 | T-BLT-28 | D-03 | C03.33, C03.34, C03.35, C03.36, C03.37 | — |
| [T-BLT-31](epics/BLT/tasks/T-BLT-31-form-selection-on-the-payload-of-an-option-receiver.md) | Select the call form on the payload of an option receiver, so `o?.a.includes(x)`, `o?.a.find(f)`, `o?.s.split(",")`, `o?.st.has(k)` and `xs?.map(f)` are `libCall`s with rows, not opaque externals, and the chain-versus-member result is decided once | `done` | wf3-impl-T-BLT-31 | M |  | W34 | T-BLT-12, T-BLT-14, T-BLT-15, T-BLT-24, T-BLT-25, T-BLT-29, T-FLOW-16, T-FLOW-17, T-FLOW-21, T-CHK-13, T-CHK-25, T-OUT-08, T-PIPE-07 | D-03 | C03.38 | — |
| [T-BLT-32](epics/BLT/tasks/T-BLT-32-boolean-operator-with-an-option-boolean-operand.md) | `c \|\| p` with `c: boolean` and `p: boolean \| undefined` emits `if or_l_N` over an `Option Bool` that Lean rejects, and `c && p` is refused: lower both with the JavaScript value semantics | `done` | wf4-impl-T-BLT-32 | S |  | W35 | T-BLT-12, T-FLOW-16, T-FLOW-17, T-BLT-25, T-BLT-29, T-BLT-31, T-OUT-08, T-CHK-25, T-PIPE-07 | D-03 | C03.39 | — |
| [T-BLT-33](epics/BLT/tasks/T-BLT-33-spec-notes-for-the-optional-chain-lowering.md) | Spec notes for the optional-chain lowering: the in-chain `!` is a recorded assumption that does not fail the model, and the TSL-E500 refusals of T-BLT-12 (two, for a chain call) and T-BLT-15 (two, for a nested option and an array of `T \| null`) are in the spec 008 trigger list | `done` | wf3-impl-T-BLT-33 | S |  | W34 | T-BLT-12, T-BLT-15, T-BLT-25 | D-03 | C03.40 | — |
| [T-BLT-34](epics/BLT/tasks/T-BLT-34-option-shapes-lean-rejects.md) | Valid TypeScript that translates but Lean rejects: `xs[i] ?? d` with `d: number \| undefined`, `reduce<number \| undefined>((a, x) => x ?? a, undefined)` (TSL-E512) and `xs.filter(x => x !== undefined)` (inferred type predicate) lower with the JavaScript semantics, with Node-vs-Lean rows; an optional chain over a literal `undefined`/`null` receiver (`(undefined as {n: number} \| undefined)?.n`) gets a typed `none`; and a new element-reading FACADE row cannot forget `elementResult` | `done` | wf5-impl-T-BLT-34 | M |  | W36 | T-BLT-15, T-BLT-31, T-BLT-32 | D-03 | C03.41, C03.42, C03.43 | — |
| [T-BLT-35](epics/BLT/tasks/T-BLT-35-typed-empty-array-local.md) | An empty array literal bound to a typed local is emitted as an untyped `[]`: Lean cannot elaborate `xs.length` on it | `done` | wf12-impl-T-BLT-35 | S |  | W41 | T-BLT-34, T-FLOW-25, T-FLOW-26, T-FLOW-27, T-OUT-14 | D-03 | C03.44 | — |
| [T-BLT-36](epics/BLT/tasks/T-BLT-36-set-from-an-array-of-a-literal-subtype.md) | Set.new:array accepts an array whose element type is a literal subtype with the same Lean carrier (new Set<string>(Lit[]), new Set<Lit>(readonly 'a'[]), new Set<Lit3>(Lit[])) | `done` | wf5-impl-T-BLT-36 | S |  | W35 | T-BLT-24, T-BLT-25, T-BLT-31 | D-03 | C03.45 | — |
| [T-BLT-37](epics/BLT/tasks/T-BLT-37-nullish-never-nullish-left.md) | `x ?? d` with a left operand that is never nullish (`x: number`, `d: number`) emits `Logic.nullish x …`, which has no `Nullish JsNum` instance: Lean rejects it | `done` | wf39-impl-T-BLT-37 | S |  | W46 | T-BLT-34, T-BLT-35, T-FLOW-31, T-FLOW-32, T-VAL-08, T-OUT-23, T-P5-10, T-P2-36, T-P6-08, T-P6-14, T-P0-36, T-P2-80, T-P2-81, T-P6-41 | D-03 | C03.46 | — |
| [T-BLT-EXIT](epics/BLT/tasks/T-BLT-EXIT-blt-exit.md) | Close BLT: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms | `done` | wf105-impl-T-BLT-EXIT | S |  | W47 | T-BLT-01, T-BLT-02, T-BLT-03, T-BLT-04, T-BLT-05, T-BLT-06, T-BLT-07, T-BLT-08, T-BLT-09, T-BLT-10, T-BLT-11, T-BLT-12, T-BLT-13, T-BLT-14, T-BLT-15, T-BLT-16, T-BLT-17, T-BLT-18, T-BLT-19, T-BLT-20, T-BLT-21, T-BLT-22, T-BLT-23, T-BLT-24, T-BLT-25, T-BLT-26, T-BLT-27, T-BLT-28, T-BLT-29, T-BLT-30, T-BLT-31, T-BLT-32, T-BLT-33, T-BLT-34, T-BLT-35, T-BLT-36, T-BLT-37, T-P6-18, T-P2-53, T-P0-27, T-P0-45, T-P5-09, T-P0-78, T-P6-17, T-P6-07, T-P6-03a, T-P6-32, T-P0-77 | D-03, D-09, D-10 | — | — |

### [VAL — Round-trip-safe tsl-value/0 codec](epics/VAL/README.md)

| ID | Task | Status | Owner | Size | Pri | Wave | Depends on | Decision | Findings | Fulfils |
|---|---|---|---|---|---|---|---|---|---|---|
| [T-VAL-01](epics/VAL/tasks/T-VAL-01-delete-drt-sentinel-workarounds.md) | Delete the DRT sentinel workarounds now that the wire is canonical | `done` | claude-impl-val01 | S | soundness | W2 | T-BUG-03, T-P4-07 | D-04, D-10 | C04.1 | — |
| [T-VAL-02](epics/VAL/tasks/T-VAL-02-one-string-strict-decoders.md) | One in-memory string, strict decoders and the wire laws, in TS and Lean | `done` | claude-impl-val02 | M | soundness | W3 | T-VAL-01, T-SRC-01, T-P4-07, T-PS-17 | D-04, D-10 | C04.4, C04.6 | — |
| [T-VAL-03](epics/VAL/tasks/T-VAL-03-value-codec.md) | ValueCodec: one owner of encodability, with exact encode, decode and inhabits through the declaration lens | `done` | claude-impl-val03 | M | soundness | W4 | T-VAL-02, T-SRC-01 | D-04, D-10 | C04.2, C04.7 | — |
| [T-VAL-04](epics/VAL/tasks/T-VAL-04-consumers-through-codec.md) | Every consumer encodes and decodes through ValueCodec; ValueTypeContext and the alias walks are deleted | `done` | claude-impl-val04 | L |  | W5 | T-VAL-03, T-BUG-01, T-PIPE-01, T-P4-07, T-PS-17 | D-04, D-09, D-10 | C04.2, C04.3 | — |
| [T-VAL-05](epics/VAL/tasks/T-VAL-05-lean-codecs-from-forms.md) | Lean codecs rendered from value forms; thrown values of every encodable type go through them | `done` | impl-VAL-05 | L |  | W11 | T-VAL-04, T-FLOW-05, T-RUN-01, T-P2-55 | D-04, D-10, D-11 | C04.2, C04.5, C04.6 | — |
| [T-VAL-06](epics/VAL/tasks/T-VAL-06-drt-generator-through-forms.md) | The DRT generator derives inputs through value forms; a declaration without a form is not run, with its oracle refusal text | `done` | impl-T-VAL-06 | M |  | W14 | T-VAL-05, T-CLAIM-04, T-P4-07 | D-04, D-10 | C04.2 | — |
| [T-VAL-07](epics/VAL/tasks/T-VAL-07-throw-values-admit-tuples.md) | throw-values: tuple throws are encoded and compared with Node, not refused (update the T-VAL-05 fixture and test after T-CHK-06) | `done` | impl-T-VAL-07 | S |  | W31 | T-VAL-05, T-CHK-06, T-PIPE-07 | D-04 | C04.8 | — |
| [T-VAL-08](epics/VAL/tasks/T-VAL-08-translator-alias-walks-through-lens.md) | The translator's alias-chain walks read declarations through the lens; the alias deletion check is restated as an allowlist | `done` | wf23-impl-T-VAL-08 | M |  | W43 | T-VAL-05, T-VAL-07, T-BLT-25, T-BLT-31, T-BLT-32, T-BLT-34, T-BLT-35, T-CHK-25, T-FLOW-24, T-FLOW-25, T-FLOW-26, T-FLOW-27, T-FLOW-28, T-OUT-14, T-OUT-23, T-P5-10, T-P2-36 | D-04, D-10 | C04.9 | — |
| [T-VAL-09](epics/VAL/tasks/T-VAL-09-deletion-grep-residues.md) | The D-04 deletion grep returns nothing: SENTINEL_SPELLINGS is renamed in tsir/value.ts and the 'retype' pattern no longer collides with the front's retyped | `done` | wf2-impl-T-VAL-09 | S |  | W32 | T-VAL-05, T-VAL-07 | D-04, D-09 | C04.10 | — |
| [T-VAL-EXIT](epics/VAL/tasks/T-VAL-EXIT-val-exit.md) | Close VAL: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms | `done` | wf31-impl-T-VAL-EXIT | S |  | W44 | T-VAL-01, T-VAL-02, T-VAL-03, T-VAL-04, T-VAL-05, T-VAL-06, T-VAL-07, T-VAL-08, T-VAL-09 | D-04, D-09, D-10 | — | — |

### [NAME — Lean spelling of a reference](epics/NAME/README.md)

| ID | Task | Status | Owner | Size | Pri | Wave | Depends on | Decision | Findings | Fulfils |
|---|---|---|---|---|---|---|---|---|---|---|
| [T-NAME-01](epics/NAME/tasks/T-NAME-01-lean-names.md) | LeanNames: one owner of every Lean spelling, no global root, and the id grammar in @ts-lean/tsir | `done` | claude-impl-name01 | L |  | W6 | T-REF-01, T-PIPE-02, T-P2-55, T-VAL-04 | D-05, D-10 | C05.1, C05.2, C05.3, C05.4, C05.5 | — |
| [T-NAME-EXIT](epics/NAME/tasks/T-NAME-EXIT-name-exit.md) | Close NAME: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms | `done` | claude-impl-nameexit | S |  | W7 | T-NAME-01 | D-05, D-10 | — | — |

### [RUN — One real-TS runner; replay on TS and the Lean oracle](epics/RUN/README.md)

| ID | Task | Status | Owner | Size | Pri | Wave | Depends on | Decision | Findings | Fulfils |
|---|---|---|---|---|---|---|---|---|---|---|
| [T-RUN-01](epics/RUN/tasks/T-RUN-01-one-total-runner.md) | One total TS runner (openTsRunner): every call resolves to an outcome; runTs and tslToJs are deleted | `done` | impl-RUN01 | L | soundness | W8 | T-BUG-01, T-VAL-04, T-OUT-01, T-P4-07, T-PS-17, T-FLOW-09 | D-06, D-10 | C06.1, C06.2 | — |
| [T-RUN-02](epics/RUN/tasks/T-RUN-02-replay-target-port.md) | smt's ReplayTarget port: smt no longer depends on drt, and the confirmation rules live on the port | `done` | impl-RUN02 | M | soundness | W10 | T-RUN-01, T-PIPE-04, T-PS-17 | D-06, D-10 | C06.4, C06.5 | — |
| [T-RUN-03](epics/RUN/tasks/T-RUN-03-replay-on-lean-oracle.md) | Replay on the real TS and the Lean oracle: the differential probe, --oracle and --lean-replay, and translation-divergence findings | `done` | impl-T-RUN-03 | L | soundness | W12 | T-RUN-02, T-RUN-08, T-PIPE-05, T-VAL-05, T-CLAIM-01, T-P4-07, T-PS-17 | D-06, D-08, D-10 | C06.3 | — |
| [T-RUN-04](epics/RUN/tasks/T-RUN-04-replay-project-and-bench.md) | Lean replay for --project and --bench through the pipeline's oracle build | `done` | impl-T-RUN-04 | M | soundness | W13 | T-RUN-03, T-PIPE-05 | D-06, D-07, D-10 | C06.3 | — |
| [T-RUN-05](epics/RUN/tasks/T-RUN-05-encoder-replay-contract.md) | One owner of the encoder–replay wire contract: __result and parameters are bound by id only | `done` | impl-T-RUN-05 | M |  | W18 | T-CLAIM-03, T-BLT-07, T-NAME-01, T-FLOW-01, T-PS-17, T-PS-18, T-PS-22, T-BLT-08 | D-06, D-10, D-03 | C06.6, C03.6 | — |
| [T-RUN-06](epics/RUN/tasks/T-RUN-06-drt-post-state-channel.md) | The DRT oracle protocol carries post-state: backward functions are run and compared on result and on every mutated argument, on both the return and the throw path | `done` | claude-impl-T-RUN-06 | L | soundness | W19 | T-OUT-03, T-CLAIM-04, T-RUN-04, T-VAL-06, T-P4-07, T-P2-55, T-CLAIM-05 | D-05, D-06, D-10 | C06.7 | — |
| [T-RUN-07](epics/RUN/tasks/T-RUN-07-regenerate-drt-mutation-report.md) | Regenerate the committed DRT mutation report once the corpus text is final (stale since T-OUT-01), and gate its staleness | `done` | wf117-impl-T-RUN-07 | S |  | W48 | T-P4-13, T-RUN-01, T-RUN-11, T-RUN-12, T-BLT-EXIT, T-FLOW-EXIT, T-OUT-EXIT, T-CHK-EXIT, T-VAL-EXIT, T-CLAIM-EXIT, T-NAME-EXIT, T-SRC-EXIT, T-REF-EXIT, T-BUG-EXIT, T-P4-28 | D-06 | C06.1 | — |
| [T-RUN-08](epics/RUN/tasks/T-RUN-08-no-owner-runner-fault.md) | Decide and implement what a runner fault with no owning call becomes (an unhandled rejection after a call returned must not turn the next call into `runner: died`) | `done` | impl-RUN08 | M |  | W9 | T-RUN-01 | D-06 | C06.8 | — |
| [T-RUN-09](epics/RUN/tasks/T-RUN-09-oracle-build-robustness.md) | The analyze oracle build is bounded, cleans its workspace on SIGINT/SIGTERM, and its argument-versus-refusal order and --root default are specified | `done` | impl-run09 | S |  | W28 | T-RUN-04, T-RUN-05, T-CLAIM-03, T-P3-13, T-PIPE-06, T-RUN-06, T-CLAIM-07, T-CHK-16 | D-06, D-07 | C06.9 | — |
| [T-RUN-10](epics/RUN/tasks/T-RUN-10-string-inputs-bounded-by-literals-not-depth.md) | A string parameter's length bound covers the literals the function compares it with, so a buggy function is never reported BOUNDED because its string literal is longer than --depth | `done` | wf-impl-T-RUN-10 | M | soundness | W32 | T-CHK-25, T-CLAIM-09, T-RUN-09 | D-06, D-08 | C06.10 | — |
| [T-RUN-11](epics/RUN/tasks/T-RUN-11-post-state-mutant-class.md) | The DRT harness mutation check seeds post-state bugs: a mutant class for a dropped write-back, a stale throw-path post-state, swapped post-states and a short post list, over the backward functions of the corpus or, until it has any, a synthetic backward program | `done` | claude-impl-T-RUN-11 | M |  | W22 | T-RUN-06, T-BLT-15 | D-06 | C06.11 | — |
| [T-RUN-12](epics/RUN/tasks/T-RUN-12-post-state-mutant-class-gaps.md) | Close the T-RUN-11 gaps in the post-state mutant class: a `post-long` mutant, a spawn test for `main()`'s `0 targets` exit (also under `--list`) and the `error` status of a non-compiling post mutant, the corpus path run for real, and the per-class synthetic fallback decided | `done` | claude-run12-implementer | M |  | W23 | T-RUN-11 | D-06 | C06.12 | — |
| [T-RUN-13](epics/RUN/tasks/T-RUN-13-drt-verify-bounded-builds.md) | The drt and verify commands bound their lake builds and clean up on SIGINT/SIGTERM like analyze does | `done` | wf2-impl-T-RUN-13 | S |  | W30 | T-RUN-09, T-CLAIM-09 | D-07 | C06.13 | — |
| [T-RUN-14](epics/RUN/tasks/T-RUN-14-lake-bound-over-settimeout-max.md) | A lake bound above setTimeout's maximum is refused or clamped, not turned into a 1 ms kill | `done` | wf3-impl-T-RUN-14 | S |  | W31 | T-RUN-13 | D-07 | C06.14 | — |
| [T-RUN-EXIT](epics/RUN/tasks/T-RUN-EXIT-run-exit.md) | Close RUN: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms | `done` | wf120-impl-T-RUN-EXIT | S |  | W49 | T-RUN-01, T-RUN-02, T-RUN-03, T-RUN-04, T-RUN-05, T-RUN-06, T-RUN-07, T-RUN-08, T-RUN-09, T-RUN-10, T-RUN-11, T-RUN-12, T-RUN-13, T-RUN-14, T-P4-07 | D-06, D-07, D-08, D-10 | — | — |

### [PIPE — CLI pipeline and Lean toolchain seam](epics/PIPE/README.md)

| ID | Task | Status | Owner | Size | Pri | Wave | Depends on | Decision | Findings | Fulfils |
|---|---|---|---|---|---|---|---|---|---|---|
| [T-PIPE-01](epics/PIPE/tasks/T-PIPE-01-lean-toolchain-module.md) | The Lean toolchain module in packages/cli/src/lean: one lake discovery, the LeanToolchain port and the toolchain version check | `done` | claude-impl-pipe01 | M | soundness | W0 | T-P4-07 | D-07, D-10, D-12 | C07.2, C07.10 | — |
| [T-PIPE-02](epics/PIPE/tasks/T-PIPE-02-audit-returns-data.md) | The Lean audit returns data: auditLibrary, readLakefile and introspect in the toolchain module; check-lean-axioms.mjs is a shell | `done` | claude-impl-pipe02 | L |  | W1 | T-PIPE-01 | D-07, D-10, D-12 | C07.3, C07.4, C08.2 | — |
| [T-PIPE-03](epics/PIPE/tasks/T-PIPE-03-lean-scenarios.md) | Recorded Lean scenarios behind the port, re-checked against the real toolchain by a gate | `done` | claude-impl-pipe03 | M |  | W2 | T-PIPE-02 | D-07, D-10, D-12 | C07.2 | — |
| [T-PIPE-04](epics/PIPE/tasks/T-PIPE-04-verify-pipeline.md) | One verify pipeline: type-valid extraction is the only extraction, and the corpus and project targets share every step | `done` | impl-T-PIPE-04 | L | soundness | W9 | T-PIPE-03, T-OUT-02, T-VAL-04, T-P2-55 | D-07, D-10, D-12 | C07.1, C07.5, C07.6, C07.8 | T-P2-58 |
| [T-PIPE-05](epics/PIPE/tasks/T-PIPE-05-drt-through-pipeline.md) | DRT through the pipeline: corpusFunctions and buildOracle move to pipeline/drt-corpus.ts, and drt tests stop importing cli | `done` | impl-T-PIPE-05 | S |  | W10 | T-PIPE-04, T-RUN-01 | D-07, D-10, D-12 | C07.7 | — |
| [T-PIPE-06](epics/PIPE/tasks/T-PIPE-06-converge-lean-consumers.md) | Every Lean consumer goes through the `cli/src/lean` leaf module; check step 82 enforces L1–L5 | `done` | impl-PIPE-06 | S |  | W26 | T-CLAIM-05, T-OUT-03, T-CHK-07, T-FLOW-07, T-RUN-04, T-P4-07, T-RUN-05, T-PIPE-09, T-CHK-13, T-VAL-06 | D-07, D-10, D-12 | C07.2 | — |
| [T-PIPE-07](epics/PIPE/tasks/T-PIPE-07-untyped-extraction-callers.md) | Type-valid extraction is the only extraction outside the front: scripts and package tests leave the untyped extractProgram, and a gate fails on a new caller | `done` | impl-PIPE-07 | L |  | W30 | T-OUT-11, T-OUT-13, T-CHK-12, T-CHK-27, T-PIPE-04, T-PIPE-06, T-TRK-03, T-TRK-06, T-OUT-05, T-FLOW-19, T-RUN-06, T-RUN-11, T-CHK-22, T-CHK-32, T-CHK-33, T-FLOW-18, T-OUT-15, T-CHK-14, T-CHK-16, T-OUT-17 | D-07, D-10, D-12 | C07.11 | — |
| [T-PIPE-08](epics/PIPE/tasks/T-PIPE-08-pin-verify-pipeline-mutation-survivors.md) | Pin the two verify-pipeline mutation survivors: absolute paths are made relative, and a failing second corpus build fails the step | `done` | impl-T-PIPE-08 | S |  | W10 | T-PIPE-04 | D-07 | C07.12 | — |
| [T-PIPE-09](epics/PIPE/tasks/T-PIPE-09-harden-drt-command-and-seam-tests.md) | Harden the tests T-PIPE-05 left with surviving mutations: the drt command's oracle-build exit code, the profile arithmetic, and seam rule (c); refresh two stale comments | `done` | impl-T-PIPE-09 | S |  | W11 | T-PIPE-05 | D-07, D-12 | C07.13 | — |
| [T-PIPE-10](epics/PIPE/tasks/T-PIPE-10-fs-free-golden-reader-in-tsir.md) | One golden reader: an fs-free TSIR golden decoder in @ts-lean/tsir replaces the translate tests' private copy and the duplicated goldenFileName | `done` | impl-T-PIPE-10 | S |  | W11 | T-PIPE-05 | D-07, D-12 | C07.14 | — |
| [T-PIPE-11](epics/PIPE/tasks/T-PIPE-11-scripts-through-the-lean-port.md) | Scripts and check steps that still spawn the resolved lake binary go through the LeanToolchain port; seam rule L1 covers scripts | `done` | wf120-impl-T-PIPE-11 | M |  | W49 | T-PIPE-06, T-RUN-07, T-P4-13, T-P4-28 | D-07, D-12 | C07.15 | — |
| [T-PIPE-12](epics/PIPE/tasks/T-PIPE-12-last-scripts-through-the-lean-port.md) | The last three scripts that run the resolved lake binary (run-check, tsl-census-e2e, dpg1-pack) go through the LeanToolchain port, and every L1 scan covers scripts | `done` | wf123-impl-T-PIPE-12 | S |  | W50 | T-PIPE-11 | D-07, D-12 | C07.16 | — |
| [T-PIPE-EXIT](epics/PIPE/tasks/T-PIPE-EXIT-pipe-exit.md) | Close PIPE: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms | `done` | wf126-impl-T-PIPE-EXIT | S |  | W51 | T-PIPE-01, T-PIPE-02, T-PIPE-03, T-PIPE-04, T-PIPE-05, T-PIPE-06, T-PIPE-07, T-PIPE-08, T-PIPE-09, T-PIPE-10, T-PIPE-11, T-PIPE-12 | D-07, D-10, D-12 | — | — |

### [CLAIM — One claim-level judgement](epics/CLAIM/README.md)

| ID | Task | Status | Owner | Size | Pri | Wave | Depends on | Decision | Findings | Fulfils |
|---|---|---|---|---|---|---|---|---|---|---|
| [T-CLAIM-01](epics/CLAIM/tasks/T-CLAIM-01-claims-module.md) | claims.ts: the one judgement from evidence to claim level, with moduleHash for freshness | `done` | claude-impl-claim01 | M | soundness | W2 | T-PIPE-02 | D-08, D-10 | C08.1, C08.7 | — |
| [T-CLAIM-02](epics/CLAIM/tasks/T-CLAIM-02-verify-reads-claims.md) | verify reads every level from claims; tsl-report/1 records module hashes; each register entry is ASSUMED | `done` | T-CLAIM-02-implementer | M | soundness | W12 | T-CLAIM-01, T-PIPE-04, T-P2-55, T-VAL-05 | D-08, D-10, D-11 | C08.1, C08.2, C08.5, C08.7 | — |
| [T-CLAIM-03](epics/CLAIM/tasks/T-CLAIM-03-analyze-reads-claims.md) | analyze and smt report raw facts; claims judges BOUNDED and REFUTED; the SMT ladder has one owner | `done` | impl-T-CLAIM-03 | M | soundness | W14 | T-CLAIM-01, T-CLAIM-06, T-RUN-04, T-PS-17 | D-08, D-10 | C08.3, C08.7 | — |
| [T-CLAIM-04](epics/CLAIM/tasks/T-CLAIM-04-drt-report-hashes.md) | DRT reports record module hashes, and TESTED(K, seed) is defined as agreeing cases | `done` | implementer-claim04 | S |  | W13 | T-CLAIM-01, T-RUN-03, T-PIPE-05, T-P4-07 | D-08, D-10 | C08.4, C08.7 | — |
| [T-CLAIM-05](epics/CLAIM/tasks/T-CLAIM-05-report-command.md) | ts-lean report: the combined per-property claims report and its gate (TSL-S8) | `done` | impl-T-CLAIM-05 | M | soundness | W15 | T-CLAIM-02, T-CLAIM-03, T-CLAIM-04, T-CLAIM-06, T-OUT-02 | D-08, D-10 | C08.8, C08.4, C08.5, C08.6, C08.7, C08.9 | T-PS-07 |
| [T-CLAIM-06](epics/CLAIM/tasks/T-CLAIM-06-rejudge-declaration-theorems-and-summary.md) | claimInvariants re-judges every per-declaration theorem status and recomputes the tsl-report/1 summary counts from the recorded evidence | `done` | implementer-T-CLAIM-06 | S | soundness | W13 | T-CLAIM-02 | D-08 | C08.1 | — |
| [T-CLAIM-07](epics/CLAIM/tasks/T-CLAIM-07-exact-evidence-read-or-deleted.md) | Give QueryEvidence.exact a meaning in judgeSpec, or delete the dead field with a rationale | `done` | claude-claim07-implementer | S | soundness | W17 | T-CLAIM-06, T-BLT-19 | D-08, D-11 | C08.12 | — |
| [T-CLAIM-08](epics/CLAIM/tasks/T-CLAIM-08-wide-deps-default-stack-test.md) | Pin theoremBoundaries against a spread of a 300,000-element deps list with a default-stack child test | `done` | impl-T-CLAIM-08 | S |  | W14 | T-CLAIM-06 | D-08, D-11 | C08.10 | — |
| [T-CLAIM-09](epics/CLAIM/tasks/T-CLAIM-09-bench-entries-carry-module-and-fn.md) | Name every analyze bench entry (module and function) so the combined report and claimInvariants can address it, or record that bench stays outside the report | `done` | impl-claim09 | M |  | W29 | T-CLAIM-07, T-CLAIM-08, T-RUN-05, T-RUN-09, T-TRK-19, T-TRK-25, T-TRK-34, T-CHK-16, T-P3-13 | D-08, D-11 | C08.11, C08.14 | — |
| [T-CLAIM-10](epics/CLAIM/tasks/T-CLAIM-10-corpus-spec-properties-bounded-refuted.md) | Add a corpus module with real //@ requires/ensures (one BOUNDED, one REFUTED by a real counterexample) so the combined report, analyze, DRT and gate 90 exercise both end to end | `done` | wf3-impl-T-CLAIM-10 | M | soundness | W31 | T-CLAIM-07, T-CLAIM-08, T-CLAIM-09, T-RUN-05, T-RUN-06, T-RUN-09, T-SRC-04, T-CHK-14, T-TRK-34, T-RUN-13 | D-08, D-11 | C08.13 | — |
| [T-CLAIM-EXIT](epics/CLAIM/tasks/T-CLAIM-EXIT-claim-exit.md) | Close CLAIM: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms | `done` | wf4-impl-T-CLAIM-EXIT | S |  | W32 | T-CLAIM-01, T-CLAIM-02, T-CLAIM-03, T-CLAIM-04, T-CLAIM-05, T-CLAIM-06, T-CLAIM-07, T-CLAIM-08, T-CLAIM-09, T-CLAIM-10 | D-08, D-10 | — | — |

### [CHK — The checker adapter](epics/CHK/README.md)

| ID | Task | Status | Owner | Size | Pri | Wave | Depends on | Decision | Findings | Fulfils |
|---|---|---|---|---|---|---|---|---|---|---|
| [T-CHK-01](epics/CHK/tasks/T-CHK-01-checker-adapter.md) | The checker adapter: branded handles and the full named-query surface; small users migrated; hygiene ratchet | `done` | claude-impl-chk01 | M |  | W3 | T-FLOW-01, T-P2-56 | D-09, D-10 | C09.1 | — |
| [T-CHK-02](epics/CHK/tasks/T-CHK-02-detached-type-mapping.md) | Detached type mapping owned by types.ts; withScratch is deleted | `done` | claude-impl-chk02 | M |  | W4 | T-CHK-01, T-SRC-02, T-P2-56, T-PS-18, T-PS-22 | D-09, D-10 | C09.3 | — |
| [T-CHK-03](epics/CHK/tasks/T-CHK-03-type-mapper-through-adapter.md) | The type mapper through the adapter, with flags decoded by enum | `done` | claude-impl-chk03 | M |  | W5 | T-CHK-02 | D-09, D-10 | C09.1, C09.2, C09.5 | — |
| [T-CHK-04](epics/CHK/tasks/T-CHK-04-lowering-through-adapter.md) | Lowering and call-flows through the adapter; call-flows tested through its own interface | `done` | claude-impl-chk04 | L |  | W6 | T-CHK-03, T-BUG-05 | D-09, D-10 | C09.1, C09.2, C09.4, C09.5 | — |
| [T-CHK-05](epics/CHK/tasks/T-CHK-05-effect-adapter-and-mono.md) | The Effect library adapter and mono through the checker adapter | `done` | impl-chk05 | M |  | W7 | T-CHK-04 | D-09, D-10 | C09.1 | — |
| [T-CHK-06](epics/CHK/tasks/T-CHK-06-admit-fixed-tuples.md) | Admit fixed tuples: optional, rest and variadic members refused by kind, and every tuple the translator now sees modelled or refused | `done` | impl-T-CHK-06 | L | soundness | W13 | T-CHK-03, T-BLT-06, T-VAL-05, T-FLOW-05, T-P2-55 | D-09, D-10, D-11 | C09.2 | T-P0-67 |
| [T-CHK-07](epics/CHK/tasks/T-CHK-07-close-the-seam.md) | Close the seam: checker types stop being exported, the ratchet goes, a hygiene self-test, census wall time within 10 % | `done` | claude-impl-CHK07 | S |  | W8 | T-CHK-05, T-P2-56 | D-09, D-10 | C09.1 | — |
| [T-CHK-08](epics/CHK/tasks/T-CHK-08-externals-record-parameters.md) | Externals record their checker-resolved parameter types, or the empty params are made normative | `done` | impl-CHK-08 | S |  | W10 | T-CHK-04, T-BLT-03 | D-09, D-10 | C09.6 | — |
| [T-CHK-09](epics/CHK/tasks/T-CHK-09-refuse-await-using-in-bodies.md) | Refuse `await using` inside a function body instead of lowering it as `const` | `done` | claude-impl-chk09 | S | soundness | W4 | T-CHK-01 | D-09, D-10 | C09.7 | — |
| [T-CHK-10](epics/CHK/tasks/T-CHK-10-for-of-head-binding-kinds.md) | Decode the binding kind of a `for…of` head: `var` is TSL-E231, a mutable `let` head is modelled or refused | `done` | claude-impl-chk10 | S | soundness | W5 | T-CHK-09 | D-09 | C09.8 | — |
| [T-CHK-11](epics/CHK/tasks/T-CHK-11-record-identity-by-structure.md) | Key anonymous record identity by the full structural type, so same-named fields with different types are never merged | `done` | impl-T-CHK-11 | M | soundness | W16 | T-CHK-06, T-CHK-19, T-FLOW-11 | D-09 | C09.9, C09.18 | — |
| [T-CHK-12](epics/CHK/tasks/T-CHK-12-project-outside-repo-root.md) | A project that includes or imports a file outside the repository root is refused with a located loader code instead of throwing an internal error; sweep the project and span loading throws | `done` | impl-T-CHK-12 | S |  | W19 | T-CHK-07, T-FLOW-05, T-OUT-03, T-VAL-05, T-BLT-08, T-CHK-06 | D-09 | C09.10 | — |
| [T-CHK-13](epics/CHK/tasks/T-CHK-13-panic-sweep-hardening.md) | Panic-sweep hardening: name the 7 survivors of the bounded sweep, disprove or fix the 17 argued survivors, gate the exhaustive run | `done` | claude-impl-chk13 | M |  | W25 | T-CHK-20, T-CHK-04, T-FLOW-08, T-FLOW-11, T-FLOW-13, T-FLOW-17, T-BLT-03, T-BLT-05, T-BLT-06, T-BLT-07, T-BLT-08, T-CHK-06, T-CHK-11, T-CHK-17, T-CHK-21, T-CHK-24, T-CHK-35 | D-09 | C09.11, C09.37 | — |
| [T-CHK-14](epics/CHK/tasks/T-CHK-14-type-parameter-defaults.md) | Read a type parameter's default through the checker adapter (TS7 names it defaultType): a defaulted generic is monomorphized with its default instead of always refusing TSL-E122 | `done` | impl-chk14 | M | soundness | W28 | T-CHK-05, T-CHK-07, T-CHK-13, T-SRC-04, T-OUT-15 | D-09, D-11 | C09.12 | — |
| [T-CHK-15](epics/CHK/tasks/T-CHK-15-hygiene-seam-hardening.md) | Harden the hygiene seam: close the planted-case gaps (non-src test seam, look-alike adapter file, optional brand) and the pre-existing evasions (dynamic imports, any-views, withApi raw checker, computed seam access, module augmentation); the self-test reads the script's real rule list | `done` | impl-chk15 | M |  | W29 | T-CHK-07, T-CHK-12, T-CHK-13, T-CHK-14, T-FLOW-08, T-CHK-16 | D-09 | C09.13 | — |
| [T-CHK-16](epics/CHK/tasks/T-CHK-16-scale-and-shape-never-crash.md) | The front and the flow walk never crash on a large or deeply shaped module: a size and shape sweep must give a result or a located refusal, never a stack overflow or an internal error | `done` | impl-chk16 | M | soundness | W27 | T-FLOW-05, T-FLOW-17, T-FLOW-18, T-PIPE-04 | D-09 | C09.22, C09.14, C09.47 | — |
| [T-CHK-17](epics/CHK/tasks/T-CHK-17-externals-params-fixtures.md) | Pin the recorded external parameters on the shapes the source fixture cannot reach: fixed-then-rest, tuple rest, `this`, destructured and default parameters | `done` | implementer-T-CHK-17 | S |  | W11 | T-CHK-08 | D-09 | C09.15 | — |
| [T-CHK-18](epics/CHK/tasks/T-CHK-18-external-rest-shapes.md) | Record external rest parameters exactly: empty tuple rest, union-of-tuples rest, variadic-generic rest, and a path-independent destructured-parameter id | `done` | impl-T-CHK-18 | S |  | W12 | T-CHK-17 | D-09 | C09.15 | — |
| [T-CHK-19](epics/CHK/tasks/T-CHK-19-external-rest-exactness.md) | Record external rest parameters exactly or refuse by kind: tuple-intersection, readonly and branded rests; a discriminating union-of-tuples case; one answer for an id listed with different params | `done` | impl-T-CHK-19 | M | soundness | W14 | T-CHK-18, T-P0-67, T-CHK-06 | D-09 | C09.16, C09.17 | — |
| [T-CHK-20](epics/CHK/tasks/T-CHK-20-empty-tuple-literal-never-loses-the-program.md) | An empty tuple type `[]` or literal never loses the program: contain the trust scan's type query and refuse the one declaration by kind | `done` | impl-T-CHK-20 | S | soundness | W14 | T-CHK-06 | D-09 | C09.19 | — |
| [T-CHK-21](epics/CHK/tasks/T-CHK-21-array-rest-parameters-consistent-with-call-sites.md) | Array-typed rest parameters (`...xs: number[]`): the extracted function, its call sites and the DRT call agree, or the declaration is refused | `done` | impl-T-CHK-21 | S | soundness | W14 | T-CHK-06 | D-09 | C09.20 | — |
| [T-CHK-22](epics/CHK/tasks/T-CHK-22-default-only-switch-never-dangles.md) | A `switch` with only a default arm emits well-formed Lean (no dangling `else`), whether or not the TSIR is synthetic | `done` | impl-T-CHK-22 | S |  | W22 | T-CHK-06, T-BLT-08, T-BLT-15, T-OUT-03 | D-05 | C09.21 | — |
| [T-CHK-23](epics/CHK/tasks/T-CHK-23-trust-scan-survivor-tests.md) | Pin the trust scan's unknown-node behaviour: an any below a panicked node is recorded; the outcome-holder refusal is reached or removed | `done` | impl-T-CHK-23 | S |  | W31 | T-CHK-20, T-CHK-12, T-PIPE-07, T-OUT-05, T-FLOW-11, T-CHK-16 | D-09 | C09.23 | — |
| [T-CHK-24](epics/CHK/tasks/T-CHK-24-refuse-rest-function-types.md) | A function type with a rest parameter is refused by kind in the type mapper, not mapped to a one-list function type | `done` | impl-T-CHK-24 | S | soundness | W17 | T-CHK-21, T-CHK-06, T-CHK-11 | D-09 | C09.25 | — |
| [T-CHK-25](epics/CHK/tasks/T-CHK-25-rest-parameter-support.md) | Real rest-parameter support: a TSIR rest flag, packing at call sites, spreading in the DRT call, Lean emission, and the TSL-E230 refusals lifted | `done` | impl-chk25 | L |  | W31 | T-FLOW-21, T-CHK-24, T-CHK-21, T-FLOW-22, T-BLT-06, T-BLT-07, T-FLOW-17, T-CHK-13, T-OUT-05, T-FLOW-18, T-BLT-19, T-VAL-06, T-RUN-03, T-RUN-05, T-RUN-06, T-CLAIM-04, T-CHK-14, T-CHK-16, T-OUT-16, T-P3-13 | D-09 | C09.24 | — |
| [T-CHK-26](epics/CHK/tasks/T-CHK-26-refused-enum-refuses-by-kind.md) | A refused non-string enum refuses by kind in the type mapper, even when the enum is declared in the project | `done` | wf-impl-T-CHK-26 | S |  | W32 | T-CHK-11, T-CHK-13, T-CHK-24, T-CHK-25 | D-09 | C09.26 | — |
| [T-CHK-27](epics/CHK/tasks/T-CHK-27-tuples-test-pins-rest-call-code.md) | Repair the translate tuples test that still pins TSL-E217 for a call of a rest signature (main is red) | `done` | impl-T-CHK-27 | S | soundness | W15 | T-CHK-21 | D-09 | C09.27 | — |
| [T-CHK-28](epics/CHK/tasks/T-CHK-28-spec-011-services-record-name.md) | Spec 011 names the synthesized services record Services<Keys>-<12 hex>, as T-CHK-11 made it | `done` | wf7-impl-T-CHK-28 | S |  | W17 | T-CHK-11, T-P5-05 | D-09 | C09.28 | — |
| [T-CHK-29](epics/CHK/tasks/T-CHK-29-refuse-callable-object-types.md) | A named interface or object type with a call or construct signature is refused by kind, never mapped to an empty record that drops the signature | `done` | wf3-impl-T-CHK-29 | S | soundness | W33 | T-CHK-24, T-CHK-13, T-CHK-25, T-CHK-26 | D-09 | C09.29 | — |
| [T-CHK-30](epics/CHK/tasks/T-CHK-30-refuse-overloaded-function-types.md) | A type with more than one call signature (an overload set) is refused by kind in the type mapper, so a later rest overload is never hidden | `done` | wf4-impl-T-CHK-30 | S | soundness | W34 | T-CHK-29, T-CHK-24, T-CHK-13, T-CHK-25, T-CHK-26 | D-09 | C09.30 | — |
| [T-CHK-31](epics/CHK/tasks/T-CHK-31-switch-scrutinee-evaluated-once.md) | A `switch` with case arms evaluates its scrutinee once, exactly as JavaScript does, and compares the bound value | `done` | claude-chk31-implementer | S |  | W23 | T-CHK-22 | D-05 | C09.31 | — |
| [T-CHK-32](epics/CHK/tasks/T-CHK-32-default-in-the-middle-falls-through.md) | A `default` that is not the last clause and can fall through into the next case is refused (TSL-E235), never silently cut off | `done` | claude-chk32-implementer | S | soundness | W23 | T-CHK-22 | D-05 | C09.32 | — |
| [T-CHK-33](epics/CHK/tasks/T-CHK-33-negative-integer-case-label.md) | A negative integer `case` label (`case -1:`) is accepted as the label -1, not refused as a non-literal | `done` | claude-chk33-implementer | S |  | W24 | T-CHK-32 | D-05 | C09.33 | — |
| [T-CHK-34](epics/CHK/tasks/T-CHK-34-clause-that-cannot-complete-is-not-a-fallthrough.md) | A switch clause whose every path leaves (a `try` that returns in both arms, a nested `switch` whose clauses all jump) is not refused as a fall-through | `done` | claude-chk34-implementer | S |  | W25 | T-CHK-33 | D-05 | C09.34 | — |
| [T-CHK-35](epics/CHK/tasks/T-CHK-35-numeric-literal-past-double-range.md) | A numeric literal past the double range (`1e999`) is lowered or refused by name, not a checker panic (TSL-E241) | `done` | claude-chk35-implementer | S |  | W0 | — | D-09 | C09.35 | — |
| [T-CHK-36](epics/CHK/tasks/T-CHK-36-try-leaving-only-by-loop-jump-does-not-elaborate.md) | A `try` that leaves only by `break`/`continue` of a loop is emitted as Lean that does not elaborate (`Loop.Ctl` metavariable) | `done` | impl-chk36 | S |  | W26 | T-CHK-34 | D-05 | C09.36 | — |
| [T-CHK-37](epics/CHK/tasks/T-CHK-37-sibling-declarator-is-not-collateral.md) | A refused or panicked declarator never takes its sibling declarators of the same statement with it (lowering and trust scan) | `done` | wf4-impl-T-CHK-37 | S |  | W33 | T-CHK-35, T-CHK-25, T-CHK-23, T-OUT-09 | D-09 | C09.38 | — |
| [T-CHK-38](epics/CHK/tasks/T-CHK-38-service-port-infinite-literal-is-refused-by-name.md) | A service port typed by an infinite literal is refused TSL-E218 by name; it does not end the extraction of the project | `done` | wf8-impl-T-CHK-38 | S |  | W35 | T-CHK-13, T-CHK-25, T-CHK-26, T-CHK-28, T-CHK-29, T-CHK-30, T-CHK-35 | D-09 | C09.39 | — |
| [T-CHK-39](epics/CHK/tasks/T-CHK-39-e218-guard-is-exact-ordered-and-worded.md) | TSL-E218 refuses only a declaration the checker cannot answer for: not a literal key type it can read, and not in front of an older refusal cause | `done` | wf8-impl-T-CHK-39 | M |  | W36 | T-CHK-35, T-CHK-38, T-CHK-37, T-CHK-13, T-CHK-26, T-CHK-29, T-CHK-30, T-P5-05 | D-09 | C09.40, C09.41, C09.42 | — |
| [T-CHK-40](epics/CHK/tasks/T-CHK-40-relation-reads-pinned-by-the-sweep.md) | The relation walk's own contained reads (call-flows.ts holdsNoRecord, the argument split) survive the all-reads panic sweep: a fixture or a proof for each | `done` | wf3-impl-T-CHK-40 | S |  | W33 | T-CHK-13, T-CHK-14, T-FLOW-22, T-CHK-43 | D-09 | C09.43 | — |
| [T-CHK-41](epics/CHK/tasks/T-CHK-41-trust-scan-catches-the-panic-not-everything.md) | scanAnyTypedValues contains a contained checker panic, not every error: a defect of the scan is thrown | `done` | wf5-impl-T-CHK-41 | S |  | W34 | T-CHK-13, T-CHK-23, T-CHK-37 | D-09 | C09.44 | — |
| [T-CHK-42](epics/CHK/tasks/T-CHK-42-field-callee-call.md) | Calling a function-typed record field directly (`h.run(n)`, `BOX.run(n)`) is refused TSL-E213 (callee does not resolve) although `const run = h.run; run(n)` extracts | `done` | wf6-impl-T-CHK-42 | S |  | W36 | T-CHK-41, T-FLOW-23, T-BLT-24, T-BLT-31, T-BLT-36 | D-09 | C09.45 | — |
| [T-CHK-43](epics/CHK/tasks/T-CHK-43-mono-inference-agrees-with-typescript.md) | Monomorphization inference differs from TypeScript's in three places (a union argument binds nothing, `T \| undefined` binds the whole union, an inferred literal stays a literal) | `done` | wf2-impl-T-CHK-43 | M |  | W32 | T-CHK-14, T-CHK-25 | D-09 | C09.46 | — |
| [T-CHK-45](epics/CHK/tasks/T-CHK-45-lowering-linear-in-declarations.md) | Lowering is linear in the number of declarations of a module: containFailure's whole-mapper checkpoint becomes a journal | `done` | wf12-impl-T-CHK-45 | M |  | W37 | T-CHK-14, T-CHK-16, T-CHK-25, T-CHK-26, T-CHK-29, T-CHK-30, T-CHK-37, T-CHK-38, T-CHK-39, T-CHK-42, T-OUT-16, T-BLT-24, T-BLT-31, T-FLOW-23, T-P5-05, T-P0-53 | D-09 | C09.48 | — |
| [T-CHK-46](epics/CHK/tasks/T-CHK-46-overloaded-function-declaration-one-row.md) | An overloaded function declaration yields one declaration row, not one per signature: verify no longer dies with a duplicate declaration id | `done` | wf14-impl-T-CHK-46 | M |  | W38 | T-CHK-30, T-CHK-37, T-CHK-39, T-CHK-45, T-P5-05 | D-09 | C09.49 | — |
| [T-CHK-47](epics/CHK/tasks/T-CHK-47-census-survivors-get-a-fixture-or-a-proof.md) | The 64 census survivors of call-flows.ts, expr.ts, module.ts and types.ts that no table covers: a fixture or a proof for each | `done` | wf13-impl-T-CHK-47 | L |  | W38 | T-CHK-40, T-FLOW-29, T-P5-05 | D-09 | C09.50 | — |
| [T-CHK-48](epics/CHK/tasks/T-CHK-48-mono-and-lowering-catch-the-panic-not-everything.md) | The four catch-alls around checker reads in mono.ts and lower/module.ts catch the contained panic, not every error: a defect is thrown | `done` | wf17-impl-T-CHK-48 | S |  | W35 | T-CHK-13, T-CHK-41 | D-09 | C09.51 | — |
| [T-CHK-EXIT](epics/CHK/tasks/T-CHK-EXIT-chk-exit.md) | Close CHK: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms | `done` | wf16-impl-T-CHK-EXIT | S |  | W39 | T-CHK-01, T-CHK-02, T-CHK-03, T-CHK-04, T-CHK-05, T-CHK-06, T-CHK-07, T-CHK-08, T-CHK-09, T-CHK-10, T-CHK-11, T-CHK-12, T-CHK-13, T-CHK-14, T-CHK-15, T-CHK-16, T-CHK-17, T-CHK-18, T-CHK-19, T-CHK-20, T-CHK-21, T-CHK-22, T-CHK-23, T-CHK-24, T-CHK-25, T-CHK-26, T-CHK-27, T-CHK-28, T-CHK-29, T-CHK-30, T-CHK-31, T-CHK-32, T-CHK-33, T-CHK-34, T-CHK-35, T-CHK-36, T-CHK-37, T-CHK-38, T-CHK-39, T-CHK-40, T-CHK-41, T-CHK-42, T-CHK-43, T-CHK-45, T-CHK-46, T-CHK-47, T-CHK-48 | D-09, D-10 | — | — |

### [OUT — Per-declaration translator outcomes](epics/OUT/README.md)

| ID | Task | Status | Owner | Size | Pri | Wave | Depends on | Decision | Findings | Fulfils |
|---|---|---|---|---|---|---|---|---|---|---|
| [T-OUT-01](epics/OUT/tasks/T-OUT-01-translate-outcomes.md) | translate(): one interface returning per-declaration outcomes; DeclarationScope replaces EmitContext | `done` | claude-impl-out01 | L |  | W7 | T-NAME-01, T-FLOW-01, T-P2-55, T-P2-56, T-FLOW-04 | D-05, D-10 | C10.1, C10.3, C10.4, C10.5, C02.5 | — |
| [T-OUT-02](epics/OUT/tasks/T-OUT-02-consumers-read-outcomes.md) | Consumers read outcomes: source maps, corpus, drt, verify and scripts stop re-parsing Lean or deep-importing the translator | `done` | impl-OUT02 | M |  | W8 | T-OUT-01, T-VAL-04, T-P2-55 | D-05, D-10 | C10.1, C10.2, C10.6, C05.3 | — |
| [T-OUT-03](epics/OUT/tasks/T-OUT-03-backward-mode.md) | Backward functions as a mode of the main emitter; the dormant backward.ts is deleted | `done` | impl-T-OUT-03 | L |  | W18 | T-OUT-01, T-BLT-08, T-P2-55 | D-05, D-10 | C05.6 | — |
| [T-OUT-04](epics/OUT/tasks/T-OUT-04-spec-008-linking-producers.md) | Spec 008: name the real producers of TSL-E507 and TSL-E511 (the program reference graph), not the deleted per-module closure | `done` | claude-impl-out04 | S |  | W8 | T-OUT-01 | D-05 | C10.3 | — |
| [T-OUT-05](epics/OUT/tasks/T-OUT-05-id-grammar-in-front-and-externals.md) | The last hand parses of a TSIR id (front end, externals) read idModule and idName | `done` | impl-T-OUT-05 | S |  | W16 | T-NAME-01, T-FLOW-08, T-FLOW-11, T-CHK-05, T-CHK-07, T-CHK-08, T-CHK-20, T-CHK-21 | D-05, D-10 | C05.3 | — |
| [T-OUT-06](epics/OUT/tasks/T-OUT-06-delete-dead-translator-modules.md) | Decide and delete the translator code that has no production caller after OUT-01: guard.ts, the extern-template renderers (explicit decision), load.ts | `done` | implementer-T-OUT-06 | S |  | W17 | T-OUT-01, T-OUT-05, T-P2-57 | D-05 | C10.1 | — |
| [T-OUT-07](epics/OUT/tasks/T-OUT-07-delete-assemble-wrapper.md) | Delete translation.ts's transitional assemble() wrapper and module blocks (no caller after OUT-02) | `done` | impl-T-OUT-07 | S |  | W20 | T-OUT-02, T-OUT-03, T-FLOW-05, T-FLOW-06, T-VAL-05, T-RUN-06 | D-05 | C10.1 | — |
| [T-OUT-08](epics/OUT/tasks/T-OUT-08-emission-never-throws.md) | translate() never throws an emitExpr invariant on valid TypeScript: a spread merge with an optional source lowers correctly, and the emission-throw sweep pins the class | `done` | impl-T-OUT-08 | M | soundness | W22 | T-FLOW-05, T-FLOW-06, T-VAL-05, T-OUT-03, T-BLT-15 | D-05 | C10.7 | — |
| [T-OUT-09](epics/OUT/tasks/T-OUT-09-receiver-mutation-reads-idname.md) | receiver-mutation.ts names a local through idName (the numbered-local message defect), and the T-OUT exit greps cover .indexOf(":") parses | `done` | wf3-impl-T-OUT-09 | S |  | W32 | T-OUT-05, T-BLT-08, T-BLT-11, T-BLT-29, T-SRC-04, T-PIPE-07, T-CHK-23, T-CHK-16, T-CHK-25 | D-05, D-10 | C05.3 | — |
| [T-OUT-10](epics/OUT/tasks/T-OUT-10-smt-symbol-vs-tsir-id-review.md) | Verify that smt/names.ts decodeSymbol can never confuse a TSIR id with an SMT symbol (round-trip property test, fix if not) | `done` | impl-T-OUT-10 | S | soundness | W19 | T-OUT-05, T-RUN-05 | D-05, D-10 | C05.3 | — |
| [T-OUT-11](epics/OUT/tasks/T-OUT-11-record-fn-field-error-type.md) | A function that calls a record field of function type is emitted generic in `ε` while the field's Lean type is `JsResult TslValue _`: Lean rejects it (`Type mismatch`), translation reports 0 refused | `done` | impl-T-OUT-11 | S |  | W25 | T-FLOW-17 | D-05 | C10.8 | — |
| [T-OUT-12](epics/OUT/tasks/T-OUT-12-multi-line-constant-line-sites.md) | A module constant whose initialiser needs a `do` block shifts the `leanLine` of every later declaration: the outcomes and the source map point into the constant's body | `done` | claude-out12-implementer | S |  | W25 | T-FLOW-17 | D-05 | C10.9 | — |
| [T-OUT-13](epics/OUT/tasks/T-OUT-13-constant-before-function-value.md) | A module constant that names a module function as a value (`const HANDLER = ENABLED ? dbl : undefined`) is emitted before the function: Lean `Unknown identifier`, translation reports 0 refused | `done` | impl-out13 | S |  | W26 | T-FLOW-17, T-OUT-11, T-OUT-12 | D-05 | C10.10 | — |
| [T-OUT-14](epics/OUT/tasks/T-OUT-14-constant-record-lambda-field.md) | A record literal whose block-bodied lambda field is followed by another field does not parse in Lean when it is a module constant, a call or method-call argument, an array element, a nested field, a conditional arm or an assigned value (`unexpected identifier; expected '}'`): translation reports 0 refused | `done` | wf8-impl-T-OUT-14 | S |  | W40 | T-OUT-11, T-BLT-25, T-BLT-31, T-BLT-32, T-BLT-34, T-CHK-25, T-FLOW-25, T-FLOW-26, T-FLOW-27 | D-05 | C10.11 | — |
| [T-OUT-15](epics/OUT/tasks/T-OUT-15-constant-calls-function.md) | A module constant whose initialiser calls a module function (`export const CALLED: number = dbl(21)`) is refused TSL-E502 as "fallible" although the call is total and pure | `done` | impl-out15 | S |  | W27 | T-OUT-13, T-FLOW-18 | D-05 | C10.12 | — |
| [T-OUT-16](epics/OUT/tasks/T-OUT-16-hoisted-function-below-constant.md) | A constant that calls a hoisted `function` declared below it is refused although JavaScript runs it | `done` | impl-out16 | M |  | W30 | T-OUT-15, T-OUT-17, T-OUT-18, T-CHK-14, T-CHK-16, T-CHK-15, T-P3-13 | D-05, D-11 | C10.13 | — |
| [T-OUT-17](epics/OUT/tasks/T-OUT-17-constant-model-failure-located.md) | A total-looking callee that fails in the model (unsafe integer, non-integral) is a Lean elaboration error at the constant, not a located refusal | `done` | impl-out17 | S |  | W29 | T-OUT-15, T-OUT-18 | D-05 | C10.14 | — |
| [T-OUT-18](epics/OUT/tasks/T-OUT-18-constant-reads-later-constant.md) | A module constant that reads a constant declared after it (`export const C = LATER; export const LATER = 5`) is emitted although Node throws a ReferenceError at module load | `done` | impl-out18 | S | soundness | W28 | T-OUT-15 | D-05 | C10.15 | — |
| [T-OUT-19](epics/OUT/tasks/T-OUT-19-constant-calls-library-using-function.md) | A constant that calls a module function using a library call (`Math.floor`, `reduce`, `filter`, `some`, `sort`) is refused as a "library effect" although the call is total and pure | `done` | wf2-impl-T-OUT-19 | S |  | W32 | T-OUT-15, T-OUT-16, T-OUT-17, T-OUT-18, T-OUT-20 | D-05 | C10.16 | — |
| [T-OUT-20](epics/OUT/tasks/T-OUT-20-constant-reads-later-const-function.md) | A constant that reads a function declared with `const` after it (`export const H = laterArrow; export const laterArrow = (x) => x + 1`) is emitted although Node throws a ReferenceError at module load | `done` | impl-T-OUT-20 | S | soundness | W31 | T-OUT-16, T-OUT-18, T-PIPE-07 | D-05 | C10.17 | — |
| [T-OUT-21](epics/OUT/tasks/T-OUT-21-long-function-body-recursion-depth.md) | A function with about a hundred sequential statements fails to elaborate in Lean (maximum recursion depth at its own def) | `done` | wf3-impl-T-OUT-21 | M |  | W33 | T-OUT-17, T-OUT-16, T-OUT-19, T-OUT-20 | D-05 | C10.18 | — |
| [T-OUT-22](epics/OUT/tasks/T-OUT-22-translate-linear-in-locals-and-declarations.md) | translate() is linear in the locals of a function and in the declarations of a module (name binding and reserved-name sets stop copying) | `done` | wf4-impl-T-OUT-22 | M |  | W34 | T-OUT-21 | D-05 | C10.19 | — |
| [T-OUT-23](epics/OUT/tasks/T-OUT-23-deep-expression-chain-recursion-depth.md) | A long else-if ladder or \|\| chain fails to elaborate in Lean (maximum recursion depth) instead of being restructured or refused | `done` | wf16-impl-T-OUT-23 | M |  | W42 | T-P2-33, T-P2-42, T-OUT-21, T-OUT-22, T-OUT-14, T-BLT-25, T-BLT-31, T-BLT-32, T-BLT-34, T-BLT-35, T-CHK-25, T-FLOW-25, T-FLOW-26, T-FLOW-27, T-P5-10 | D-05 | C10.20 | — |
| [T-OUT-24](epics/OUT/tasks/T-OUT-24-sequential-while-loops-heartbeats.md) | A function with a dozen sequential while loops times out Lean's heartbeats at its def | `done` | wf23-impl-T-OUT-24 | M |  | W43 | T-P2-33, T-P2-42, T-OUT-21, T-OUT-23, T-P2-36, T-P2-61 | D-05 | C10.21 | — |
| [T-OUT-25](epics/OUT/tasks/T-OUT-25-spec-note-function-depth-refusal.md) | Spec note: spec 008's TSL-E500 trigger list names the function-body depth refusal of T-OUT-21 | `done` | wf4-impl-T-OUT-25 | S |  | W34 | T-OUT-21 | D-05 | C10.22 | — |
| [T-OUT-26](epics/OUT/tasks/T-OUT-26-long-switch-flat-ladder.md) | A switch of 67 or more cases is emitted flat (the T-OUT-23 ladder form) and elaborates, instead of being refused TSL-E500 for depth (and, unchecked, a Lean recursion-depth error from 83 cases) | `done` | wf31-impl-T-OUT-26 | S |  | W44 | T-OUT-23, T-OUT-24, T-P2-36, T-P2-61 | D-05 | C10.23 | — |
| [T-OUT-EXIT](epics/OUT/tasks/T-OUT-EXIT-out-exit.md) | Close OUT: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms | `done` | wf34-impl-T-OUT-EXIT | S |  | W45 | T-OUT-01, T-OUT-02, T-OUT-03, T-OUT-04, T-OUT-05, T-OUT-06, T-OUT-07, T-OUT-08, T-OUT-09, T-OUT-10, T-OUT-11, T-OUT-12, T-OUT-13, T-OUT-14, T-OUT-15, T-OUT-16, T-OUT-17, T-OUT-18, T-OUT-19, T-OUT-20, T-OUT-21, T-OUT-22, T-OUT-23, T-OUT-24, T-OUT-25, T-OUT-26 | D-05, D-10 | — | — |

### [SRC — Value sources](epics/SRC/README.md)

| ID | Task | Status | Owner | Size | Pri | Wave | Depends on | Decision | Findings | Fulfils |
|---|---|---|---|---|---|---|---|---|---|---|
| [T-SRC-01](epics/SRC/tasks/T-SRC-01-declaration-lens.md) | The TSIR declaration lens: one alias resolver and type table for every package | `done` | claude-impl-src01 | M |  | W0 | — | D-09, D-04, D-10 | C11.3, C04.3 | — |
| [T-SRC-02](epics/SRC/tasks/T-SRC-02-front-reads-lens.md) | Front ownership passes read the declaration lens: one primitive-kind set, one record and field lookup | `done` | claude-impl-src02 | S |  | W3 | T-SRC-01, T-FLOW-01 | D-09, D-10 | C11.2, C11.3 | — |
| [T-SRC-03](epics/SRC/tasks/T-SRC-03-value-sources-module.md) | value-sources.ts: one module decides which children become an expression's value | `done` | claude-impl-src03 | M |  | W4 | T-SRC-02 | D-09, D-10 | C11.1 | — |
| [T-SRC-04](epics/SRC/tasks/T-SRC-04-freshness-through-sources.md) | Freshness and unique ownership through value sources; every newly admitted shape agrees with Node | `done` | impl-T-SRC-04 | L | soundness | W18 | T-SRC-03, T-BLT-02, T-BLT-08, T-FLOW-11, T-P2-55, T-BLT-17 | D-09, D-10, D-11 | C11.1, C11.4 | — |
| [T-SRC-05](epics/SRC/tasks/T-SRC-05-front-finishes-one-alias-resolver.md) | Finish D-10's one alias resolver in the front: two hand-written alias lookups in lower/expr.ts and the depth-8 alias walk of the spec wrapper go through the declaration lens, and a comment stops naming a deleted helper | `done` | impl-T-SRC-05 | M |  | W19 | T-SRC-02, T-SRC-03, T-SRC-04 | D-09, D-10 | C11.5, C11.6, C11.7 | — |
| [T-SRC-EXIT](epics/SRC/tasks/T-SRC-EXIT-src-exit.md) | Close SRC: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms | `done` | impl-T-SRC-EXIT | S |  | W20 | T-SRC-01, T-SRC-02, T-SRC-03, T-SRC-04, T-SRC-05 | D-04, D-09, D-10 | — | — |

## 9. Warnings

_None._

## 10. Regenerated artifacts

> D-11: exempt from the ordering rules; written only by their generator. After rebasing, the reviewer re-runs the generators of every artifact the task lists, in this order, and checks the digest's claims part against the rebased `main` (D-11 R3/R4).

| Artifact | Generator | Gate | Open tasks listing it |
|---|---|---|---|
| `fixtures/golden/tsir/**` | `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` | check-step 72 | — |
| `lean/TsLeanCorpus/**` | `node --experimental-strip-types scripts/gen-corpus-lean.mjs` | check-steps 74, 77 | — |
| `lean/TsLeanCorpus.lean` | `node --experimental-strip-types scripts/gen-corpus-lean.mjs` | check-steps 74, 77 | — |
| `packages/cli/test/golden/corpus.report.digest.json` | `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` | packages/cli/test/verify.test.ts | — |
| `.plan/TRACKER.md` | `node scripts/check-plan.mjs --write` | check-step 10 (`--check-trackers` on `main`) | — |
| `.tasks/TRACKER.md` | `node scripts/check-plan.mjs --write` | check-step 10 (`--check-trackers` on `main`) | — |
| `.reports/tsl/census/generality/**` | `node scripts/tsl-census.mjs --corpus generality` | check-step 88 | — |
