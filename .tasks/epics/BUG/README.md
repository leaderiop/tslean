# BUG — Confirmed bugs

**Goal.** Fix the confirmed live defects, each with a regression test at a public interface that the later deepening keeps. There are four from the architecture review (B1–B4) and three found by the decisions: the R-Exact reflective-read gap, the dead TSL-E310 realm refusals, and the incomplete externals register. Each fix is small and local. The epic that later deepens the same code deletes the patched path but keeps the test (replace, don't layer).

**Decisions:** D-01 §4 (bugs first), D-10 §3 (the scope split against the epics' first tasks), plus the decision that owns each bug's area: D-06 (B1), D-07 (B2), D-04 (B3), D-05 (B4), D-03 (the reflective reads, the realm refusals and the externals register).

## Findings

| Finding | Summary | Task | Later owner of the code |
|---|---|---|---|
| B1 | `ts-lean analyze` crashes on a bigint post-state (`runTs` encodes outside `try`) | T-BUG-01 | T-RUN-01 deletes `runTs` and keeps the CLI test |
| B2 | `analyze` skips type-valid extraction (ADR-EL-006) | T-BUG-02 | T-PIPE-04 (`extractTypeValid` becomes structurally the only extraction) |
| C07.9 | `analyze` derives the project root with a regex | T-BUG-02 | T-PIPE-04 (`projectLayout`) |
| B3 | `"NaN"`, `"+Inf"` and `"-Inf"` strings do not round-trip in tsl-value/0 | T-BUG-03 (fulfils T-P4-12) | T-VAL-01 (DRT workarounds), T-VAL-02 (one string kind) |
| C04.1 | Consumers patch around B3 | T-BUG-03 (the `analyze` part) | T-VAL-01 (the `drt` part, after T-P4-07) |
| B4 | Bare-name callee and use closures (TSL-E507, thrower ε, `partial_fixpoint`) | T-BUG-04 | T-REF-01 (the program reference graph) |
| C03.9 | Reflective reads (`Object.hasOwn`, `Reflect.has`, …) on non-exact values extract | T-BUG-05 | T-BLT-05 (catalogue `reflects` facts) |
| C03.10 | TSL-E310 is never enforced, and the table is keyed by text | T-BUG-05 (fulfils T-P3-12) | T-BLT-05 (catalogue `realm` facts) |
| C03.12 | The externals register omits registered opaque calls | T-BUG-06 | T-BLT-03 (lowering from the catalogue) |

All BUG tasks are `priority: critical-path` (soundness-bearing, D-01 §1).

## Task graph

```mermaid
flowchart LR
  subgraph BUG
    B01[T-BUG-01<br/>runTs total outcome]
    B02[T-BUG-02<br/>analyze type-valid]
    B03[T-BUG-03<br/>canonical sentinel strings]
    B04[T-BUG-04<br/>id-keyed use closure]
    B05[T-BUG-05<br/>reflective reads + TSL-E310]
    B06[T-BUG-06<br/>externals register]
    BX[T-BUG-EXIT]
  end
  P255([.plan T-P2-55<br/>in flight]) --> B04
  P256([.plan T-P2-56<br/>in flight]) --> B06
  B02 --> B03
  B05 --> B06
  B01 & B02 & B03 & B04 & B05 & B06 --> BX
  B03 -. fulfils .-> P412([.plan T-P4-12])
  B05 -. fulfils .-> P312([.plan T-P3-12])
  B01 --> RUN01[T-RUN-01] & VAL04[T-VAL-04]
  B03 --> VAL01[T-VAL-01]
  B04 --> REF01[T-REF-01]
  B05 --> FLOW01[T-FLOW-01] & BLT05[T-BLT-05] & CHK04[T-CHK-04]
  B06 --> FLOW01 & BLT03[T-BLT-03]
  B04 -. T-TRK-01 edge .-> P2X([.plan T-P2-EXIT])
  B01 & B02 -. T-TRK-01 edge .-> PSX([.plan T-PS-EXIT])
  BX --> TRKX[T-TRK-EXIT]
```

## Sequencing

- **Wave 0.** T-BUG-01, T-BUG-02 and T-BUG-05 are eligible immediately, and their files do not overlap.
- **T-BUG-03** follows T-BUG-02 only because both edit `packages/cli/src/commands/analyze.ts` (D-10 §8: BUG-02 → BUG-03 → VAL-02 …).
- **T-BUG-04** waits for the in-flight `.plan` T-P2-55. It is the first translator task after it (D-10 §6: T-P2-55 → T-BUG-04 → T-REF-01 → …).
- **T-BUG-06** waits for the in-flight T-P2-56 (`lower/module.ts`), and for T-BUG-05, because they share `fixtures/golden/tsir/**` (D-10 §7).
- **Files BUG may not touch.** It never edits files held by in-flight claims: `drt/src/run.ts` and `arbitrary.ts` (T-P4-07), `smt/src/reify.ts` (T-PS-17), `translate/src/**` before T-P2-55 merges, and `front/src/lower/module.ts` before T-P2-56 merges. The parts of a bug fix that need those files moved to their epics: T-VAL-01 (drt workarounds) and T-RUN-01 (reify).

## Expected CCRs

| Task | Spec | Change |
|---|---|---|
| T-BUG-03 | 009 drt-encoding (rev 1.3) | The canonical `{utf16}` rule for sentinel-spelled strings, the version policy, and a §8.4 note |
| T-BUG-05 | 007 ownership §6/§10, 008 diagnostics | The reflective reads that require exactness; TSL-E310 produced, by origin |
| T-BUG-06 | 005 TSIR §2 | `externals` = exactly the `extCall` ids of the kept declarations |

T-BUG-01, T-BUG-02 and T-BUG-04 change no normative text.

## Exit gate (T-BUG-EXIT)

- Every reproduction (B1–B4, C03.9, C03.10, C03.12, C07.9) is re-run on `main` and shown fixed, quoting the red run from each task's handoff.
- The deletion checks are empty: `extractProgram` in `analyze.ts`, `unambiguous`, `declUses`, `REFLECTED_OPERATIONS`/`reflectedOperationRefusal`, and the registry test in `collectExternals`.
- Each regression test exists at its interface, and the table names the later task that must keep it unchanged.
- The `fulfils` targets T-P4-12 and T-P3-12 are `done`.
- The glossary gains: canonical sentinel spelling, externals register, reflective read, realm-refused operation.
- The report is `.tasks/reports/BUG-exit.md`.

## Risks

| Risk | Mitigation |
|---|---|
| T-P2-55 or T-P2-56 stalls, holding T-BUG-04 and T-BUG-06 | PROTOCOL §5 stale-claim rule; `.tasks/TRACKER.md` §3 shows the wait. The other four bugs are independent. |
| T-BUG-05 refuses corpus or qadi declarations (census drop) | The refusals are sound (ADR-EL-012). The delta is reported, and `//@ exact` remains the escape hatch (D-10 "Open risks"). |
| A BUG fix and the later deepening disagree | Each regression test sits at an interface the deepening keeps, and the epic task lists it under "Kept unchanged". |
