// A module by its import alone.
import "./list.ts"
interface B { v: number }
function shownInImporter(b: B, f: (b: B) => number): number {
  return f(b)
}
const imported: number = shownInImporter({ v: 1 }, (b) => b.v)
function importerParam(b: B): number {
  return shownInImporter(b, (x) => x.v)
}
