---
date: 2027-01-01
task: T-P6-575
---

CCR-EL-828 — T-P6-575: the trial of the wall makes the calls that its filter forbids. Until now it counted the filters of calls: there had to be one more behind the wall than `verify` has itself. That one need not be ours: a `bwrap` that set a filter which allows everything passed. Now programs that `verify` writes itself make `add_key`, `request_key` and `keyctl` behind the wall, and only "not permitted" holds, or that the system stops the program of a 32-bit call right after it said that it is at the call. No run is known where the old trial was wrong, since the `bwrap` of a system sets the filter that it is given. A container that stops a program for such a call, instead of answering it, gives no wall any more. AArch64 has no wall any more either: the programs for it were never run on such a machine, only read with a disassembler, and until somebody has run them nothing shows that the trial works there.

## spec/components/013-tsl-report.md

§1.2: which calls are tried, by which tables of numbers, and which answers hold.
