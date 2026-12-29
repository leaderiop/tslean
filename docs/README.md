# Documentation

ts-lean translates ordinary TypeScript into Lean 4, so that properties of the
code can be proved and checked by the Lean kernel. Start with the
[project README](../.github/README.md) for an overview.

## ts-lean

| Guide | Read it when |
|---|---|
| [Getting started](./getting-started.md) | you want a first PROVEN theorem about your own TypeScript |
| [CLI reference](./cli.md) | you need a flag, an exit code or a report format |
| [Unsupported features](./unsupported-features.md) | something is refused: an example for each code, why, and what to write instead |
| [Construct coverage](../spec/components/016-construct-coverage.md) | you want to know whether a TypeScript construct is supported |
| [Diagnostics](../spec/components/008-tsl-diagnostics.md) | a `TSL-E` code fired and you want the rewrite it suggests |

The normative documents live in [`spec/`](../spec/README.md). These guides
are projections of them: when they disagree, `spec/` wins and the guide gets
fixed.

## Legacy effect-lean

These guides cover the original effect-lean pipeline (`src/cli.ts`, ELIR,
`lean/EffectLean`), which stays in the repository until the cut-over phase
removes it.

| Guide | Read it when |
|---|---|
| [Supported Effect API](./supported-effect-api.md) | what the legacy extractor recognizes |
| [Unsupported features](./unsupported-features.md#the-legacy-effect-lean-dialect), last part | what the legacy dialect refuses, and with which `E0xx` diagnostic |
| [Troubleshooting](./troubleshooting.md) | a legacy `check` failed |
| [Effect Lean expliqué de zéro](./QA.md) (French, [HTML](./QA.html)) | an introduction to Lean and formal proof, from scratch |
| [Pilot charter: qadi](./pilot-charter-qadi.md), [template](./pilot-charter-template.md), [G3 attestations](./g3-attestations.md) | the gate G3 pilot record |

The gate-enforced workflow (contracts, spec modules, witnesses) is described
in [spec/process/003-contract-guide.md](../spec/process/003-contract-guide.md).
