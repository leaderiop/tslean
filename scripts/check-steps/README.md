# Check-step modules

Add one idempotent `NN-<slug>.mjs` module for each new `pnpm check` gate. A module exports a non-empty `title` string and a `run()` function; `run()` may be asynchronous and must throw, exit non-zero, set a non-zero exit code, or return a non-zero numeric status on failure. Modules must not write tracked files.

The numeric bands define execution order:

- `10`–`19`: static checks; run before the fixed legacy chain
- `40`–`49`: Lean preparation
- `50`–`59`: Lean builds
- `60`–`69`: package typechecks and tests
- `70`–`79`: front-end and TSIR checks
- `80`–`89`: DRT and SMT checks
- `90`–`99`: report checks

All modules outside the static band run after the fixed legacy chain, ordered by their two-digit prefix and then filename. Add a new file rather than editing `scripts/run-check.mjs`.
