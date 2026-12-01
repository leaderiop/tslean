# OUT — Per-declaration translator outcomes

**Goal.** The translator's only interface is `translate(modules, { root }) → Translation`. It returns:
- every generated file;
- one outcome per declaration: Lean name, line, error type, recursion flag, invented names, or the refusal and its cause;
- each module's identity and imports;
- the project refusals;
- the oracle table.

Consumers read outcomes instead of re-parsing Lean or deep-importing translator internals. `EmitContext` becomes `DeclarationScope`, whose fields are all required. Backward functions (ADR-EL-012) become a mode of the main emitter, and the dormant `backward.ts` is deleted.

**Decisions:**
- [D-05](../../decisions/D-05-translator-linking.md): Decisions 1, 5, 6, 7; the Consequences "Tests" and "OUT-2 in detail"; Migration steps 5–6; Verification.
- [D-10](../../decisions/D-10-reconciliation-and-task-graph.md):
  - §6: the translator column. T-OUT-01 migrates every translator test, and T-OUT-02 removes the old exports.
  - §8: the order of the shared CLI files.
  - §9: backward functions are rebuilt here.
  - §12: ids. D-05's OUT-1 is T-OUT-01, OUT-2 is T-OUT-02, and NAME-2 is T-OUT-03.

## Findings

| Finding | Summary | Closed by |
|---|---|---|
| C10.1 | `translateProgram` is close to a pass-through; `cli/corpus.ts` fakes a program and assembles what ships | T-OUT-01 + T-OUT-02 |
| C10.2 | `sourcemap.ts` re-parses `def` lines and refusal comments out of Lean text | T-OUT-02 |
| C10.3 | `translatorRefusals` re-runs emission | T-REF-01 + T-OUT-01 |
| C10.4 | `EmitContext`: 13 fields (12 optional), built by hand in 9+ places; silent defaults | T-OUT-01 |
| C10.5 | Unit tests pass `{fresh}` only and assert substrings | T-OUT-01 |
| C10.6 | Other packages and scripts deep-import `translate/src/*` | T-OUT-02 |
| C10.7 | `translate()` throws an `emitExpr` invariant on valid TS (`{...optional, ...required}` spread merge); other emitter throws are not pinned | T-OUT-08 |
| C10.15 | A constant that reads a later-declared constant is emitted though Node throws at load | T-OUT-18 |
| C10.16 | A callee using a pure library call makes the constant TSL-E502 | T-OUT-19 |
| C10.17 | A constant that reads a later `const` function is emitted though Node throws at load | T-OUT-20 |
| C10.18 | A function with about a hundred sequential statements fails to elaborate in Lean | T-OUT-21 |
| C10.19 | `translate()` is quadratic in the locals of a function (`bind` copies the environment) and the declarations of a module (`declarationNames`) | T-OUT-22 |
| C10.20 | An `else if` ladder of 68+ branches or a `\|\|` chain of 250+ operands is a Lean recursion-depth error | T-OUT-23 |
| C10.21 | A dozen sequential `while` loops time out Lean's heartbeats at the function | T-OUT-24 |
| C10.22 | Spec 008's `TSL-E500` trigger list does not name the function-body depth refusal | T-OUT-25 |
| C10.23 | A `switch` of 67+ cases is refused `TSL-E500` for depth (unchecked: a Lean recursion-depth error from 83) | T-OUT-26 |
| C02.5 | Each declaration is emitted up to three times | T-REF-01 + T-OUT-01 |
| C05.3 | Hand re-spellings (scripts, census, verify half) | T-NAME-01 + T-OUT-02 |
| C05.6 | Dormant `backward.ts` with a third naming scheme | T-OUT-03 |

## Tasks

