# Troubleshooting

> [!NOTE]
> This guide covers the legacy effect-lean pipeline (`src/cli.ts check`). For ts-lean, `verify` names the failing step, file and TypeScript declaration (see [Getting started](./getting-started.md#4-when-a-proof-does-not-check)), and every `TSL-E` code is explained in [spec/components/008-tsl-diagnostics.md](../spec/components/008-tsl-diagnostics.md).

Diagnostics are remapped to their source: a failing `check` prints the Lean
error with the offending file (generated model / prelude / your proof), the
line, and a hint. Read the `[bracketed]` tail of each line first.

## `check` exits 2 — where do I look?

1. `[generated model …]` — the emitted Lean broke: your fixture extraction
   produced something the one-rendering rule can't lower. Usually a fresh
   node kind or an iface shape change. Compare against the golden:
   `cli emit fixtures/golden/<stem>.elir.json | diff - fixtures/golden/<stem>.lean`.
2. `[<proof>.lean:<line> | at: <source>]` — your proof broke. The hint
   repeats the exact source line. If the goal is FALSE, fix the statement,
   not the tactic.
3. `gate: sorryAx detected` — an unsolved goal became `sorry`; the axiom
   audit rejects it. Never ship sorry.
4. `spec-gate: <Svc>.Spec has no proven witness` — declared a contract
   without a concrete instantiation theorem (CCR-EL-045). Add
   `theorem <stub><Svc>_spec : <Svc>.Spec <stub> := …`. An unsatisfiable
   contract proves anything — this gate exists so contracts stay honest.
5. `contract` gate: `uncontracted port`, `artifact drifted`, `witness
   theorem … not found` — run `effect-lean contract <fixture>` and reconcile
   the artifact in `Contracts/` (EL-PROC-03 walks the reconciliation).

## Extraction diagnostics (E0xx)

Each code has a rule row in
[spec/subset/002-supported-subset-v1.md](../spec/subset/002-supported-subset-v1.md)
— the diagnostic text names the construct and the nearest supported form.
`E020` on a service receiver usually means the receiver identifier was never
bound via `yield* Tag` and is not a tag itself. `E046`/`E047` are svc-0 port
form rules (see [Supported Effect API](./supported-effect-api.md)).

## "Why does my subtraction theorem hold?" — the `number` → `Nat` model

Because `number` lowers to Lean `Nat` (SUB-R-018) and `Nat` subtraction
saturates at 0: the model can never go negative, so conservation and
non-negativity theorems hold where real TypeScript overdrafts (EV-04: the
same ledger transfer yields −2 in TS, 0 in the model). Fractions, `NaN`
and `Infinity` are outside the model entirely — theorems over `Nat` say
nothing about them. Every verification report whose fixture uses
`number` declares this as the `ASM-NUM-NAT` assumption (CCR-EL-110); the
checked replacement is the JsNum model (P1/P2). If `pnpm check` fails
with "without a declared ASM-NUM-NAT assumption", the fixture's
`fixtures/assumptions/<stem>.json` lost its entry — restore the entry
rather than weakening the gate.

## `lake build EffectLean` fails

The prelude (`lean/EffectLean/Core.lean`) is shared by `--prelude` legs.
If your proof moved a lemma, grep the other proof files before renaming —
`spec/scripts/check-links.mjs` does not reach Lean identifiers, but the gate
chain will catch the break on the affected leg.

## Proof regressions after extractor changes

Extractor/emitter changes are controlled changes: record a CCR
(`spec/README.md` Document History), regenerate goldens
(`cli extract --out fixtures/golden/<stem>.elir.json` then `cli emit`), and
let the chain tell you which legs moved. All golden `.lean` files must stay
byte-identical unless the change is a deliberate dialect evolution — in that
case the golden diff IS the review artifact.

## Still stuck

The negative suite (`spec/scripts/extraction-dashboard.ts`) shows every
refusal firing correctly; the CCR history documents every dialect decision.
If a diagnostic's rule row contradicts the behavior, that is a bug — file it
against the subset doc first, the code second.
