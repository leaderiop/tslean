---
date: 2026-12-29
task: T-P6-607
---

CCR-EL-607 — T-P6-607 (TSL-S8; EL-COMP-013 §2.3, §3, §7): `verify` counted a function as compared with Node whatever the comparison said. A theorem about a function on which Node and the model answered differently was PROVEN, with the verdict pass and no word of it. Now such a theorem has the boundary `fidelity-refuted` and the verdict fails; a function of which the comparison says nothing (a harness failure, not judged, a divergence that did not come again, a timer still pending in its module) is not compared; `verify` and `report` read the DRT report by one rule. A divergence for which the project has no translated function fails the verdict too, and `unplacedDivergences` names it. The format of the reports is the same: that key is there only then.

## spec/components/013-tsl-report.md

CCR-EL-607 — T-P6-607: §2.3: `node.compared` has the value `refuted`, and what each entry of a DRT report says of a function; §3: *What Node refutes*; §7: `fidelity-refuted` of `verify` is judged again from the combined report, and a module that still held a timer leaves its functions untested.
