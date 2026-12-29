---
date: 2026-12-28
task: T-P6-533
---

CCR-EL-548 — T-P6-533 (soundness; TSL-S2): a write to an object of Node's global object (`TextDecoder.prototype.decode`, `href` of `URL.prototype`) can make Node load other code than was read, so all module state is refused `TSL-E244`, as for a module of Node that loads a file. The object is found by the rules of T-P6-490. Tests: `packages/front/test/changed-node-globals.test.ts`

## spec/components/005-tsir-v0.md

CCR-EL-548 — T-P6-533 (soundness; TSL-S2): §2.1 says that such a write counts, and why every object of the list does. The known limit is gone.

## spec/components/007-ownership-tier1.md

CCR-EL-548 — T-P6-533 (soundness; TSL-S2): §10 follows the objects of Node like built-in ones, and gives each declaration that holds or reads module state an entry `a:realm.1.<name>.unshown` where a write has a target that the source does not show: it can be one of them.
