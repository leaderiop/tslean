# REF — Declaration reference graph

**Goal.** One reference graph per translation (`packages/translate/src/program.ts`):
- keyed by declaration id and closed across modules;
- it answers every "who references what" question the translator asks: edges by kind, emit order, throwers, TSL-E507/E511 linking, imports, and external reach and uses;
- it is the only JSON walk over TSIR in the translator;
- each declaration is emitted exactly once per translation.

**Decision:** [D-05](../../decisions/D-05-translator-linking.md) (Decision 2–5, Migration step 2, Verification), reconciled by [D-10](../../decisions/D-10-reconciliation-and-task-graph.md) §6 (translator column), §10 (fulfils) and §12 (ids: D-05's REF-1 is T-BUG-04, REF-2 is T-REF-01).

## Findings

| Finding | Summary | Closed by |
|---|---|---|
| C02.1 | Six untyped walkers recompute "who references which declaration", each with its own rules | T-REF-01 |
| C02.2 | `moduleDependencies` ignores `var` references, so a module that is only read is never imported | T-REF-01 |
| C02.3 | Throwers and TSL-E507 are closed per module | T-REF-01 (fulfils `.plan` T-P2-34) |
| C02.4 | `externalReach` misses functions passed as values | T-REF-01 |
| C02.5 | Each declaration is emitted up to three times | T-REF-01 (per translation) + T-OUT-01 (structural) |
| C10.3 | `translatorRefusals` re-runs emission to learn refusals | T-REF-01 + T-OUT-01 |

B4 (bare-name collisions) is the live bug of this area. It is fixed first by [T-BUG-04](../BUG/README.md), and its regression tests guard this epic unchanged.

## Tasks

| Task | Size | Pri | What |
|---|---|---|---|
| [T-REF-01](tasks/T-REF-01-program-reference-graph.md) | L | soundness | `program.ts`: index, edges, emit order, throwers, `link`, imports, external reach; the six walkers and per-module paths deleted; single emission; fulfils T-P2-34 |
| [T-REF-EXIT](tasks/T-REF-EXIT-ref-exit.md) | S | | the exit gate, deletion check, test replacement and glossary |

```mermaid
flowchart LR
  P255["T-P2-55 (.plan, in flight)<br/>qualified references"]:::plan
  BUG04["T-BUG-04<br/>id-keyed use closure"]:::ext
  REF01["T-REF-01<br/>program reference graph"]
  REFX["T-REF-EXIT"]
  P234["T-P2-34 (.plan)<br/>cross-module refusals"]:::plan
  NAME01["T-NAME-01"]:::ext
  TRKX["T-TRK-EXIT"]:::ext
  P255 --> BUG04 --> REF01
  P255 --> REF01
  REF01 -. fulfils .-> P234
  REF01 --> REFX --> TRKX
  REF01 --> NAME01
  classDef plan fill:#eef,stroke:#88a
  classDef ext fill:#f6f6f6,stroke:#aaa,stroke-dasharray: 3 3
```

## Sequencing
- **Translator column** (D-10 §6), for `packages/translate/src/**`, `packages/translate/test/**`, the Lean corpus and `cli/src/corpus.ts`:

  **T-P2-55 → T-BUG-04 → T-REF-01 → T-NAME-01 → T-OUT-01** → { T-OUT-02 ∥ T-FLOW-05 → T-VAL-05 → T-CHK-06 → T-BLT-07 → T-FLOW-06 → T-BLT-08 → T-OUT-03 } → T-PIPE-06.
- **Nothing is interleaved inside the chain.** No other epic's translator work may land between T-REF-01 and T-OUT-01; D-05 recommends "before REF-2 or after OUT-1". The tracker enforces this through `depends_on` and touch overlap (V8).
- **In-flight wait.** T-P2-55 is claimed by `claude-impl-p255` (branch `tsl/T-P2-55-qualified-references`, in review). REF waits for it to merge (D-01 R-inflight, V10), then re-reads the merged code: D-05 relies on T-P2-55's behaviour, not its names.
- **Paired merge.** `fulfils: T-P2-34`: claim and merge the two tasks together (D-01 §3). The reviewer re-runs T-P2-34's acceptance.

## Expected CCRs
- **None required.** T-P2-55 (CCR-EL-179) already rewords spec 008 for cross-module TSL-E507.
- **Conditional CCR.** If the merged spec 008 row still says "of the same module", T-REF-01 rewords it and reserves a CCR (spec 008 is append-only, PROTOCOL §8).
- **Census.** Census counts do not change: no corpus declaration is refused, and the corpus stays byte-identical. So there is no spec 013 change.

## Exit gate (T-REF-EXIT)

Measured on `main` from D-05 §Verification:

| # | Check | Target | Command |
|---|---|---|---|
| 1 | Soundness regressions | B4 probes, T-P2-55 cross-module tests unchanged and passing | `pnpm vitest run packages/translate/test/name-collision.test.ts packages/translate/test/cross-module-ref.test.ts packages/cli/test/cross-module-ref.test.ts` |
| 2 | Behaviour preserved | Corpus byte-identical; order-independent | `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`; `node --experimental-strip-types scripts/check-determinism.mjs --lean` |
| 3 | One enumeration | JSON walks over TSIR only in `program.ts` | `rg -n "Object\.values\((view\|value)\|JSON\.stringify\([a-zA-Z]+, \(_?k" packages/translate/src` |
| 4 | Walkers deleted | 0 hits | the deletion-check `rg` in T-REF-EXIT |
| 5 | Single emission | one emitter entry per declaration per translation | `pnpm vitest run packages/translate/test/program.test.ts -t "one emission per declaration"` |
| 6 | C02.2 and C02.4 red→green | the read-only-import and value-edge external-reach cases pass (and failed before) | `pnpm vitest run packages/translate/test/program.test.ts` |
| 7 | T-P2-34 | `done`, with the paired handoff | `grep '^status: done$' .plan/phases/P2-translator/tasks/T-P2-34-*.md` |

## Risks
| Risk | Mitigation |
|---|---|
| T-P2-55 stalls (15 tasks wait on it) | The PROTOCOL §5 stale-claim rule; TRACKER §3 makes the wait visible |
| The fresh-counter order shifts under single emission | Emit constants, then functions in emit order per module; the corpus is byte-identical after every commit |
| The serializer enumeration misses a new id-carrying field | A schema guard test: every string field matching the id grammar must be in the enumeration table (D-05 Open risks) |
| Transitional exports linger | Each is a one-line view with `@deprecated transitional`; T-OUT-01/T-OUT-02 delete them and T-OUT-EXIT checks |
