---
date: 2026-12-31
task: T-P6-631
---

CCR-EL-776 — T-P6-631 (TSL-C4; EL-COMP-016): `new Proxy` with a handler that is written in place, and traps that neither decide which members there are nor are given the object that a call or a read began at, no longer refuses the classes of the program (`TSL-E244`). The function with the proxy stays refused (`TSL-E310`).

## spec/components/016-construct-coverage.md

CCR-EL-776 — T-P6-631: *Refused for good*: a class beside a `Proxy`.
