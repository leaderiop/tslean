# SRC — Value sources

**Goal.** One module owns "which children become this expression's value". `packages/front/src/value-sources.ts` gives a one-level `valueShape`, exhaustive over the 22 TSIR expression kinds, and four derived queries: `valueRoots`, `isFreshStorage`, `isUniquelyOwned`, `identitySources`. It replaces seven helpers that each answered the question differently:
- `local.ts`: `isAllocation`, `contentsOf`, `scanExpr`;
- `receiver-mutation.ts`: `isFreshTemporary`;
- `params.ts`: `isFreshAllocation`;
- `exact.ts`: `flowExact` (via T-FLOW-10);
- `effects.ts`: `valueFlow`.

Underneath it, one TSIR **declaration lens**, `packages/tsir/src/decls.ts`, is the single alias, record and field resolver and type table for **every** package. It replaces seven alias walkers with three cycle policies.

**Decision:** [D-09](../../decisions/D-09-checker-adapter-and-value-sources.md) ("SRC: Option X + Option T1"), with D-04's `TypeTable` folded into the same lens by [D-10](../../decisions/D-10-reconciliation-and-task-graph.md) §1–§2 and §7.

**ADR:** ADR-EL-012 (Tier-1 ownership). The epic may *widen* acceptance only where each newly accepted shape is shown to agree with JavaScript. No human gate.

## Findings

| Finding | Summary | Closed by |
|---|---|---|
| C11.1 | Seven places decide which subexpressions pass a value through, each differently | T-SRC-03 (module; `valueFlow`, `contentsOf` migrated) · T-SRC-04 (the freshness predicates, `scanExpr`) · T-FLOW-10 (`flowExact`, FLOW epic) |
| C11.2 | The primitive-kind set is declared four times | T-SRC-02 |
| C11.3 | Alias, record and field lookups are duplicated in front (and beyond) | T-SRC-01 (the lens) · T-SRC-02 (front copies); non-front copies via C04.3 (VAL) |
| C11.4 | The helpers disagree, so sound programs are refused (`const t = c ? [] : []; t.push(1)`) | T-SRC-04 |
| C11.5 | `declaredHolder` and `primitiveDeclaration` in `lower/expr.ts` are hand-written alias lookups outside the lens | T-SRC-05 |
| C11.6 | `renderWrapperType` walks aliases with a `depth > 8` cut-off, so a chain of nine renders `unknown` in the spec wrapper | T-SRC-05 |
| C11.7 | A comment in `value-sources.ts` names the deleted `valueFlow`, so the deletion `rg` hits | T-SRC-05 |
| C04.3 (shared with VAL) | Alias resolution implemented five times; the tsir copy does not follow aliases | T-SRC-01 creates the resolver; T-VAL-03/04/05 migrate onto it |

## Tasks

| Task | What | Size |
|---|---|---|
| [T-SRC-01](tasks/T-SRC-01-declaration-lens.md) | `@ts-lean/tsir` `decls.ts`: lens and `TypeTable`, cycle-safe, property-tested; `fast-check` tsir devDependency | M |
| [T-SRC-02](tasks/T-SRC-02-front-reads-lens.md) | Front ownership passes read the lens; four primitive sets and two lookup families deleted; byte-identical | S |
| [T-SRC-03](tasks/T-SRC-03-value-sources-module.md) | `value-sources.ts`; `valueFlow`/`contentsOf`/live-view helpers migrated; byte-identical; the single built-in fact reader | M |
| [T-SRC-04](tasks/T-SRC-04-freshness-through-sources.md) ★ | Freshness and unique ownership through value sources; every newly admitted shape has a front test, Node agreement and DRT; spec 007 | L |
| [T-SRC-05](tasks/T-SRC-05-front-finishes-one-alias-resolver.md) | Exit residuals R1, R2, R4: `declaredHolder`, `primitiveDeclaration` and `renderWrapperType` read the lens (no alias walk, no alias depth cut-off); a comment stops naming `valueFlow`; behaviour-preserving for every repository input | M |
| [T-SRC-EXIT](tasks/T-SRC-EXIT-src-exit.md) | Exit gate, deletion check, test replacement, glossary | S |

★ `priority: critical-path` (soundness-bearing: it widens an ownership rule).

## Known limits (residuals of the SRC exit report, filed 2026-10-07)

`.tasks/reports/SRC-exit.md` section 6 listed six residuals. R1 (hand-written alias lookups in `lower/expr.ts`), R2 (the `depth > 8` alias walk of the spec wrapper) and R4 (a comment naming `valueFlow`) are filed as **T-SRC-05**, and **T-SRC-EXIT depends on it**: the epic does not close with D-10's "one alias resolver" literally false in the front. Two residuals have no task and are accepted (recorded limits of D-09, stated in T-SRC-05's Decision 5): **R5**, TSL-E300/E301 admissions have no Lean-vs-Node row because production lowering refuses a mutation of a local or a parameter (the Node-claim fixture tests and the DRT run are their evidence); **R6**, `isUniquelyOwned` stays conservative on primitive-element copies (`touch(xs.slice())`), the sound direction, to be widened only with a probe per shape. **R3** (type folds in `translate`, `drt`, `tsir` and `front/types.ts` that treat `alias` as one case, with their own cycle sets) was examined by the exit implementer and is not a resolver: no task.

## Task graph