| Task | Size | Pri | What |
|---|---|---|---|
| [T-OUT-01](tasks/T-OUT-01-translate-outcomes.md) | L | | `translate()`, outcomes, assembly in the translator, `DeclarationScope`, every test through `translate()` or `translate-one.ts`; corpus byte-identical |
| [T-OUT-02](tasks/T-OUT-02-consumers-read-outcomes.md) | M | | Source maps from outcomes; cli, drt, verify, scripts and census on `translate()`; exports pruned to D-05's interface; deep-import gate (check step 84); spec 004 and ARCHITECTURE §2 |
| [T-OUT-03](tasks/T-OUT-03-backward-mode.md) | L | | Backward mode (result and post-state on both channels, caller write-back, `TsLean.Backward.settle`/`lift`); `backward.ts` deleted; TSL-E501 narrowed |
| [T-OUT-04](tasks/T-OUT-04-spec-008-linking-producers.md) | S | | Spec 008 prose names the real TSL-E507/E511 producers (`program.ts` `link`, `translate()`), not the deleted `programFacts` (found by T-REF-EXIT) |
| [T-OUT-05](tasks/T-OUT-05-id-grammar-in-front-and-externals.md) | S | | The last hand parses of a TSIR id (front `extract.ts`, `module-init.ts`, `context.ts`; translator `externals.ts`) read `idModule`/`idName` (found by T-NAME-EXIT) |
| [T-OUT-08](tasks/T-OUT-08-emission-never-throws.md) | M | critical-path | `{...optional, ...required}` spread merge lowers (last supplying source wins); every `throw new Error(` of `packages/translate/src` classified reachable (fixed) or unreachable (pinned by a test); filed from the T-FLOW-05 reviewer, ordered after T-FLOW-05/06, T-VAL-05, T-OUT-03, T-BLT-15 (V8: `expr.ts`) |
| [T-OUT-09](tasks/T-OUT-09-receiver-mutation-reads-idname.md) | S | | `receiver-mutation.ts:87` reads `idName` (a numbered local `l:x#2` was reported as "the local `2`"), pinned by a message-text test; the OUT exit greps cover `.indexOf(":")` parses in `front/src` and `smt/src` (found by the T-OUT-05 implementer; V8 after T-BLT-08/11, T-SRC-04) |
| [T-OUT-10](tasks/T-OUT-10-smt-symbol-vs-tsir-id-review.md) | S | critical-path | Review: `smt/names.ts decodeSymbol` (SMT symbol text) can never confuse a TSIR id with an SMT symbol: round-trip property test over golden and adversarial ids; fix if not (V8 after T-RUN-05) |
| [T-OUT-11](tasks/T-OUT-11-record-fn-field-error-type.md) | S | | A function that applies a record field of function type has the error type of the shape's field (`TslValue`), not a generic `ε`; today Lean rejects it (`Type mismatch`) with 0 refused (C10.8, found by the T-FLOW-17 implementer; V8 after T-FLOW-17) |
| [T-OUT-12](tasks/T-OUT-12-multi-line-constant-line-sites.md) | S | | `leanLine` of the declarations after a multi-line module constant is exact (outcomes, `declarationLines`, source map) (C10.9, found by the T-FLOW-17 implementer) |
| [T-OUT-13](tasks/T-OUT-13-constant-before-function-value.md) | S | | A module constant that names a module function as a value is placed after the function or refused; today Lean reports `Unknown identifier` with 0 refused (C10.10, found by the T-FLOW-17 implementer; V8 after T-OUT-11 and T-OUT-12) |
| [T-OUT-14](tasks/T-OUT-14-constant-record-lambda-field.md) | S | | A record literal with a block-bodied lambda field followed by another field parses in Lean or is refused in every position (module constant, call and method-call argument, array element, nested field, conditional arm, assignment); today Lean reports `unexpected identifier; expected '}'` with 0 refused (C10.11, found by the T-OUT-11 implementer, scope widened by the T-OUT-11 reviewer; after T-OUT-11) |
| [T-OUT-15](tasks/T-OUT-15-constant-calls-function.md) | S | | A module constant that calls a module function is evaluated in the `def` or its `TSL-E502` refusal names the call (found by T-OUT-13) |
| [T-OUT-EXIT](tasks/T-OUT-EXIT-out-exit.md) | S | | Exit gate over REF+NAME+OUT, residuals gone, DRT post-state gap owned (T-RUN-06), glossary |
| [T-OUT-16](tasks/T-OUT-16-hoisted-function-below-constant.md) | S | | A constant that calls a hoisted `function` declared below it (valid JavaScript) is evaluated, not refused (found by T-OUT-15) |
| [T-OUT-17](tasks/T-OUT-17-constant-model-failure-located.md) | S | | A constant that reaches a model failure is a located refusal, not a module elaboration error (found by T-OUT-15) |
| [T-OUT-18](tasks/T-OUT-18-constant-reads-later-constant.md) | S | critical-path | A constant that reads a constant declared after it (`C = LATER; LATER = 5`) is refused: Node throws a ReferenceError at load, Lean accepts it (found by the T-OUT-15 review) |
| [T-OUT-19](tasks/T-OUT-19-constant-calls-library-using-function.md) | S | | A constant that calls a function using a pure library call (`Math.floor`, `reduce`, ...) is evaluated, not refused as a library effect (found by the T-OUT-15 review) |
| [T-OUT-20](tasks/T-OUT-20-constant-reads-later-const-function.md) | S | critical-path | A constant that reads an arrow `const` function declared after it (`H = laterArrow`) is refused: Node throws a ReferenceError at load, Lean accepts it (found by T-OUT-18) |
| [T-OUT-21](tasks/T-OUT-21-long-function-body-recursion-depth.md) | M | normal | A function with about a hundred sequential statements is a Lean elaboration error at the function (maximum recursion depth), not a located refusal (found by T-OUT-17) |
| [T-OUT-22](tasks/T-OUT-22-translate-linear-in-locals-and-declarations.md) | M | normal | `translate()` is linear in the locals of a function and the declarations of a module: name binding and reserved-name sets stop copying (found by the T-CHK-16 review) |
| [T-OUT-23](tasks/T-OUT-23-deep-expression-chain-recursion-depth.md) | M | normal | A long `else if` ladder or `\|\|` chain is restructured or refused located, not a Lean recursion-depth error (found by the T-CHK-16 review) |
| [T-OUT-24](tasks/T-OUT-24-sequential-while-loops-heartbeats.md) | M | normal | A dozen sequential `while` loops elaborate or are refused located, not a Lean heartbeat timeout (found by T-OUT-21) |
| [T-OUT-25](tasks/T-OUT-25-spec-note-function-depth-refusal.md) | S | normal | Spec 008's `TSL-E500` trigger list names the function-body depth refusal of T-OUT-21 (found by the T-OUT-21 review) |
| [T-OUT-26](tasks/T-OUT-26-long-switch-flat-ladder.md) | S | normal | A `switch` of 67 or more cases is emitted in T-OUT-23's flat ladder form and elaborates, instead of a `TSL-E500` depth refusal (found by the T-OUT-23 implementer and reviewer) |

