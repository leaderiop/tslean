---
date: 2026-12-30
task: T-P6-644
---

CCR-EL-666 — T-P6-644 (EL-COMP-009 §8.1, EL-COMP-011 §12): the `SyntaxError` that `JSON.parse` throws out of a function is `outside` with the reason `error-message`, where it was a confirmed difference. Its message is the engine's text, which the model does not have. The library throws a value of its own for it, which no program throws, in place of the text `SyntaxError`. A write or a kind of error that differs is a difference as before. Tests: `packages/cli/test/drt-uncaught-syntax-error.test.ts`, `packages/drt/test/error-throws.test.ts`.

## spec/components/009-drt-encoding.md

CCR-EL-666 — T-P6-644: §8.1: an error that the model has without its message is outside the model, `error-message`.

## spec/components/011-effect-adapter.md

CCR-EL-666 — T-P6-644: §12: an uncaught `SyntaxError` of `JSON.parse` is outside the model, no divergence.
