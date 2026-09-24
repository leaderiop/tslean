# Getting Started

Prerequisites (CI runs exactly these — see `.github/workflows/check.yml`):

- Node 24 + pnpm
- Go ≥ 1.27 and a microsoft/TypeScript checkout (the TS 7 Go parser bridge):
  `TSC_CHECKOUT="$HOME/TypeScript" sh scripts/build-tsgoparse.sh`
- elan (Lean) — the toolchain is pinned in `lean-toolchain`

Install: `pnpm install --frozen-lockfile`.

## The loop in one minute

```sh
node --experimental-strip-types src/cli.ts extract fixtures/apps/payment-service.ts
node --experimental-strip-types src/cli.ts emit fixtures/golden/payment-service.elir.json
node --experimental-strip-types src/cli.ts check fixtures/apps/payment-service.ts --proof proof/Proof/PaymentIdempotency.lean
```

`check` = extract → lower → concatenate (generated Lean + optional prelude +
your proof file) → one `lean` invocation → verdict report on stdout:

- `status: "PROVEN"`, `gate: "pass"` — every theorem holds, axioms audited,
  exit 0
- anything else — exit 2 with diagnostics remapped to the offending file and
  line (generated model / prelude / your proof)

## Author a proof

Proof files are hand-authored, top-level Lean, opened over the generated
namespace:

```lean
open EL.PaymentService

theorem receipt_is_deterministic
    (state : PaymentState) (pid : String) (r1 r2 : PaymentOutcome)
    (h1 : processPayment state pid = r1) (h2 : processPayment state pid = r2) :
    r1.receipt = r2.receipt := by
  rw [h1, h2]
```

Conventions: `sorry` is a CI error (`sorryAx` fails the axiom audit); shared
lemmas go in `lean/EffectLean/Core.lean` and ride via `--prelude`; contracts
and witnesses follow [EL-PROC-03](../spec/process/003-contract-guide.md).

## The gate

`pnpm check` is the whole definition of done — registries, subset rules,
CCR chain, the contract gate, 13 Lean proof legs, determinism, and the test
suite. CI runs this command and nothing else. If your change touches the
extractor, the emitter, a fixture, or a proof, the chain decides.
