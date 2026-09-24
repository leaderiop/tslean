# Effect Lean — Documentation v1 (DP-M14)

The feasibility toolchain: extract a supported TypeScript/Effect subset into
ELIR, lower it to Lean 4, and carry machine-checked proofs of business
invariants.

| Guide | Read when |
|---|---|
| [Getting Started](./getting-started.md) | first extraction → proof → check loop |
| [Supported Effect API](./supported-effect-api.md) | what the extractor recognizes (version-gated) |
| [Unsupported Features](./unsupported-features.md) | what is refused, and with which diagnostic |
| [Troubleshooting](./troubleshooting.md) | a gate failed, a proof went UNPROVEN, a diagnostic fired |

Toolchain truth lives in `spec/` (the normative documents); these guides are
projections of it — when they disagree, `spec/` wins and the guide gets
fixed. The gate-enforced workflow (contracts, spec modules, witnesses) is
described in [spec/process/003-contract-guide.md](../spec/process/003-contract-guide.md).
