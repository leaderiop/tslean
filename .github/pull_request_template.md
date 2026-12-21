## What and why

<!-- What does this change, and why? Link the issue it addresses. -->

## How it was checked

<!-- The commands you ran and what they showed. -->

- [ ] `pnpm check` passes locally, or the CI run is green
- [ ] Behaviour changes are reflected in `spec/`
- [ ] Changed goldens were regenerated with their `scripts/gen-*.mjs` script, and the diff is explained above
- [ ] New Lean proofs pass the axiom audit (no `sorry`, no new axioms)
- [ ] A bug fix includes a test that fails without it