```mermaid
flowchart LR
  P255["T-P2-55 (.plan)"]:::plan
  P256["T-P2-56 (.plan)"]:::plan
  NAME01["T-NAME-01"]:::ext
  FLOW01["T-FLOW-01"]:::ext
  VAL04["T-VAL-04"]:::ext
  BLT08["T-BLT-08"]:::ext
  OUT01["T-OUT-01<br/>translate() + outcomes"]
  OUT02["T-OUT-02<br/>consumers read outcomes"]
  OUT03["T-OUT-03<br/>backward mode"]
  OUTX["T-OUT-EXIT"]
  FLOW05["T-FLOW-05"]:::ext
  RUN01["T-RUN-01"]:::ext
  PIPE04["T-PIPE-04"]:::ext
  CLAIM05["T-CLAIM-05"]:::ext
  PIPE06["T-PIPE-06"]:::ext
  TRKX["T-TRK-EXIT"]:::ext
  NAME01 --> OUT01
  FLOW01 --> OUT01
  P255 --> OUT01
  P256 --> OUT01
  OUT01 --> OUT02
  VAL04 --> OUT02
  OUT01 --> OUT03
  BLT08 --> OUT03
  OUT01 --> FLOW05
  OUT01 --> RUN01
  OUT02 --> PIPE04
  OUT02 --> CLAIM05
  OUT03 --> PIPE06
  OUT01 --> OUTX
  OUT02 --> OUTX
  OUT03 --> OUTX --> TRKX
  RUN06["T-RUN-06<br/>DRT post-state channel"]:::ext
  OUT03 --> RUN06
  classDef plan fill:#eef,stroke:#88a
  classDef ext fill:#f6f6f6,stroke:#aaa,stroke-dasharray: 3 3
```

## Sequencing
- **Translator column** (D-10 §6):

  T-P2-55 → T-BUG-04 → T-REF-01 → T-NAME-01 → **T-OUT-01** → { **T-OUT-02** ∥ T-FLOW-05 → T-VAL-05 → T-CHK-06 → T-BLT-07 → T-FLOW-06 → T-BLT-08 → **T-OUT-03** } → T-PIPE-06.

  T-OUT-01 and T-OUT-03 are on the programme's critical path (36 agent-days; `.tasks/TRACKER.md` §7).
- **After T-OUT-01.** The other epics' translator halves code against `translate()` and `DeclarationScope`:
  - FLOW's `convert.ts`
  - VAL's codec rendering
  - BLT's `FACADE`
  - CHK's tuple audit
- **T-OUT-02 runs in parallel** with that chain; it touches none of its files. Its places in the shared-file orders (D-10 §8):
  - `verify.ts`: PIPE-01 → PIPE-02 → NAME-01 → **OUT-02** → PIPE-04 → CLAIM-02
  - `drt.ts`: PIPE-01 → VAL-04 → **OUT-02** → PIPE-04 → PIPE-05 → CLAIM-04
  - `cli/src/corpus.ts`: NAME-01 → OUT-01 → **OUT-02** → PIPE-04
  - `.plan/ARCHITECTURE.md`: **OUT-02** → CLAIM-05 → PIPE-06
