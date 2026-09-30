---
id: D-10
title: "How do D-01…D-09 fit together, and what is the final task graph?"
status: decided
decided_by: fork-d10-reconciliation
date: 2026-10-01
epics: [TRK, BUG, FLOW, REF, BLT, VAL, NAME, RUN, PIPE, CLAIM, CHK, OUT, SRC]
adrs: [ADR-EL-002, ADR-EL-003, ADR-EL-004, ADR-EL-005, ADR-EL-006, ADR-EL-012, ADR-EL-014, ADR-EL-015]
reopens: []
human_gate: "H-13 (ADR-EL-002 amendment, @ts-lean/lean): gates only T-PIPE-06"
---

# D-10 — One reconciled task graph over D-01…D-09

## Question

The nine decision records were written in parallel, and each proposed its own task list with provisional ids. They disagree in eleven places, and they would only become one plan if someone fixed four things:
- who owns each shared module;
- the one order in which the hot files change (`translate/src/**`, `front/src/ownership/exact.ts`, `lower/call-flows.ts`, `cli/src/commands/{analyze,verify,drt}.ts`, `drt/src/run.ts`, `smt/src/{reify,encode}.ts`, the goldens, the Lean corpus and the spec documents);
- which findings the decisions discovered;
- how the whole graph passes rules V1–V10 of D-01.

This record decides all of it. It is binding on the epic writers and implementers in the same way as D-01…D-09. Where it contradicts an earlier record, this record wins, and the section it supersedes is quoted.

## Constraints

- **The decisions are binding:** D-01 (federation, V1–V10, rules S1–S7) and D-02…D-09 wherever this record does not supersede them.
- **ADRs:**
  - ADR-EL-002: the package set and dependency rules.
  - ADR-EL-003: `tsapi.ts` is the only checker adapter.
  - ADR-EL-004: the translator depends on `@ts-lean/tsir` only, and TSIR is versioned.
  - ADR-EL-005: recognition is by origin.
  - ADR-EL-006: type-valid input only.
  - ADR-EL-012: R-Exact and the realm assumptions.
  - ADR-EL-014 and ADR-EL-015.
- **In-flight `.plan` claims on `main` @ 87316129, which we must wait for and never edit:**

  | Task | Owner | Touches |
  |---|---|---|
  | T-P2-55 | claude-impl-p255 | 12 `translate/src` files, `cli/src/corpus.ts`, `lean/TsLeanCorpus/**`, the corpus digest, `qadi-e2e.json` |
  | T-P2-56 | p256 | `front/src/lower/{module,context}.ts`, `translate/test/module-statements.test.ts` |
  | T-P4-07 | p407 | `drt/src/{run,arbitrary}.ts`, `drt/test/arbitrary.test.ts`, `scripts/drt-mutation.mjs` |
  | T-PS-17 | ps17 | `smt/src/{encode,reify,solve}.ts`, `smt/test/**`, spec 010 |
  | T-PS-18, T-PS-22 | ps18 | `front/src/specs.ts` |

- **The user's standing rule:** never scope down. Every finding and every task an earlier decision required is covered, including items it deferred.

## Options considered

### Option A — Concatenate the nine task lists as written

Keep every provisional id and resolve the overlaps at claim time.
- The tracker rejects it: V8 reports dozens of unordered shared-file pairs, and four fulfils targets have two owners.
- Two alias resolvers would be built.
- The live soundness gaps D-03 found would wait for the end of BLT.

Rejected.

### Option B (chosen) — One reconciled graph, validated by the tracker

- Every conflict is resolved once, here.
- Every shared file gets one total order (D-01 S1–S7).
- The live soundness gaps become BUG tasks.
- The whole graph is generated as task stubs with final front matter, and it passes `node .tasks/tracker.mjs` with zero errors.

## Decision

### §1 — One declaration lens: `packages/tsir/src/decls.ts` (conflict 1)

There is exactly one TSIR type-declaration resolver, `packages/tsir/src/decls.ts`. It carries D-09's name and **both** interfaces:
- D-09's lens functions: `PRIMITIVE_KINDS`, `isPrimitiveType`, `resolveDecl`, `unaliased`, `recordOf`, `recordsOf`, `fieldValueType`;
- D-04's table: `TypeTable`, `Resolved` (with named `unresolved` reasons for an unknown id and for an alias-only cycle), `typeTable(decls)`, `programTypeTable(modules)`.

The lens functions are implemented on `resolve`. **T-SRC-01 creates it (wave 0) in `@ts-lean/tsir` only.** It also adds `fast-check` (4.10.2, the version drt and translate already pin) as a tsir devDependency, so every later tsir property test (VAL-02, VAL-03) needs no `package.json` edit.

Supersedes:
- D-04 Decision 3: "**One type table** in `packages/tsir/src/type-table.ts`". There is no `type-table.ts`; `ValueCodec` is built from `decls.ts`.
- D-09 SRC-01: "Depends on nothing (coordinate with VAL: whichever lands first creates it)". T-SRC-01 creates it. The front migration is a separate task, T-SRC-02.

### §2 — The final `@ts-lean/tsir` layout (conflict 1, continued)

| Module | Owner task | Content | May import |
|---|---|---|---|
| `schema.ts`, `version.ts` | T-BLT-06 (the only schema change) | TSIR types; `tsir/0.3` adds `libCall.form` | — |
| `canonical.ts` | T-CLAIM-01 | canonical JSON, `contentHash`, plus `moduleHash(module)` | schema |
| `ids.ts` | T-NAME-01 (created), T-RUN-05 (the result id) | the id grammar: `idModule`, `idName`, the result-local id; **the only parser of `v:`/`l:` ids** | — |
| `decls.ts` | T-SRC-01 | the declaration lens and type table (§1) | schema |
| `walk.ts` | T-FLOW-01 (moved), T-FLOW-02 (derived from roles) | the total walker | schema, flows |
| `flows.ts` | T-FLOW-02, T-FLOW-03 | `FIELD_ROLES`, `programFlows`, `LibraryFlowFacts`, `NO_LIBRARY_FACTS` | schema, walk, decls |
| `value.ts` | T-BUG-03, T-VAL-02…04 | the tsl-value/0 wire, `ValueCodec` | schema, decls |
| `groups.ts` | unchanged | — | — |
| `builtins/` (subpath `@ts-lean/tsir/builtins`) | T-BLT-01, then T-BLT-06/08, T-FLOW-06 | `ref.ts` (**the only parser of `lib:es/`/`x:es/` ids**), `catalogue.ts`, `forms.ts`, `es/<area>.ts`, `flow-facts.ts` (the production `LibraryFlowFacts`) | schema, decls, flows (types only); **no `node:` import** |

**Ownership of ids:**
- `ids.ts` owns program-declaration and local ids.
- `builtins/ref.ts` owns library model ids.
- No other module parses an id string. T-BLT-09's gate and T-OUT-02's deep-import gate enforce the parts they can.

The export block of `packages/tsir/src/index.ts` is **append-only**, like the Lean import blocks, because five tasks add one export line each (FLOW-01, FLOW-02, SRC-01, NAME-01, and CLAIM-01 via `canonical.ts`, which is already exported). The tracker treats it so, and T-TRK-01 adds it to PROTOCOL §8. So does `spec/process/definitions-of-done.md`, whose new merge-gate rows PROTOCOL §8 already lists as append-only. The tracker's `APPEND_ONLY` list lacked it, a tracker bug fixed by D-10.

### §3 — Bugs versus the first epic tasks (conflicts 2 and 3), and two new bug tasks

Every live soundness defect is a wave-0/1 BUG task (S1 soundness first; D-01 §4 reasoning). Its regression test sits at an interface the later deepening keeps, and the deepening task deletes the patched path while keeping the test.