```mermaid
flowchart TD
  SRC01[T-SRC-01 declaration lens]
  SRC02[T-SRC-02 front reads the lens]
  SRC03[T-SRC-03 value-sources.ts]
  SRC04[T-SRC-04 freshness through sources ★]
  EXIT[T-SRC-EXIT]
  FLOW01[T-FLOW-01 walker into tsir] --> SRC02
  SRC01 --> SRC02 --> SRC03 --> SRC04
  BLT02[T-BLT-02 ownership facts from the catalogue] --> SRC04
  BLT08[T-BLT-08 constructor forms] --> SRC04
  FLOW11[T-FLOW-11 total opaque relation] --> SRC04
  P255[T-P2-55 .plan, in flight] --> SRC04
  SRC04 --> SRC05["T-SRC-05<br/>front finishes one resolver (R1, R2, R4)"]
  SRC05 --> FLOW17["T-FLOW-17"]
  SRC05 --> BLT23["T-BLT-23"]
  SRC01 & SRC02 & SRC03 & SRC04 & SRC05 --> EXIT
  SRC01 --> BLT01[T-BLT-01 catalogue]
  SRC01 --> VAL02[T-VAL-02 strict decoders]
  SRC01 --> VAL03[T-VAL-03 ValueCodec]
  SRC02 --> FLOW04[T-FLOW-04 exactness reads sites]
  SRC02 --> CHK02[T-CHK-02 detached mapping]
  SRC03 --> FLOW10[T-FLOW-10 flowExact on identitySources]
  SRC03 --> BLT02
  EXIT --> TRKEXIT[T-TRK-EXIT]
```

## Sequencing

- **T-SRC-01 is wave 0** and depends on nothing. VAL (codec, drt, smt, translator oracle) and BLT (the catalogue) build on the lens, so it lands early.
- **T-SRC-02 and T-SRC-03 preserve behaviour.** Goldens, corpus and census stay byte-identical, which is why they can run early in the front column. They sit between T-FLOW-01 and T-FLOW-04 on `exact.ts`, and before T-BLT-02 on the ownership files.
- **T-SRC-04 widens acceptance.** It runs last in the front column (after the catalogue facts, T-BLT-02; constructor forms, T-BLT-08; and T-FLOW-11), so its probes run against the final lowering, and it is the last writer of the goldens, spec 007 and the census (D-10 §7).
- **Shared files** (D-10 §7):

  | File | Order |
  |---|---|
  | `ownership/exact.ts` | BUG-05 → FLOW-01 → **SRC-02** → FLOW-04 → FLOW-10 → BLT-02 → BLT-05 → FLOW-06 → **SRC-04** (its `isFreshTemporary` call) |
  | `ownership/local.ts` | FLOW-01 → **SRC-02** → **SRC-03** → BLT-02 → **SRC-04** |
  | `ownership/params.ts` | FLOW-01 → **SRC-02** → BLT-02 → **SRC-04** |
  | `effects.ts` | FLOW-01 → **SRC-02** → **SRC-03** → BLT-02 → **SRC-04** |
  | `lower/receiver-mutation.ts` | FLOW-01 → BLT-02 → **SRC-04** |
  | `lower/call-flows.ts` | **SRC-02** → CHK-02 → CHK-04 → FLOW-08 → FLOW-11 |
  | `value-sources.ts` | **SRC-03** → BLT-02 (catalogue-backed `resultRelation`) → **SRC-04** → **SRC-05** (one comment) |
  | `lower/expr.ts` | **SRC-05** → FLOW-17 → BLT-24, CHK-13, CHK-25 |
  | `specs.ts` | **SRC-05** → BLT-23 → TRK-15 |

## Expected CCRs

- **T-SRC-01…03:** none (behaviour-preserving).
- **T-SRC-04:** spec 007 (§1 terms *fresh storage*/*uniquely owned*; §4 and §4a fresh-shape lists). One CCR, reserved at claim.

## Exit gate (T-SRC-EXIT, from D-09 "Verification" and D-10 "Verification")

- **One primitive-kind set, one alias resolver:** a multiline `rg` for the eight-kind `new Set([…])` matches only `packages/tsir/src/decls.ts`, and no `unaliased`/`recordOf`/`recordsOf`/`resolveDecl`/`resolveAlias`/`resolveType` definition exists outside it.
- **Value sources are total:** `value-sources.test.ts` has an entry for each of the 22 kinds, and deleting a `case` fails to compile.
- **Behaviour:** byte-identity recorded for T-SRC-02/03; after T-SRC-04, every census and golden delta is a newly *accepted* shape backed by a Node-vs-Lean row and a clean `ts-lean drt`, with no unexplained newly *refused* declaration.
- **Deleted:** `valueFlow`, `contentsOf`, `liveViewRoot`, `resultSharesReceiverSlots`, `isAllocation`, `isFreshTemporary`, `isFreshAllocation`, `holdsSharedValue`, `chainsFresh` and the four `PRIMITIVE_*` sets.

## Risks

| Risk | Mitigation |
|---|---|
| T-SRC-04's widening is unsound somewhere | One Node-vs-Lean probe per admitted shape, the DRT gate, and a position sweep over every TSIR expression position (D-09 Open risks). A disagreement reverts that shape; it is never waived. |
| T-SRC-03 silently changes an outcome | A throwaway parity probe (old helpers vs new projections, over every golden expression and every position probe) runs before the old helpers are deleted. Every divergence either keeps the old answer through a named conservative clause (removed with a probe in T-SRC-04) or is fixed. Goldens, corpus and census `cmp`. |
| VAL builds a second alias resolver | D-10 §1 fixes one module; T-SRC-01 creates it in wave 0 with the interface VAL consumes (`DeclTable` accepts tsir's `ValueTypeContext`). |
| The census baseline on `main` is stale (T-P0-64) | Every comparison is against a claim-point run, never the committed file. |
