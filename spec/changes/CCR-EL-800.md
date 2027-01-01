---
date: 2026-12-31
task: T-P6-347
---

CCR-EL-800 — T-P6-347: a spread was refused (`TSL-E305`) where the field that its value does not declare is a required field of a value spread later. The later value is exact or refused itself, so it sets the field in every run.

## spec/components/007-ownership-tier1.md

CCR-EL-800 — T-P6-347: a field counts as set after the first spread where both branches of a later conditional write it (the code did so already, and this text did not), and where a value spread later requires it.