| Bug | Task | Scope | Later deepening | Supersedes |
|---|---|---|---|---|
| B1 | T-BUG-01 | `drt/src/tsrunner.ts` only: `runTs` encodes the result and each post-arg inside the handler, marks an unencodable post-arg as outside the model without failing the result, and always resolves; CLI test `packages/cli/test/analyze-bigint.test.ts` (REFUTED, `defaulted: ["u"]`). Touches neither `reify.ts` (T-PS-17) nor `run.ts` (T-P4-07). | T-RUN-01 deletes `runTs` and keeps the CLI test | D-06 Consequences 1: "No interim `try` patch to `runTs` lands separately". The bug is live, and RUN-01 waits on two in-flight claims plus the whole VAL chain. |
| B2 | T-BUG-02 | D-07's PIPE-01, unchanged, plus C07.9 (root derivation) | T-PIPE-04 makes `extractTypeValid` the only extraction, structurally | D-07's PIPE-01 id |
| B3 | T-BUG-03 | **owns T-P4-12** (`fulfils`): TS `toJson` and Lean `toJsonWith` write `{utf16}` for the three spellings; spec 009 canonical rule and version policy; goldens and the Lean mirror; the `analyze` workaround deleted; a DRT `compare` test with a `"NaN"` string parameter | T-VAL-01 deletes the drt/compare workarounds after T-P4-07 | D-04 Decision 7 / VAL-01: "T-P4-12 is absorbed. Its goal … become the first VAL task's". The owner is T-BUG-03. D-04's VAL-01 is split into T-BUG-03 and T-VAL-01. |
| B4 | T-BUG-04 | D-05's REF-1, unchanged | T-REF-01 | D-05's REF-1 id |
| C03.9, C03.10 | **T-BUG-05 (new)** | refuse every reflective read D-03 lists on a non-exact operand (TSL-E305), and fire TSL-E310 for realm operations and accessor/`valueOf` data types, keyed by resolved origin; **owns T-P3-12** (`fulfils`, a strict subset) | T-BLT-05 re-expresses both through catalogue facts, keeping T-BUG-05's tests | D-03 BLT-04 as the *first* fix; D-01 §3's "T-P3-12 relates" |
| C03.12 | **T-BUG-06 (new)** | `collectExternals` derives the register from the emitted `extCall`s (waits on T-P2-56) | T-BLT-03 keeps the test | D-03 BLT-08 "must land together with BLT-02". Deriving from emitted calls removes the coupling. |

### §4 — Human gate H-13: take the fallback location now; only the package promotion waits (conflict 4)

- **The real ADR change.** A seventh package is a real amendment of ADR-EL-002, and only the human owner can make it. It stays gate **H-13**.
- **No stall.** Work never waits on it. T-PIPE-01…05 build the Lean toolchain module at D-07's fallback location, `packages/cli/src/lean/` (Option A′, same interfaces). It converts every cli and script spelling (`scripts/check-steps/5x/75/76/80-lake-*`, `check-lean-axioms`, `run-check`, `dpg1-pack`, `gen-lean-tokens`, `tsl-census-e2e`, `drt-mutation`, `spec/scripts/extraction-dashboard.ts`), and check step 82 forbids new spellings.
- **What H-13 gates.** Only **T-PIPE-06** (`human_gate: H-13`) promotes the module to `@ts-lean/lean` and converts the other packages' test helpers. Those are the 7 translate test files, `front/test/adapter-effect.test.ts` and the drt corpus section, which T-PIPE-05 moves into cli. They cannot import `cli` without a reverse edge.
- **If H-13 is rejected.** T-PIPE-06 is re-scoped, not dropped: discovery moves to a plain module, `scripts/lib/resolve-lake.mjs`, which those helpers import, and check step 82 covers every package. C07.2 closes either way.
- **The gate row.** T-TRK-01 writes the H-13 row in `.plan/DECISIONS-NEEDED.md`:
  - Question: approve an ADR-EL-002 amendment adding `@ts-lean/lean` (no workspace dependencies), the only code that spawns `lake`/`lean`, as `tsapi.ts` is for the TS checker.
  - Tasks: T-PIPE-06.
  - Recommendation: approve. The toolchain has consumers in four packages' tests and nine scripts, a package boundary enforces "only one module spawns Lean" instead of a grep, and it depends on nothing.

Supersedes D-07's front-matter gate "Only PIPE-02 waits on it". PIPE-02 is now T-PIPE-01 and does not wait.

### §5 — One TSIR version bump (conflict 5)

- **The one bump.** **`tsir/0.3` is the only TSIR schema change in the programme**, made by **T-BLT-06** (`libCall.form`).
- **Compatibility.**
  - Decoders accept `[tsir/0.3, tsir/0.2, tsir/0.1, tsir/0]`.
  - `0.2 → 0.3` reads losslessly by deriving each form with `selectForm` (ADR-EL-004, spec 005 §8).
  - The goldens diff only by added `form` keys, checked by a script.
  - Spec 005 changes under one CCR.
- **Nobody else changes the schema:**
  - D-02's flow table is code in `flows.ts`, not schema; D-02 already says "no TSIR version bump".
  - CLAIM's `moduleHash` is a function.
  - NAME's `ids.ts` is functions over the existing grammar.
  - VAL's formats (`tsl-value/0`) are not TSIR.
  - T-CHK-06 uses the existing `tuple` type.
  - T-FLOW-11 records residual reliances with the existing `a:realm.N` reliance mechanism (T-P3-11).
- **Any later change.** A task that finds it needs a schema change stops under PROTOCOL §10. Any such change is a superseding decision and a separate minor (`0.4`), sequenced after T-BLT-06, never concurrent with it.

D-02 and D-03 are consistent under this rule; nothing is superseded.

### §6 — The translator column: one total order (conflict 6)

The order for `packages/translate/src/**`, `packages/translate/test/**` and the Lean corpus is:

**T-P2-55 → T-BUG-04 → T-REF-01 → T-NAME-01 → T-OUT-01 → { T-OUT-02 ∥ T-FLOW-05 → T-VAL-05 → T-CHK-06 → T-BLT-07 → T-FLOW-06 → T-BLT-08 → T-OUT-03 } → T-PIPE-06**

**Rationale:**
- **D-05's chain goes first, uninterrupted.** It is the deleter (S3): the walkers, spellers, `EmitContext` and the three-file layout. Its own record asks that other epics' translator halves land "before REF-2 or after OUT-1, never interleaved". Before REF-2 would stall the whole column behind the long tsir/front chains of FLOW, BLT and VAL. After OUT-1 is free, because those chains run in parallel on other columns meanwhile.
- **FLOW-05 is soundness-bearing (S1)**, so it comes first after T-OUT-01.
- **VAL-05 before CHK-06.** VAL-05 depends only on the VAL chain, while CHK-06 and BLT-07 wait for the front chain through T-BLT-06.
- **CHK-06 before BLT-07.** BLT-08's `Map.new:entries` needs tuples.
- **FLOW-06 and BLT-08 are feature completions**, and T-OUT-03 is the least urgent.
- **T-OUT-02 touches no file the others touch**, so it runs in parallel.

**Where this order applies elsewhere:**
- `oracle.test.ts` makes T-RUN-01 wait for T-OUT-01.
- T-OUT-01 owns the migration of every translator test (`packages/translate/test/**`).
- T-OUT-01 adds `translate()` while the old exports stay. **T-OUT-02 removes the old exports** after switching every consumer. This supersedes D-05's OUT-1 step "Remove the old exports from `index.ts`", which would break `cli`, `scripts/check-corpus-sourcemaps.mjs` and `gen-loop-examples.mjs` before OUT-2 switches them.

**Supersedes:**
- D-01 §5, row "`translate/src/…` … T-P2-55 → BUG-04 → REF ∥ FLOW translator half → VAL translator half → BLT translator half → NAME → OUT".
- D-02 FLOW-05's spec edit: "spec 005 new §6.x 'Flow positions' (the rule table, normative)" moves to **T-FLOW-03**, where the table is defined, so spec 005 changes in the order FLOW-03 → BLT-06 → CHK-06. FLOW-05 edits only spec 008 (append-only).

### §7 — The front column: one total order per shared file (conflict 7)

