// T-P2-40: the task's probe, alone in its module so its temporary is `add_1`
// (the counter is module-wide). Node: tempClash(1) === 102; before T-P2-40
// the emitted Lean returned 4 (`let add_1 ← add a 1` shadowed `const add_1`).

export function tempClash(a: number): number {
  const add_1 = 100
  const b = a + 1
  return add_1 + b
}
