---
date: 2026-12-29
task: T-P6-616
---

CCR-EL-616 — T-P6-616 (TSL-S3; EL-COMP-009 §8.3): the runner sees what a call leaves behind also where Node does not list it. The callback of `crypto.pbkdf2`, `crypto.subtle`, `zlib.gzip`, an `unref()`ed timer, `AbortSignal.timeout` or `Atomics.waitAsync` can throw after the call has returned. When the worker was stopped before, or the settle ended, that fault was gone without a word, and the function counted as agreeing. Now the worker asks Node whether anything still holds its event loop, and counts what does not hold it where the module starts it. A timer of `node:timers/promises` with `ref: false` is made with `ref: true`. A module with an `unref()`ed interval gets the warning of a pending timer, as one with an interval does.

## spec/components/009-drt-encoding.md

CCR-EL-616 — T-P6-616: §8.3: how the settle knows that nothing is left; what is still not observable; what counts as pending.
