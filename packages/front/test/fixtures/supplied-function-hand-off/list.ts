// The only export is a list.
interface B { v: number }
function suppliedByOnlyList(b: B, f: (b: B) => number): number {
  return f(b)
}
export { suppliedByOnlyList }
