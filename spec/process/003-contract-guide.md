# Authoring Port Contracts and Specs (EL-PROC-03)

The Effect-native specification workflow, end to end: what to write, where
it lives, and what the gate demands. Every step below is enforced by a
checker — this guide describes the workflow the checkers implement
(CCR-EL-043/044/045/046; EL-COUNCIL-07-SVC §5).

## The layers

| Layer | File | Authored by | Gate |
|---|---|---|---|
| Contract artifact | `Contracts/<name>.json` | architect + client risk owner (reviewed) | `effect-lean contract` |
| Program | `fixtures/apps/<stem>.ts` | developer (Effect) | `effect-lean check` |
| Spec module + obligations | `proof/Proof/<Stem>.lean` | FM engineer | `effect-lean check` (witness gate, CCR-EL-045) |
| Differential rows | `tests/differential/<stem>.differential.test.ts` | developer | vitest |

## 1. Declare the port (TypeScript)

```ts
export interface GatewayService {
  charge(paymentId: string, amount: number): Effect.Effect<GatewayResult, string>
}
export const Gateway = Context.Service<GatewayService>("Gateway")
```

Rules: methods must be `Effect.Effect<T>` (total op) or `Effect.Effect<T, E>`
(error-carrying — the declared channel folds into the consuming function's E).
Annotate consuming functions with the 3-arg form `Effect.Effect<A, E, R>`;
the extractor ignores R (requirements are carried structurally by the
`portCall` nodes).

## 2. Index the artifact (`src/report.ts` → `CONTRACT_INDEX`)

One row per fixture stem. A fixture that abstracts the boundary without the
port dialect (legacy shape) may still index the artifact — the contract gate
reports it `linked: false`.

## 3. Author the spec module (`proof/Proof/<Stem>.lean`)

Top-level file, `open EL.<Stem>`. One `def <Svc>.Spec : Prop` per contract
clause set, then the program theorems, then the witness.

```lean
def Gateway.Spec (gw : Gateway String) : Prop :=
  ∀ p a r log, gw.charge p a = Except.ok r → chargedOnce log p = 0 → chargedOnce (log ++ [(p, a)]) p = 1

theorem stubGateway_spec : Gateway.Spec stubGateway := by …
```

Discipline (CCR-EL-044): clauses needing call history take an explicit ghost
parameter (the log); program theorems never mention the ghost device — only
witness lemmas do. A spec that no theorem consumes is ceremony — delete it
(check-ccr's rule, applied to contracts).

## 4. Witness or block (CCR-EL-045)

Every `def <Svc>.Spec` must be discharged by a proven theorem named
`*<svc>*_spec` — a concrete instantiation. No witness, no green gate: an
unsatisfiable contract proves anything.

## 5. Mirror the rows differentially

Every stub theorems asserts, the TS side asserts through real Effect
(`tests/differential/`), row-for-row. The contract artifact arbitrates
divergence: fix the stub, the theorem, or the artifact — never the
assertion.

## 6. Register the artifact's reliance

`effect-lean contract <fixture>` (CCR-EL-046) is the boundary gate: an
uncontracted port blocks, drifted ops block, an unresolvable witness blocks.

`effect-lean report` prints `externalContracts` from the index; `effect-lean
check` prints the `contracts` reliance table (which contract hypotheses each
theorem consumed). A GxP reviewer reads those two fields — keep them true.