| File | Order |
|---|---|
| `ownership/exact.ts` | BUG-05 → FLOW-01 → SRC-02 → FLOW-04 → FLOW-10 → BLT-02 → BLT-05 → FLOW-06 |
| `ownership/local.ts` | FLOW-01 → SRC-02 → SRC-03 → BLT-02 → SRC-04 |
| `ownership/params.ts` | FLOW-01 → SRC-02 → BLT-02 → SRC-04 |
| `effects.ts` | FLOW-01 → SRC-02 → SRC-03 → BLT-02 |
| `ownership/integrate.ts`, `throws.ts` | BUG-05 (integrate) → FLOW-01 → BLT-02 |
| `lower/receiver-mutation.ts` | FLOW-01 → BLT-02 → SRC-04 |
| `lower/call-flows.ts` | SRC-02 → CHK-02 → CHK-04 → FLOW-08 → FLOW-11 (D-09: CHK before FLOW on this file) |
| `lower/expr.ts` | BUG-05 → CHK-04 → FLOW-08 → BLT-03 → BLT-05 → BLT-06 → BLT-08 |
| `lower/module.ts` | T-P2-56 → BUG-06 → FLOW-01 → CHK-01 → BLT-03 |
| `types.ts` | BUG-05 → CHK-02 → CHK-03 → CHK-06 |
| `adapters/effect.ts` | CHK-05 → FLOW-08 → BLT-03 |
| `tsapi.ts` | CHK-01 → CHK-07. CHK-01 delivers D-09's **complete** query surface, so migration tasks don't edit it; a missing query is a `touches` amendment under PROTOCOL §6.3. |
| `scripts/check-front-hygiene.mjs` | CHK-01 → CHK-03 → CHK-04 → CHK-05 → CHK-07 (each migration removes its files from the ratchet) |
| `fixtures/golden/tsir/**` | BUG-05 → BUG-06 → FLOW-04 → BLT-03 → BLT-05 → BLT-06 → CHK-06 → FLOW-11 → SRC-04 |
| spec 007 | BUG-05 → FLOW-04 → BLT-05 → FLOW-11 → SRC-04 |
| `.reports/tsl/census/qadi.json` | BUG-05 → BLT-05 → CHK-06 → FLOW-11 → SRC-04 |

**Splits of D-09's tasks:**
- **D-09's CHK-02 becomes two tasks.**
  - **T-CHK-03** routes the type mapper through the adapter with byte-identical output. Fixed tuples stay refused, with an explicit reason naming T-CHK-06.
  - **T-CHK-06** admits fixed tuples and owns T-P0-67 (`fulfils`).
  - Reason: T-P0-67's translator-reachability audit edits `translate/src`, so it must follow T-OUT-01 (§6). Admitting tuples before the translator is audited would open a soundness window on `main`.
  - This supersedes D-09 "CHK-02 … Carries T-P0-67's whole acceptance".
- **D-09's handoff "D-02's `flowExact` rewrite depends on SRC-02"** becomes **T-FLOW-10**, which depends on T-SRC-03, because `identitySources` is delivered there.
- **C01.7 (hand-built assignability) is closed by T-FLOW-11.** It uses the adapter's `isAssignable` (D-09 interface) and decoded type kinds. A parameter is never silently "unrelated": each residual site is refused, or recorded as a located ASSUMED reliance. T-FLOW-11 also deletes `ELEMENT_CONTAINERS`, using catalogue facts. This supersedes D-02's "Opaque residual … This decision does not widen it; D-09's adapter may narrow it".

### §8 — The CLI, drt and smt columns (conflict 8)

| File | Order |
|---|---|
| `cli/src/commands/analyze.ts` | BUG-02 → BUG-03 → VAL-02 → VAL-04 → PIPE-04 → RUN-02 → RUN-03 → RUN-04 → CLAIM-03 |
| `cli/src/commands/verify.ts` | PIPE-01 → PIPE-02 → NAME-01 → OUT-02 → PIPE-04 → CLAIM-02 |
| `cli/src/commands/drt.ts` | PIPE-01 → VAL-04 → OUT-02 → PIPE-04 → PIPE-05 → CLAIM-04 |
| `cli/src/corpus.ts` | T-P2-55 → NAME-01 → OUT-01 → OUT-02 → PIPE-04 |
| `cli/src/lean/**` | PIPE-01 → PIPE-02 → PIPE-03 → PIPE-04 → PIPE-06 |
| `drt/src/run.ts` | T-P4-07 → VAL-01 → VAL-02 → VAL-04 → RUN-01 → RUN-03 → CLAIM-04 |
| `drt/src/tsrunner.ts` | BUG-01 → VAL-04 → RUN-01 |
| `smt/src/reify.ts` | T-PS-17 → VAL-02 → VAL-04 → RUN-01 → RUN-02 → RUN-03 → CLAIM-03 → RUN-05 |
| `smt/src/encode.ts` | T-PS-17 → VAL-04 → FLOW-09 → BLT-07 → RUN-05 |
| spec 009 | BUG-03 → VAL-01 → VAL-02 → VAL-05 → RUN-03 → CLAIM-04 |
| spec 010 | T-PS-17 → RUN-03 → CLAIM-03 |
| spec 013 | PIPE-01 → PIPE-02 → CLAIM-02 → CLAIM-05 |
| `docs/cli.md` | PIPE-01 → RUN-03 → CLAIM-05 |
| `.plan/ARCHITECTURE.md` | OUT-02 → CLAIM-05 → PIPE-06 |
| `pnpm-lock.yaml` | SRC-01 → RUN-02 → PIPE-06 |
| `.reports/tsl/drt/{pr,nightly}.json` | CLAIM-04 → VAL-06 |

**Reasons for the non-obvious edges:**
- **PIPE-04 after OUT-02.** The pipeline is built on `translate()`, not on exports OUT-02 deletes: D-07's `corpusFunctions` uses `oracleTable`, which becomes `translation.oracle`.
- **RUN-02 after PIPE-04 on `analyze.ts`.** This is cheaper on the critical path than the reverse.
- **RUN-03 after PIPE-05.** RUN-03 uses `buildOracle` on the toolchain port (D-07 §3); D-06 says "needs D-07 toolchain".
- **RUN-03 after VAL-05** on spec 009. It then uses plain `toJson`, so D-06's "if it lands first, … the VAL task … deletes the workaround there" never happens.

**Supersedes:**
- D-08 CLAIM-01: "`kernel-audit.ts` imports `ALLOWED_AXIOMS` from it; its own constant (:48) is deleted". **The single `ALLOWED_AXIOMS` lives in the toolchain module** (T-PIPE-02 moves it there with `kernel-audit.ts`), because the Lean audit program is generated from it (`kernel-audit.ts:276`) and the toolchain module must not depend on `cli`'s claim logic. `claims.ts` imports it (T-CLAIM-01 depends on T-PIPE-02), and `verify.ts`'s copy goes in T-CLAIM-02.
- D-08 CLAIM-03: "`smt-analyze/2` → `smt-analyze/3` with `modules[{path, tsirHash}]`", and D-06 RUN-03: "format change and version bump … agreed with D-08's CLAIM tasks". **There is one bump, in T-RUN-03**: `smt-analyze/3` carries `lean`, `findings` and module hashes, which is why T-RUN-03 depends on T-CLAIM-01 for `moduleHash`. T-CLAIM-03 changes no format.
- D-08 CLAIM-02: "land CLAIM-02 first, or rebase it onto PIPE's pipeline module". **CLAIM-02 lands after PIPE-04** (S3: PIPE-04 deletes more of `verify.ts`), agreeing with D-07.
- D-07 PIPE-06's "Waits on D-06's runner tasks if they touch `drt.ts`". T-PIPE-05 precedes T-RUN-03 on `drt/test/run.test.ts`.

**RUN gains T-RUN-05.** C06.6, the encoder–replay wire contract no module owns, is not covered by D-06's task list, so this record adds it:
- The result local's id is spelled once, in `tsir/ids.ts`.
- One smt module owns symbol binding.
- Parameters are bound by id only, and `evalExpr`'s bare-name fallback is deleted.

### §9 — `backward.ts` is rebuilt inside the programme (conflict 9)

**T-OUT-03 rebuilds backward functions as a mode of the main emitter and deletes `backward.ts` in the same task.** The acceptance is `backward.test.ts`'s semantics (result/updated-parameter tuple, caller rebinding, post-state on the throw path), tested through `translate()` on synthetic TSIR that carries the ownership facts. The task therefore does not depend on the front end admitting mutated parameters (T-P3-10, T-P0-48).

Reasons:
- Deleting the file alone would silently undo the capability the done `.plan` task T-P3-05 delivered, and ADR-EL-012 names it. That is a scope reduction.
- Replace, don't layer: the rebuild and the deletion belong in one change.
- T-P2-51's `backward.ts` half becomes moot; T-OUT-03 relates to T-P2-51 and T-P3-05.

Supersedes D-05 Decision 7 and NAME-2: "The NAME task that deletes the file must file a `.plan` task for it". No `.plan` task is filed.

### §10 — The `fulfils` edges (conflict 10)

Each `.plan` target has exactly one `.tasks` owner, and V6 holds: each target's not-done prerequisites lie in the owner's dependency closure; all of them are done today.

