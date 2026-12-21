# Contributing to ts-lean

Thank you for your interest in ts-lean. Bug reports, small fixes, new proofs
and documentation improvements are all welcome.

## Before you start

For anything larger than a small fix, open an issue first and describe what
you want to change. ts-lean is built against written specifications, and a
change to behaviour usually starts there: agreeing on the approach early
saves rework.

Useful issue types:

- **Translation divergence.** Node and the translated Lean disagree on an
  input. Include the TypeScript, the input and both results. `ts-lean drt`
  prints a replay command.
- **Wrong refusal.** A construct inside the
  [supported subset](../spec/components/016-construct-coverage.md) is refused,
  or a refusal names the wrong reason.
- **Crash or wrong exit code** in any `ts-lean` command.
- **Proposal.** Something new to support, with a real example.

Security problems are the exception: report them privately, as described in
[SECURITY.md](SECURITY.md).

## Set up

You need Node 22.12 or later, pnpm 10, and
[elan](https://github.com/leanprover/elan).

```sh
git clone https://github.com/leaderiop/tslean.git
cd tslean
pnpm install --frozen-lockfile
```

| Command | What it runs | Time |
|---|---|---|
| `pnpm typecheck:packages` | TypeScript type check of `packages/` | seconds |
| `pnpm test` | the vitest suites | minutes |
| `pnpm check` | every gate CI runs: specifications, goldens, Lean builds and audits, DRT, tests | tens of minutes |

`pnpm check` is the merge gate, and CI runs it on every pull request. Some
differential tests and the front-end census need a checkout of
[qadi](https://github.com/leaderiop/qadi) beside this repository (`../qadi`), at
the commit pinned in [`scripts/qadi-pin.json`](../scripts/qadi-pin.json).
[`check.yml`](workflows/check.yml) shows the exact commands. The gates are
described in [scripts/check-steps/README.md](../scripts/check-steps/README.md).

## Making a change

- **Specifications come first.** The documents in [`spec/`](../spec/README.md)
  are normative. If your change alters behaviour, update the specification in
  the same pull request.
- **Outputs are deterministic.** Generated TSIR, Lean and reports are
  byte-compared against committed goldens. If your change alters them on
  purpose, regenerate them with the matching `scripts/gen-*.mjs` script and
  commit the result. A golden that changes with no explanation is a bug.
- **Refuse, don't guess.** If the translator cannot model a construct
  exactly, it refuses it with a located `TSL-E` diagnostic. A translation
  that is wrong on some inputs is worse than none.
- **No `sorry`, no new axioms.** Every Lean proof must pass the axiom audit.
- **Tests come with the change.** A bug fix includes a test that fails
  without it.

Code style follows [`.plan/CONVENTIONS.md`](../.plan/CONVENTIONS.md).

## Pull requests

Keep each pull request to one concern, and say in the description what
changed, why, and how you checked it. The template lists the checks.

## How the project itself is run

Most work in this repository is planned as tasks under
[`.plan/`](../.plan/README.md) and [`.tasks/`](../.tasks/README.md), carried out
under [`.plan/PROTOCOL.md`](../.plan/PROTOCOL.md), with each task's review
history in its file. You don't need to follow that protocol to contribute: an
issue and a pull request are enough.

## License

By contributing, you agree that your contribution is licensed under the
[Apache License 2.0](../LICENSE), the license of this project.
