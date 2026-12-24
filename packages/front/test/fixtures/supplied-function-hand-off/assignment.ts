// The only export is an assignment.
interface B { v: number }
function suppliedByAssignment(b: B, f: (b: B) => number): number {
  return f(b)
}
export default suppliedByAssignment