| `.plan` task | Owner | Note |
|---|---|---|
| T-P4-12 | T-BUG-03 | §3 |
| T-P3-12 | T-BUG-05 | §3; its prerequisite T-P3-08 is done |
| T-P2-34 | T-REF-01 | If T-P2-55 lands cross-module TSL-E507 itself, T-REF-01 re-runs T-P2-34's acceptance and the paired merge closes it |
| T-P2-57 | **T-FLOW-06** (the last FLOW task that completes it) | T-FLOW-05 only `relates`, because a `fulfils` target must be done when its owner is done (V6) and T-P2-57's library probes need FLOW-06. Supersedes D-02 "absorbed by FLOW-05 + FLOW-06". |
| T-P2-59 | T-BLT-08 | with the unfiled siblings, C03.11 |
| T-P2-58 | T-PIPE-04 | `prepareWorkspace` |
| T-P0-67 | T-CHK-06 | §7 |
| T-PS-07 | T-CLAIM-05 | its six prerequisites are done |

**Two process additions.** T-TRK-01 adds `packages/tsir/src/index.ts` (export block) and the DoD merge-gate rows to PROTOCOL §8's append-only list (§2).

### §11 — Findings the decisions discovered (conflict 11)

Appended to `.tasks/FINDINGS.md`, each with a `Source` note:

| Finding | Source | Summary | Closed by | Priority |
|---|---|---|---|---|
| C03.8 | D-03 | dead `arity`, the six dead Number/Object rows, a stale comment | T-BLT-03 | normal |
| C03.9 | D-03 | reflective reads on non-exact values extract | T-BUG-05, T-BLT-05 | **critical** |
| C03.10 | D-03, T-P3-12 | TSL-E310 is never enforced | T-BUG-05, T-BLT-05 | **critical** |
| C03.11 | D-03 | `new Set(s)` / `new Set("ab")` | T-BLT-08 | normal |
| C03.12 | D-03 | the externals register omits registered opaque calls | T-BUG-06 | **critical** |
| C07.9 | D-07 | tsconfig root regex | T-BUG-02 | critical |
| C07.10 | D-07 | toolchain version not checked | T-PIPE-01 | **critical** |
| C08.7 | D-08 | evidence has no module hashes | T-CLAIM-01…04 | critical |
| C09.5 | D-09 | panic containment copied three times | T-CHK-03, T-CHK-04 | normal |
| C10.6 | D-05 | deep imports of `translate/src/*` | T-OUT-02 | normal |

The finding D-02 suspected (field/index place assignment) was already registered as C01.9; T-FLOW-04 proves it red, then green.

### §12 — Map from provisional ids to final ids

