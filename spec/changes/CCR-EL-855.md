---
date: 2027-01-01
task: T-P6-852
---

CCR-EL-855 — T-P6-852: `getTimezoneOffset` is what Node answers, whole minutes cut toward zero. Until now the model kept the exact quotient of ECMA-262, a fraction where the offset of a zone has seconds, and the component named the difference as a finding that the model does not follow. A theorem could then be PROVEN for every zone and be false in Node: "where `getTimezoneOffset` is an integer, the local seconds are those of UTC" is false in Africa/Monrovia at 0 and in Asia/Kathmandu at -5e12. Where V8 and the standard part, the model now follows V8, and the component says where that is. Africa/Monrovia, whose offset has seconds until 1972, joins the matrix of zones. The component also names the zones in which Node 26 does not have one offset function per run.

## spec/components/006-jsnum-semantics.md

§2 and the table of `Date`: `getTimezoneOffset` gives no fraction.

## spec/components/007-ownership-tier1.md

§10: the value of `getTimezoneOffset`, *Where V8 and the standard part*, the zone in the matrix, and the excluded zones of Node 26.