- **In-flight waits.**
  - T-P2-55: every task here waits for it.
  - T-P2-56: T-OUT-01 migrates its `module-statements.test.ts`.
- **Exports stay until T-OUT-02.** T-OUT-01 keeps each export that a consumer outside the package still uses, as a transitional view. T-OUT-02 switches those consumers and deletes the views (D-10 §6 supersedes D-05 OUT-1's removal step).

## Expected CCRs
- **T-OUT-02** — spec 004: the translator writes the module file and records every declaration's line, and maps are built from outcomes. `.plan/ARCHITECTURE.md` §2 is fixed too; it is not normative, so it needs no CCR. A new DoD merge-gate row for check step 84 goes in the append-only rows.
- **T-OUT-03** — spec 008: the TSL-E501 row narrows to "not proven uniquely owned or escaping"; this is an append-only file.
- **No TSIR schema change, and no census change.** The corpus stays byte-identical, so spec 013 and the census counts are unchanged.

## Exit gate (T-OUT-EXIT)

Measured on `main`, over REF + NAME + OUT (D-05 §Verification):

| # | Check | Target | Command |
|---|---|---|---|
| 1 | Behaviour preserved | Corpus, maps, emitted examples byte-identical; order-independent; PROVEN count unchanged | `gen-corpus-lean.mjs --check`, `check-corpus-sourcemaps.mjs`, `gen-loop-examples.mjs --check`, `check-determinism.mjs --lean`, the theorem count |
| 2 | Outcome completeness | every TSIR declaration has exactly one outcome; `leanLine` holds its name or refusal code | `pnpm vitest run packages/translate/test/translation.test.ts` |
| 3 | Single emission | one emitter entry per declaration per `translate()` | the counter test in `translation.test.ts` |
| 4 | No hand-built scope | `fresh: (`, `EmitContext`, `resultName` → 0 hits | `rg -n "EmitContext\|resultName\|scopeNames\|fresh: \(" packages/translate` |
| 5 | No text parsing | `findDeclLine\|REFUSAL_COMMENT` → 0 hits | `rg` in `sourcemap.ts` |
| 6 | No deep imports | 0 hits; the gate passes | `node scripts/check-translate-imports.mjs` (check step 84) |
| 7 | Interface | exactly D-05's plus `DEFAULT_LEAN_ROOT`; no `@deprecated transitional` left | the export list of `packages/translate/src/index.ts` |
| 8 | Backward mode | probe rows 1–8 agree with Node in real Lean; rows 9–12 refused with the stated codes; `backward.ts` gone | `pnpm vitest run packages/translate/test/backward-mode.test.ts` |
| 9 | Assertions kept | the `expect(` total is ≥ the pre-REF baseline | `rg -c "expect\(" packages/translate/test` |
| 10 | DRT post-state gap | owned by T-RUN-06 (C06.7), status recorded | report section 6 |

## Follow-on owned elsewhere
- **DRT post-state channel for backward functions** (ADR-EL-014: DRT compares "post-state of mutated arguments").
  - **State after T-OUT-03:** the translator emits backward functions, but the `tsl-oracle` protocol answers no post-state. So the oracle refuses those entries, and the DRT harness does not run declarations with mutated parameters (`drt/src/run.ts` around l.600 and l.980).
  - **Owner:** **T-RUN-06** (finding C06.7), created by the planner from this epic's report. It depends on T-OUT-03 and extends `lean/TsLean/Oracle.lean`, `packages/drt/src/{run,compare}.ts` and spec 009 in the VAL/RUN/CLAIM columns (D-10 §8).
  - **When it is needed:** before any `.plan` task (T-P3-10, T-P0-48, T-P2-31) lets the front end admit a backward function.
  - **Gate:** T-OUT-EXIT records T-RUN-06's status. It does not wait for it, since D-05's Verification section needs no DRT post-state evidence.

## Risks
| Risk | Mitigation |
|---|---|
| Test migration loses coverage (about 15 files build contexts by hand) | File-by-file migration with per-file `expect(` counts in the handoff. An assertion is deleted only when it becomes a type error, and each deletion is listed with its replacement |
| The fresh-counter order changes the corpus | `forDeclaration` enforces the order; byte-identical checks after each commit |
| `gen-loop-examples.mjs` output drifts (proofs depend on the exact text) | T-OUT-02 derives the blocks from `Translation.files` with exact header stripping; `--check` must pass, and a regeneration is never allowed |
| A throw site in a backward function is missed | The `E × P` throw channel makes a missed site a Lean type error. Probe rows 5–8 cover `throw`, forward throwing calls, loops and chained backward calls |
| Other epics' translator halves collide with OUT-01 | D-10 §6's column, enforced by V8 |
