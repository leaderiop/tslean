// A module by an exported declaration alone.
interface B { v: number }
function shownInExporter(b: B, f: (b: B) => number): number {
  return f(b)
}
export const fromExporter = (b: B): number => shownInExporter(b, (x) => x.v)
