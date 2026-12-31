---
date: 2026-12-31
task: T-P6-343
---

CCR-EL-794 — T-P6-343: a row of `Effect` took an arrow of at most one parameter with an expression body, and nothing else. It takes a block, a default, a pattern, a further parameter and a function of the program by its name.

## spec/components/011-effect-adapter.md

CCR-EL-794 — T-P6-343: the callback of `map`, `flatMap`, `catch` and `catchTag` in each way a program writes it. A further parameter is absent, and is refused for `flatMap`, which hands its fiber to a function whose `length` is 1.
