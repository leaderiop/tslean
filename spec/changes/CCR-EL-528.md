---
date: 2026-12-28
task: T-P6-538
---

CCR-EL-528 — T-P6-538 (TSL-S2): a project is refused for the JavaScript files it holds that nobody checked (`TSL-E007`), not for the setting `allowJs`, which Next writes into every new project. The message names the files. A file under `// @ts-check` counts as checked. The project is still refused whole. Test: `packages/front/test/unchecked-javascript.test.ts`

## spec/components/008-tsl-diagnostics.md

CCR-EL-528 — T-P6-538: the condition, the message and the hint of `TSL-E007`.

## spec/subset/002-supported-subset-v1.md

CCR-EL-528 — T-P6-538: rule TYPE-IN-2 asks for the files, not for the setting.

## spec/decisions/006-type-valid-input-only.md

CCR-EL-528 — T-P6-538: clause (b), decided by the leader on 2026-12-28 under the owner's standing delegation, reported to the owner; replaces the sentence approved in H-14. The former sentence is kept beside the new one.