| Decision | Provisional → final |
|---|---|
| D-01 | BUG-01…04 → T-BUG-01…04; plus T-BUG-05, T-BUG-06 (§3) |
| D-02 | FLOW-01…09 → T-FLOW-01…09; plus T-FLOW-10 (D-09's `flowExact` handoff) and T-FLOW-11 (C01.7) |
| D-03 | BLT-01 → T-BLT-01<br>BLT-02 → T-BLT-02 (ownership facts) + T-BLT-03 (lowering)<br>BLT-03 → T-BLT-04<br>BLT-04 → T-BUG-05 + T-BLT-05<br>BLT-05 → T-BLT-06<br>BLT-06 → T-BLT-07<br>BLT-07 → T-BLT-08<br>BLT-08 → T-BUG-06<br>BLT-09 → T-BLT-09 |
| D-04 | VAL-01 → T-BUG-03 + T-VAL-01<br>VAL-02 → T-VAL-02<br>VAL-03 → T-VAL-03 (codec) + T-VAL-04 (consumers)<br>VAL-04 → T-VAL-05<br>VAL-05 → T-VAL-06 |
| D-05 | REF-1 → T-BUG-04<br>REF-2 → T-REF-01<br>NAME-1 → T-NAME-01<br>NAME-2 → T-OUT-03<br>OUT-1 → T-OUT-01<br>OUT-2 → T-OUT-02 |
| D-06 | RUN-01 → T-BUG-01 + T-RUN-01<br>RUN-02…04 → T-RUN-02…04<br>plus T-RUN-05 |
| D-07 | PIPE-01 → T-BUG-02<br>PIPE-02 → T-PIPE-01 + T-PIPE-06<br>PIPE-03…06 → T-PIPE-02…05 |
| D-08 | CLAIM-01…05 → T-CLAIM-01…05 |
| D-09 | CHK-01 → T-CHK-01<br>CHK-S → T-CHK-02<br>CHK-02 → T-CHK-03 + T-CHK-06<br>CHK-03 → T-CHK-04<br>CHK-04 → T-CHK-05<br>CHK-05 → T-CHK-07<br>SRC-01 → T-SRC-01 + T-SRC-02<br>SRC-02 → T-SRC-03<br>SRC-03 → T-SRC-04 |

A task file's body cites the decision sections by their original names. This table translates them.

## Rationale

- **One graph, checked by a machine.**
  - Every shared-file order the review exposed is decided once, here, and the tracker enforces it: V8 reports zero unordered overlaps.
  - Coverage is 83 of 83 findings.
  - Every in-flight `.plan` claim whose files we touch is a direct dependency (V10).
- **Soundness first.** Six live defects land in waves 0–1, independent of the long epics. Every soundness-bearing task is `critical-path` and is listed first under "Eligible now".
- **Parallel columns, serial files.**
  - The translator column is serial because its files are shared, and D-05's own ordering argument makes it cheapest to run REF → NAME → OUT uninterrupted.
  - The tsir, front, drt and cli columns progress in parallel, so the other epics' translator halves find their prerequisites ready when T-OUT-01 lands.
- **No scope reduction.** Every item an earlier decision deferred or handed off now has a task:
  - the backward-function rebuild;
  - the Lean-oracle replay for `--project`/`--bench`;
  - TESTED/ASSUMED producers;
  - the `resolveDecl` alias gap;
  - the wire contract;
  - the opaque residual;
  - the package promotion (gated, with a fallback that still closes the finding).

## Interface sketch

```ts
// packages/tsir/src/decls.ts — §1: D-09's lens + D-04's table, one module
export type DeclTable = ReadonlyMap<string, TsirTypeDecl> | { readonly resolve: (id: string) => TsirTypeDecl | undefined }
export type Resolved =
  | { readonly k: "type"; readonly ty: Exclude<TsirType, { k: "ref" }> }
  | { readonly k: "decl"; readonly ty: Extract<TsirType, { k: "ref" }>; readonly decl: RecordDecl | UnionDecl | EnumDecl }
  | { readonly k: "unresolved"; readonly reason: "unknown-id" | "alias-cycle"; readonly detail: string }
export interface TypeTable { resolve(ty: TsirType): Resolved; decl(id: TypeId): TsirTypeDecl | undefined }
export function typeTable(decls: DeclTable | Iterable<TsirTypeDecl>): TypeTable
export function programTypeTable(modules: ReadonlyArray<TsirModule>): TypeTable
export const PRIMITIVE_KINDS: ReadonlySet<TsirType["k"]>
export function isPrimitiveType(type: TsirType | undefined, options?: { readonly throughOption?: boolean }): boolean
export function resolveDecl(type: TsirType, decls: DeclTable): TsirTypeDecl | undefined      // = typeTable(decls).resolve
export function unaliased(type: TsirType, decls: DeclTable): TsirType
export function recordOf(type: TsirType | undefined, decls: DeclTable): RecordDecl | undefined
export function recordsOf(type: TsirType, decls: DeclTable): readonly RecordDecl[]
export function fieldValueType(field: { readonly type: TsirType; readonly optional: boolean }): TsirType

// packages/tsir/src/ids.ts — §2 (T-NAME-01; T-RUN-05 adds RESULT_LOCAL)
export function idModule(id: string): string | undefined   // "v:src/a.ts#k" → "src/a.ts"
export function idName(id: string): string                 // "v:src/a.ts#k" → "k"; "l:x#2" → "x"
export const RESULT_LOCAL: "l:__result"

// packages/tsir/src/canonical.ts — T-CLAIM-01
export function moduleHash(module: TsirModule): string     // sha256(toCanonicalJson(module))
```

## Consequences for the plan

- **Task files.** Epic READMEs and 78 task stubs with final front matter are written under `.tasks/epics/`. Epic writers expand the bodies, but they may not change ids, `depends_on`, `findings`, `fulfils` or `human_gate` without re-running `node .tasks/tracker.mjs` to zero errors and recording the reason in the epic README. `touches` may be refined, but only to the files a task really edits, and V8/V10 must stay green.
- **Size.**

  | Measure | Value |
  |---|---|
  | Tasks | 78 (S 28, M 32, L 18) |
  | Remaining effort | about 134 agent-days |
  | Critical path | 36 agent-days: T-PIPE-01 → T-PIPE-02 → T-NAME-01 → T-OUT-01 → T-FLOW-05 → T-VAL-05 → T-CHK-06 → T-FLOW-06 → T-BLT-08 → T-OUT-03 → T-PIPE-06 → T-PIPE-EXIT → T-TRK-EXIT |
  | Eligible now | T-BUG-01, T-BUG-02, T-BUG-05 (soundness); T-TRK-01, T-SRC-01 |
  | External waits | T-P2-55 (15 tasks), T-P2-56 (5), T-P4-07 (9), T-PS-17 (9) |

- **Tracker fix.** `.tasks/tracker.mjs` treats `spec/process/definitions-of-done.md` and `packages/tsir/src/index.ts` as append-only (§2).

### Master task table

★ = `priority: critical-path` (soundness-bearing). "Main touches" omits test files and the glossary; `(+n)` counts the omitted paths. The task file's front matter is authoritative.

| Id | Title | Lane | Size | Pri | Depends on | Main touches | Findings | Fulfils | Decision |
|---|---|---|---|---|---|---|---|---|---|
| T-TRK-01 | Federate `.tasks` into check-plan and pnpm check; order the .plan phase exits after the epics that restore their ADRs | process | M |  | — | scripts/check-plan.mjs, tests/check-plan.test.ts, .plan/PROTOCOL.md, .plan/DISPATCH.md, .plan/DECISIONS-NEEDED.md, .plan/phases/P2-translator/tasks/T-P2-EXIT-p2-exit.md (+8) | T1, T2 | — | D-01, D-10 |
| T-TRK-EXIT | Close the programme: re-run the architecture review over the touched areas and prove every finding closed | process | M |  | T-TRK-01, T-BUG-EXIT, T-FLOW-EXIT, T-REF-EXIT, T-BLT-EXIT, T-VAL-EXIT, T-NAME-EXIT, T-RUN-EXIT, T-PIPE-EXIT, T-CLAIM-EXIT, T-CHK-EXIT, T-OUT-EXIT, T-SRC-EXIT | .tasks/reports/FINAL.md | — | — | D-01, D-10 |
| T-BUG-01 | `runTs` always resolves: a post-state value outside the model no longer crashes `ts-lean analyze` | drt | S | ★ | — | drt/src/tsrunner.ts (+3) | B1 | — | D-01, D-06, D-10 |
| T-BUG-02 | `ts-lean analyze` extracts type-valid input only (ADR-EL-006) and derives the project root like every other command | evidence | S | ★ | — | cli/src/commands/analyze.ts (+3) | B2, C07.9 | — | D-01, D-07, D-10 |
| T-BUG-03 | Canonical tsl-value/0: strings spelled NaN, +Inf or -Inf encode as {utf16} in TS and Lean and round-trip | drt | S | ★ | T-BUG-02 | tsir/src/value.ts, lean/TsLean/Value.lean, lean/TsLean/Tests/Value.lean, spec/009-drt-encoding.md, cli/src/commands/analyze.ts (+6) | B3, C04.1 | T-P4-12 | D-01, D-04, D-10 |
| T-BUG-04 | Callee and use closures keyed by declaration id: a local lambda named like a module declaration no longer changes its caller's error type or refusal | translate | S | ★ | T-P2-55 | translate/src/funs.ts, translate/src/emit.ts (+1) | B4 | — | D-01, D-05, D-10 |
| T-BUG-05 | Reflective reads on non-exact values are refused (TSL-E305) and realm operations and accessor/valueOf data types fire TSL-E310, keyed by origin | front | M | ★ | — | front/src/ownership/exact.ts, front/src/ownership/realm.ts, front/src/ownership/integrate.ts, front/src/types.ts, front/src/diagnostics.ts, front/src/lower/expr.ts (+8) | C03.9, C03.10 | T-P3-12 | D-01, D-03, D-10 |
| T-BUG-06 | The externals register lists every opaque call the lowering emits | front | S | ★ | T-BUG-05, T-P2-56 | front/src/lower/module.ts, goldens (+1) | C03.12 | — | D-01, D-03, D-10 |
| T-BUG-EXIT | Close BUG: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms | process | S |  | T-BUG-01, T-BUG-02, T-BUG-03, T-BUG-04, T-BUG-05, T-BUG-06 | .tasks/reports/BUG-exit.md (+1) | — | — | D-01, D-10 |
| T-FLOW-01 | Move the total TSIR walker and the position tables into @ts-lean/tsir | front | S |  | T-BUG-05, T-BUG-06, T-P2-56 | tsir/src/walk.ts, tsir/src/index.ts, front/src/tsir-walk.ts, front/src/tsir-scope.ts, front/src/throws.ts, front/src/effects.ts (+19) | C01.3 | — | D-02, D-10 |
| T-FLOW-02 | FIELD_ROLES: every field of every TSIR node kind is data, operand or a flow rule, checked by the compiler | front | M |  | T-FLOW-01 | tsir/src/flows.ts, tsir/src/walk.ts, tsir/src/index.ts (+2) | C01.3 | — | D-02, D-10 |
| T-FLOW-03 | programFlows: the one enumeration of flow sites and their targets, specified in spec 005 | front | M |  | T-FLOW-02 | tsir/src/flows.ts, spec/005-tsir-v0.md (+1) | C01.1, C01.2 | — | D-02, D-10 |
| T-FLOW-04 | Exactness checks every flow site; the four hand-kept lists are deleted | front | L | ★ | T-FLOW-03, T-SRC-02 | front/src/ownership/exact.ts, goldens, spec/007-ownership-tier1.md (+2) | C01.1, C01.2, C01.4, C01.9 | — | D-02, D-10 |
| T-FLOW-05 | The translator converts or refuses at every flow site through one conversion point | translate | L | ★ | T-FLOW-03, T-OUT-01, T-P2-55 | translate/src/convert.ts, translate/src/expr.ts, translate/src/stmt.ts, translate/src/translation.ts, corpus, spec/008-tsl-diagnostics.md (+1) | C01.1, C01.6 | — | D-02, D-10 |
| T-FLOW-06 | Library flow facts from the built-in catalogue: library callbacks are converted and checked on both sides | front | M |  | T-FLOW-04, T-FLOW-05, T-BLT-01, T-BLT-05, T-CHK-06, T-P2-55 | tsir/src/builtins/flow-facts.ts, front/src/ownership/exact.ts, translate/src/convert.ts, corpus (+2) | C01.4, C01.6 | T-P2-57 | D-02, D-03, D-10 |
| T-FLOW-07 | Replace the black-box widening guard with the conversion-point guard and recorded mutation checks | translate | S |  | T-FLOW-04, T-FLOW-05 |  (+2) | C01.5 | — | D-02, D-10 |
| T-FLOW-08 | lowerOpaqueCall: the one constructor of opaque call nodes always runs the resolved-signature relation | front | S |  | T-CHK-05 | front/src/lower/call-flows.ts, front/src/lower/expr.ts, front/src/adapters/effect.ts (+1) | C01.8 | — | D-02, D-10 |
| T-FLOW-09 | The SMT encoder checks sort agreement at every flow site | smt | M | ★ | T-FLOW-03, T-VAL-04, T-PS-17 | smt/src/encode.ts (+1) | C01.1 | — | D-02, D-10 |
| T-FLOW-10 | flowExact follows identity sources; the as-cast stop is a named rule | front | S |  | T-FLOW-04, T-SRC-03 | front/src/ownership/exact.ts (+1) | C11.1 | — | D-09, D-02, D-10 |
| T-FLOW-11 | The opaque-site relation is total: every residual parameter is related, refused, or a located ASSUMED reliance | front | M | ★ | T-FLOW-08, T-CHK-06, T-BLT-05, T-BLT-01 | front/src/lower/call-flows.ts, goldens, .reports/tsl/census/qadi.json, spec/007-ownership-tier1.md (+2) | C01.7, C03.1 | — | D-02, D-09, D-10 |
| T-FLOW-EXIT | Close FLOW: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms | process | S |  | T-FLOW-01, T-FLOW-02, T-FLOW-03, T-FLOW-04, T-FLOW-05, T-FLOW-06, T-FLOW-07, T-FLOW-08, T-FLOW-09, T-FLOW-10, T-FLOW-11 | .tasks/reports/FLOW-exit.md (+1) | — | — | D-02, D-03, D-09, D-10 |
| T-REF-01 | The program reference graph: built once per translation, keyed by id, closed across modules; every declaration emitted once | translate | L | ★ | T-BUG-04, T-P2-55 | translate/src/program.ts, translate/src/funs.ts, translate/src/emit.ts, translate/src/oracle.ts, translate/src/externals.ts, translate/src/fresh-names.ts (+5) | C02.1, C02.2, C02.3, C02.4, C02.5, C10.3 | T-P2-34 | D-05, D-10 |
| T-REF-EXIT | Close REF: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms | process | S |  | T-REF-01 | .tasks/reports/REF-exit.md (+1) | — | — | D-05, D-10 |
| T-BLT-01 | The ES built-in catalogue in @ts-lean/tsir/builtins, proven equal to today's tables by a parity test | front | L |  | T-SRC-01 | tsir/src/builtins/**, tsir/package.json (+3) | C03.1, C03.2, C03.3 | — | D-03, D-10 |
| T-BLT-02 | Ownership facts from the catalogue: mutating-members.ts and the local fact tables are deleted | front | L |  | T-BLT-01, T-BLT-04, T-FLOW-10, T-SRC-03 | front/src/effects.ts, front/src/throws.ts, front/src/lower/receiver-mutation.ts, front/src/ownership/local.ts, front/src/ownership/params.ts, front/src/ownership/exact.ts (+4) | C03.1, C03.4 | — | D-03, D-09, D-10 |
| T-BLT-03 | Lowering from the catalogue: forms selected once, constructors and constants are rows, the registry derives from the catalogue | front | L |  | T-BLT-02, T-FLOW-08, T-BUG-06, T-P2-56 | front/src/lower/expr.ts, front/src/lower/module.ts, front/src/registry/index.ts, front/src/registry/es.ts, front/src/registry/effect.ts, front/src/adapters/effect.ts (+2) | C03.1, C03.6, C03.8 | — | D-03, D-10 |
| T-BLT-04 | Exhaustive lib classification: every member of every catalogued owner is classified against the pinned .d.ts | front | M |  | T-BLT-01, T-FLOW-01 |  (+3) | C03.1 | — | D-03, D-10 |
| T-BLT-05 | Reflective reads and realm refusals come from catalogue facts; the text-keyed tables are deleted | front | M |  | T-BLT-03, T-BUG-05 | front/src/lower/expr.ts, front/src/ownership/exact.ts, front/src/ownership/realm.ts, goldens, .reports/tsl/census/qadi.json, spec/007-ownership-tier1.md (+1) | C03.9, C03.10, C03.2 | — | D-03, D-10 |
| T-BLT-06 | tsir/0.3: libCall.form records the selected call form, and 0.2 documents read losslessly | front | M |  | T-BLT-05, T-FLOW-03 | tsir/src/schema.ts, tsir/src/version.ts, tsir/src/builtins/forms.ts, front/src/lower/expr.ts, goldens, spec/005-tsir-v0.md (+2) | C03.6 | — | D-03, D-10 |
| T-BLT-07 | The translator and SMT emit by form: FACADE replaces the library tables | translate | M |  | T-BLT-06, T-CHK-06, T-FLOW-09, T-P2-55, T-PS-17 | translate/src/facade.ts, translate/src/expr.ts, smt/src/encode.ts (+3) | C03.1, C03.2, C03.6 | — | D-03, D-10 |
| T-BLT-08 | Constructor forms: new Map(m), new Map(entries) and new Set(s) are translated and agree with Node; other arguments are refused | translate | M |  | T-BLT-07, T-CHK-06, T-FLOW-06, T-P2-55 | tsir/src/builtins/forms.ts, tsir/src/builtins/es/collections.ts, front/src/lower/expr.ts, translate/src/facade.ts, lean/TsLean/Map.lean, lean/TsLean/Set.lean (+6) | C03.5, C03.11 | T-P2-59 | D-03, D-10 |
| T-BLT-09 | Close the catalogue: parity test deleted, an id-literal gate, a form-to-spec check, and the process documents updated | front | S |  | T-BLT-08, T-TRK-01 | scripts/check-builtin-ids.mjs, scripts/check-steps/83-builtin-ids.mjs, spec/process/definitions-of-done.md, .plan/PROTOCOL.md, .plan/CONVENTIONS.md (+1) | C03.2, C03.7 | — | D-03, D-10 |
| T-BLT-EXIT | Close BLT: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms | process | S |  | T-BLT-01, T-BLT-02, T-BLT-03, T-BLT-04, T-BLT-05, T-BLT-06, T-BLT-07, T-BLT-08, T-BLT-09 | .tasks/reports/BLT-exit.md (+1) | — | — | D-03, D-09, D-10 |
| T-VAL-01 | Delete the DRT sentinel workarounds now that the wire is canonical | drt | S | ★ | T-BUG-03, T-P4-07 | drt/src/run.ts, drt/src/compare.ts, spec/009-drt-encoding.md (+2) | C04.1 | — | D-04, D-10 |
| T-VAL-02 | One in-memory string, strict decoders and the wire laws, in TS and Lean | drt | M | ★ | T-VAL-01, T-SRC-01, T-P4-07, T-PS-17 | tsir/src/value.ts, lean/TsLean/Value.lean, lean/TsLean/Tests/Value.lean, lean/TsLean/Oracle.lean, lean/TsLean/Tests/Oracle.lean, drt/src/compare.ts (+11) | C04.4, C04.6 | — | D-04, D-10 |
| T-VAL-03 | ValueCodec: one owner of encodability, with exact encode, decode and inhabits through the declaration lens | drt | M | ★ | T-VAL-02, T-SRC-01 | tsir/src/value.ts (+2) | C04.2, C04.7 | — | D-04, D-10 |
| T-VAL-04 | Every consumer encodes and decodes through ValueCodec; ValueTypeContext and the alias walks are deleted | drt | L |  | T-VAL-03, T-BUG-01, T-PIPE-01, T-P4-07, T-PS-17 | tsir/src/value.ts, drt/src/run.ts, drt/src/tsrunner.ts, drt/src/compare.ts, drt/src/arbitrary.ts, cli/src/commands/analyze.ts (+5) | C04.2, C04.3 | — | D-04, D-09, D-10 |
| T-VAL-05 | Lean codecs rendered from value forms; thrown values of every encodable type go through them | translate | L |  | T-VAL-04, T-FLOW-05, T-RUN-01, T-P2-55 | translate/src/oracle.ts, translate/src/stmt.ts, translate/src/expr.ts, translate/src/print.ts, translate/src/translation.ts, lean/TsLean/Oracle.lean (+5) | C04.2, C04.5, C04.6 | — | D-04, D-10 |
| T-VAL-06 | The DRT generator derives inputs through value forms; a declaration without a form is not run, with its oracle refusal text | drt | M |  | T-VAL-05, T-CLAIM-04, T-P4-07 | drt/src/arbitrary.ts, .reports/tsl/drt/pr.json, .reports/tsl/drt/nightly.json (+1) | C04.2 | — | D-04, D-10 |
| T-VAL-EXIT | Close VAL: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms | process | S |  | T-VAL-01, T-VAL-02, T-VAL-03, T-VAL-04, T-VAL-05, T-VAL-06 | .tasks/reports/VAL-exit.md (+1) | — | — | D-04, D-09, D-10 |
| T-NAME-01 | LeanNames: one owner of every Lean spelling, no global root, and the id grammar in @ts-lean/tsir | translate | L |  | T-REF-01, T-PIPE-02, T-P2-55 | translate/src/lean-names.ts, translate/src/layout.ts, translate/src/types.ts, translate/src/fresh-names.ts, translate/src/expr.ts, translate/src/stmt.ts (+15) | C05.1, C05.2, C05.3, C05.4, C05.5 | — | D-05, D-10 |
| T-NAME-EXIT | Close NAME: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms | process | S |  | T-NAME-01 | .tasks/reports/NAME-exit.md (+1) | — | — | D-05, D-10 |
| T-RUN-01 | One total TS runner (openTsRunner): every call resolves to an outcome; runTs and tslToJs are deleted | drt | L | ★ | T-BUG-01, T-VAL-04, T-OUT-01, T-P4-07, T-PS-17 | drt/src/tsrunner.ts, drt/src/run.ts, drt/src/index.ts, smt/src/reify.ts (+4) | C06.1, C06.2 | — | D-06, D-10 |
| T-RUN-02 | smt's ReplayTarget port: smt no longer depends on drt, and the confirmation rules live on the port | smt | M | ★ | T-RUN-01, T-PIPE-04, T-PS-17 | smt/src/replay-target.ts, smt/src/reify.ts, smt/src/index.ts, smt/package.json, pnpm-lock.yaml, cli/src/replay-target.ts (+9) | C06.4, C06.5 | — | D-06, D-10 |
| T-RUN-03 | Replay on the real TS and the Lean oracle: the differential probe, --oracle and --lean-replay, and translation-divergence findings | drt | L | ★ | T-RUN-02, T-PIPE-05, T-VAL-05, T-CLAIM-01, T-P4-07, T-PS-17 | drt/src/probe.ts, drt/src/run.ts, drt/src/index.ts, cli/src/replay-target.ts, cli/src/commands/analyze.ts, smt/src/reify.ts (+8) | C06.3 | — | D-06, D-08, D-10 |
| T-RUN-04 | Lean replay for --project and --bench through the pipeline's oracle build | drt | M | ★ | T-RUN-03, T-PIPE-05 | cli/src/commands/analyze.ts, cli/src/replay-target.ts, .reports/tsl/bench/** (+1) | C06.3 | — | D-06, D-07, D-10 |
| T-RUN-05 | One owner of the encoder–replay wire contract: __result and parameters are bound by id only | smt | M |  | T-CLAIM-03, T-BLT-07, T-NAME-01, T-FLOW-01, T-PS-17 | smt/src/encode.ts, smt/src/reify.ts, smt/src/names.ts, tsir/src/ids.ts, front/src/tsir-scope.ts (+1) | C06.6 | — | D-06, D-10 |
| T-RUN-EXIT | Close RUN: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms | process | S |  | T-RUN-01, T-RUN-02, T-RUN-03, T-RUN-04, T-RUN-05, T-P4-07 | .tasks/reports/RUN-exit.md (+1) | — | — | D-06, D-07, D-08, D-10 |
| T-PIPE-01 | The Lean toolchain module in packages/cli/src/lean: one lake discovery, the LeanToolchain port and the toolchain version check | evidence | M | ★ | T-P4-07 | cli/src/lean/**, cli/src/commands/verify.ts, cli/src/commands/drt.ts, scripts/check-lean-axioms.mjs, scripts/check-steps/50-lake-tslean.mjs, scripts/check-steps/51-lake-tslean-tests.mjs (+17) | C07.2, C07.10 | — | D-07, D-10 |
| T-PIPE-02 | The Lean audit returns data: auditLibrary, readLakefile and introspect in the toolchain module; check-lean-axioms.mjs is a shell | evidence | L |  | T-PIPE-01 | cli/src/lean/**, cli/src/kernel-audit.ts, cli/src/introspect.ts, cli/src/commands/verify.ts, scripts/check-lean-axioms.mjs, spec/013-tsl-report.md (+2) | C07.3, C07.4, C08.2 | — | D-07, D-10 |
| T-PIPE-03 | Recorded Lean scenarios behind the port, re-checked against the real toolchain by a gate | evidence | M |  | T-PIPE-02 | cli/src/lean/**, scripts/lean-scenarios.mjs, scripts/check-steps/81-lean-scenarios.mjs, spec/process/definitions-of-done.md (+2) | C07.2 | — | D-07, D-10 |
| T-PIPE-04 | One verify pipeline: type-valid extraction is the only extraction, and the corpus and project targets share every step | evidence | L | ★ | T-PIPE-03, T-OUT-02, T-VAL-04, T-P2-55 | cli/src/pipeline/**, cli/src/lean/**, cli/src/commands/verify.ts, cli/src/commands/analyze.ts, cli/src/commands/drt.ts, cli/src/commands/extract.ts (+7) | C07.1, C07.5, C07.6, C07.8 | T-P2-58 | D-07, D-10 |
| T-PIPE-05 | DRT through the pipeline: corpusFunctions and buildOracle move to pipeline/drt-corpus.ts, and drt tests stop importing cli | evidence | S |  | T-PIPE-04 | cli/src/pipeline/drt-corpus.ts, cli/src/commands/drt.ts (+2) | C07.7 | — | D-07, D-10 |
| T-PIPE-06 | Promote the toolchain module to @ts-lean/lean (ADR-EL-002 amendment) and route every package's tests through it | evidence | M |  | T-CLAIM-05, T-OUT-03, T-CHK-07, T-FLOW-07, T-RUN-04 | lean/**, cli/src/lean/**, cli/package.json, translate/package.json, front/package.json, pnpm-lock.yaml (+10) | C07.2 | — | D-07, D-10 |
| T-PIPE-EXIT | Close PIPE: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms | process | S |  | T-PIPE-01, T-PIPE-02, T-PIPE-03, T-PIPE-04, T-PIPE-05, T-PIPE-06 | .tasks/reports/PIPE-exit.md (+1) | — | — | D-07, D-10 |
| T-CLAIM-01 | claims.ts: the one judgement from evidence to claim level, with moduleHash for freshness | evidence | M | ★ | T-PIPE-02 | cli/src/claims.ts, tsir/src/canonical.ts (+2) | C08.1, C08.7 | — | D-08, D-10 |
| T-CLAIM-02 | verify reads every level from claims; tsl-report/1 records module hashes; each register entry is ASSUMED | evidence | M | ★ | T-CLAIM-01, T-PIPE-04, T-P2-55 | cli/src/commands/verify.ts, spec/013-tsl-report.md (+2) | C08.1, C08.2, C08.5, C08.7 | — | D-08, D-10 |
| T-CLAIM-03 | analyze and smt report raw facts; claims judges BOUNDED and REFUTED; the SMT ladder has one owner | smt | M | ★ | T-CLAIM-01, T-RUN-04, T-PS-17 | cli/src/commands/analyze.ts, smt/src/solve.ts, smt/src/reify.ts, .reports/tsl/bench/**, spec/010-smt-analyzer.md (+1) | C08.3, C08.7 | — | D-08, D-10 |
| T-CLAIM-04 | DRT reports record module hashes, and TESTED(K, seed) is defined as agreeing cases | drt | S |  | T-CLAIM-01, T-RUN-03, T-PIPE-05, T-P4-07 | drt/src/run.ts, cli/src/commands/drt.ts, .reports/tsl/drt/pr.json, .reports/tsl/drt/nightly.json, spec/009-drt-encoding.md (+1) | C08.4, C08.7 | — | D-08, D-10 |
| T-CLAIM-05 | ts-lean report: the combined per-property claims report and its gate (TSL-S8) | evidence | M | ★ | T-CLAIM-02, T-CLAIM-03, T-CLAIM-04, T-OUT-02 | cli/src/commands/report.ts, scripts/check-report-claims.mjs, scripts/check-steps/90-report-claims.mjs, spec/process/definitions-of-done.md, .plan/KPI-GATES.md, spec/013-tsl-report.md (+3) | C08.4, C08.5, C08.6 | T-PS-07 | D-08, D-10 |
| T-CLAIM-EXIT | Close CLAIM: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms | process | S |  | T-CLAIM-01, T-CLAIM-02, T-CLAIM-03, T-CLAIM-04, T-CLAIM-05 | .tasks/reports/CLAIM-exit.md (+1) | — | — | D-08, D-10 |
| T-CHK-01 | The checker adapter: branded handles and the full named-query surface; small users migrated; hygiene ratchet | front | M |  | T-FLOW-01, T-P2-56 | front/src/tsapi.ts, front/src/origin.ts, front/src/lower/context.ts, front/src/trust.ts, front/src/lower/stmt.ts, front/src/lower/gen.ts (+5) | C09.1 | — | D-09, D-10 |
| T-CHK-02 | Detached type mapping owned by types.ts; withScratch is deleted | front | S |  | T-CHK-01, T-SRC-02 | front/src/types.ts, front/src/lower/call-flows.ts (+1) | C09.3 | — | D-09, D-10 |
| T-CHK-03 | The type mapper through the adapter, with flags decoded by enum | front | M |  | T-CHK-02 | front/src/types.ts, scripts/check-front-hygiene.mjs (+1) | C09.1, C09.2, C09.5 | — | D-09, D-10 |
| T-CHK-04 | Lowering and call-flows through the adapter; call-flows tested through its own interface | front | L |  | T-CHK-03, T-BUG-05 | front/src/lower/expr.ts, front/src/lower/call-flows.ts, scripts/check-front-hygiene.mjs (+2) | C09.1, C09.2, C09.4, C09.5 | — | D-09, D-10 |
| T-CHK-05 | The Effect library adapter and mono through the checker adapter | adapters | M |  | T-CHK-04 | front/src/adapters/effect.ts, front/src/mono.ts, scripts/check-front-hygiene.mjs (+2) | C09.1 | — | D-09, D-10 |
| T-CHK-06 | Admit fixed tuples: optional, rest and variadic members refused by kind, and every tuple the translator now sees modelled or refused | front | L | ★ | T-CHK-03, T-BLT-06, T-VAL-05, T-FLOW-05, T-P2-55 | front/src/types.ts, translate/src/expr.ts, translate/src/stmt.ts, goldens, corpus, .reports/tsl/census/qadi.json (+3) | C09.2 | T-P0-67 | D-09, D-10 |
| T-CHK-07 | Close the seam: checker types stop being exported, the ratchet goes, a hygiene self-test, census wall time within 10 % | front | S |  | T-CHK-05 | front/src/tsapi.ts, scripts/check-front-hygiene.mjs (+1) | C09.1 | — | D-09, D-10 |
| T-CHK-EXIT | Close CHK: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms | process | S |  | T-CHK-01, T-CHK-02, T-CHK-03, T-CHK-04, T-CHK-05, T-CHK-06, T-CHK-07 | .tasks/reports/CHK-exit.md (+1) | — | — | D-09, D-10 |
| T-OUT-01 | translate(): one interface returning per-declaration outcomes; DeclarationScope replaces EmitContext | translate | L |  | T-NAME-01, T-FLOW-01, T-P2-55, T-P2-56 | translate/src/**, cli/src/corpus.ts (+1) | C10.1, C10.3, C10.4, C10.5, C02.5 | — | D-05, D-10 |
| T-OUT-02 | Consumers read outcomes: source maps, corpus, drt, verify and scripts stop re-parsing Lean or deep-importing the translator | translate | M |  | T-OUT-01, T-VAL-04, T-P2-55 | translate/src/sourcemap.ts, translate/src/index.ts, cli/src/corpus.ts, cli/src/commands/drt.ts, cli/src/commands/verify.ts, cli/src/commands/translate.ts (+8) | C10.1, C10.2, C10.6, C05.3 | — | D-05, D-10 |
| T-OUT-03 | Backward functions as a mode of the main emitter; the dormant backward.ts is deleted | translate | L |  | T-OUT-01, T-BLT-08, T-P2-55 | translate/src/backward.ts, translate/src/translation.ts, translate/src/expr.ts, translate/src/stmt.ts (+2) | C05.6 | — | D-05, D-10 |
| T-OUT-EXIT | Close OUT: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms | process | S |  | T-OUT-01, T-OUT-02, T-OUT-03 | .tasks/reports/OUT-exit.md (+1) | — | — | D-05, D-10 |
| T-SRC-01 | The TSIR declaration lens: one alias resolver and type table for every package | front | M |  | — | tsir/src/decls.ts, tsir/src/index.ts, tsir/package.json, pnpm-lock.yaml (+1) | C11.3, C04.3 | — | D-09, D-04, D-10 |
| T-SRC-02 | Front ownership passes read the declaration lens: one primitive-kind set, one record and field lookup | front | S |  | T-SRC-01, T-FLOW-01 | front/src/effects.ts, front/src/ownership/local.ts, front/src/ownership/exact.ts, front/src/ownership/params.ts, front/src/lower/call-flows.ts | C11.2, C11.3 | — | D-09, D-10 |
| T-SRC-03 | value-sources.ts: one module decides which children become an expression's value | front | M |  | T-SRC-02 | front/src/value-sources.ts, front/src/effects.ts, front/src/ownership/local.ts (+1) | C11.1 | — | D-09, D-10 |
| T-SRC-04 | Freshness and unique ownership through value sources; every newly admitted shape agrees with Node | front | L | ★ | T-SRC-03, T-BLT-02, T-BLT-08, T-FLOW-11, T-P2-55 | front/src/ownership/local.ts, front/src/ownership/params.ts, front/src/lower/receiver-mutation.ts, front/src/value-sources.ts, goldens, corpus (+6) | C11.1, C11.4 | — | D-09, D-10 |
| T-SRC-EXIT | Close SRC: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms | process | S |  | T-SRC-01, T-SRC-02, T-SRC-03, T-SRC-04 | .tasks/reports/SRC-exit.md (+1) | — | — | D-04, D-09, D-10 |

## Migration path

1. **Now (planner, outside any task).** The D-10 record, the findings appends, epic README stubs and task stubs are written, and `node .tasks/tracker.mjs --write` renders `TRACKER.md`. Nothing outside `.tasks/` changes.
2. **Epic writers** expand each epic README and task body (Goal, Why, Findings addressed, Decision, Read first, Deliverables, Interface, Instructions, Tests replaced, Acceptance, Pitfalls, Out of scope). They re-run the tracker to zero errors.
3. **W0 claims:** T-BUG-01, T-BUG-02, T-BUG-05, T-TRK-01, T-SRC-01. T-BUG-04 follows T-P2-55, T-BUG-06 follows T-P2-56, and T-PIPE-01 follows T-P4-07.
4. **T-TRK-01 merges.** It adds cross-root edges, the H-13 row and PROTOCOL §14/§8, and deletes this tracker.
5. **The columns proceed in the orders of §6–§8.** Each `fulfils` pair is claimed and merged together.
6. **Epic exits, then T-TRK-EXIT.** T-PIPE-06 lands when H-13 is resolved; on rejection it is re-scoped per §4.

## Verification

- `node .tasks/tracker.mjs` exits 0: 78 tasks, 83 findings, 10 decisions valid. The only warning is that T-PIPE-06 waits on H-13.
- Coverage: every finding in `FINDINGS.md` is closed by at least one task, and T-TRK-EXIT's closure contains every finding-closing task (V5).
- V8: zero unordered overlaps among open `.tasks` tasks. V10: every overlap with T-P2-55, T-P2-56, T-P4-07 or T-PS-17 is a direct dependency.
- V6: each of the 8 `fulfils` targets has one owner, whose closure holds the target's prerequisites.
- One TSIR bump (T-BLT-06), one alias resolver (`decls.ts`), one `ALLOWED_AXIOMS` (the toolchain module), one `smt-analyze` bump (T-RUN-03). Epic exits re-check each of these with `rg`.

## Open risks

| Risk | Mitigation |
|---|---|
| **T-P2-55 stalls.** 15 tasks wait on it, including the whole translator column. | The PROTOCOL §5 stale-claim rule applies, and TRACKER §3 makes the stall visible. The tsir, front and VAL/drt chains, SRC, CHK-01…05, PIPE-01…03 and CLAIM-01 proceed without it. |
| **The serial translator column is on the critical path** (36 agent-days). | The column holds only work that shares files, and each task keeps the corpus byte-identical or lists its diffs. A writer may split an L task into ordered halves if they touch disjoint files, but may never interleave another epic inside REF → NAME → OUT (§6). |
| **H-13 is rejected.** | §4's alternative still closes C07.2, and no other task depends on T-PIPE-06. |
| **T-BUG-05 refuses corpus declarations** (census delta). | The refusals are sound (ADR-EL-012). The census delta is reported, and `//@ exact` stays the escape hatch. T-BLT-05 must keep T-BUG-05's tests unchanged. |
| **The catalogue diverges from today's tables.** | The T-BLT-01 parity test runs until T-BLT-09 deletes it. Only the known defects (C03.4, C03.8) may differ, each listed with its reason. |
| **An implementer finds a needed schema change** (§5). | Stop under PROTOCOL §10, propose a superseding decision, and sequence a separate minor after T-BLT-06. |
