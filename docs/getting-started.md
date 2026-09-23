# Getting Started

Verify a business invariant of a small TypeScript/Effect program: extract it
to an IR, emit core-Lean, and prove a property about it with the Lean kernel.

## Prerequisites

| Tool | Version | Notes |
| --- | --- | --- |
| Node.js | ≥ 22 | the pipeline runs on strip-types, no build step |
| pnpm | latest | workspace + dependency management |
| Lean | 4.34.0 | via [elan](https://lean-lang.org/lean4/doc/setup.html) — the repo's `lean-toolchain` pin governs automatically |
| Go | 1.27 | only to build the parser bridge once |
| microsoft/TypeScript checkout | pinned commit | the TS 7 Go parser lives in its `tsc/` module; default sibling path `../TypeScript` |

## Setup

```sh
pnpm install
sh scripts/build-tsgoparse.sh          # builds tools/tsgoparse/tsgoparse
lean --version                         # elan resolves 4.34.0 from ./lean-toolchain
```

## The five-minute tour

```sh
# 1. Extract a corpus app to ELIR (elir/0) — deterministic, byte-stable
node --experimental-strip-types src/cli.ts extract fixtures/apps/ledger-service.ts

# 2. Emit core-Lean (no Mathlib) — compiles with plain `lean`
node --experimental-strip-types src/cli.ts emit fixtures/golden/ledger-service.lean > /tmp/Ledger.lean

# 3. Prove an invariant over the generated model
node --experimental-strip-types src/cli.ts check fixtures/apps/ledger-service.ts \
  --proof proof/Proof/TransferSafety.lean

# 4. Generate the verification report (§17 P4 fields)
node --experimental-strip-types src/cli.ts report fixtures/apps/ledger-service.ts \
  --proof proof/Proof/TransferSafety.lean --validate --out /tmp/reports
```

A passing `check` prints an `el-check/0` report: every theorem with its status
(`PROVEN`) and its exact axiom base (`sorryAx` can never hide — the gate
rejects it). A failing extraction prints a typed diagnostic (`E0xx`,
source position) — see [unsupported-features.md](./unsupported-features.md).

## What is verified

Three corpus programs with 22 proved invariants: payment idempotency (a
stored key can never double-charge), transfer conservation (totals preserved
for any n-account ledger, any sequence), authorization (only granted users
succeed; denial is typed). The assumption register — what the proofs take as
given — is part of every verification report. See
`.reports/dpg1/assumption-register.md` for the Phase-0 register.

## Next

- [Supported Effect API](./supported-effect-api.md) — what the dialect accepts
- [Unsupported Features](./unsupported-features.md) — what is rejected, and why
- [Troubleshooting](./troubleshooting.md) — diagnostics, sorryAx, proofs that will not close
- [CLI reference](./cli.md) — every command and flag
