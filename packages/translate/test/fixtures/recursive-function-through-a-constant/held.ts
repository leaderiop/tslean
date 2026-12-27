function down(n: number): number {
  return n === 0 ? 7 : down(n - 1)
}
export const heldElsewhere: (n: number) => number = down
