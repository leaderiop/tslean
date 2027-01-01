---
date: 2027-01-01
task: T-P6-812
---

CCR-EL-829 — T-P6-812: a false result. An object of a class was exact at an interface with the same fields, whatever methods and get accessors its class has: `const k: N = new G()` with a method `m` in `G`, converted to `{ n: number; m?: () => number }`, was accepted, and Lean gave the value of an absent `m` where Node finds the method. T-P6-141 refuses such a conversion where the value still has the type of its class. Now an exact value is followed to the classes that can have built it, as `JSON.stringify` does since T-P6-395, and each is asked for the name. Programs that were accepted with a wrong value are refused TSL-E305. Found by ae7abec53ee039d37 in the review of T-P6-342.

## spec/components/007-ownership-tier1.md

§6, *A member on the prototype*: the rule holds for an exact value at any type, not only at that of its class.
