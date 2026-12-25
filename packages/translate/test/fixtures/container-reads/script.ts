// A script, not a module: its class merges with the `WeakKeyTypes` interface of the lib, so the name has a declaration there
// too. `new` still runs the program's class, whose field is the constant.
const scripted: { A: number } = { A: 22 }
class WeakKeyTypes { x = scripted }
{ const k = new WeakKeyTypes(); k["x"].A = 90 }
const scriptedRead = (n: number): number => scripted.A + n
// A variable merges with a lib interface in the same way, whatever it holds: `new` runs the class it was given.
const scriptedVariable: { A: number } = { A: 23 }
const PropertyDescriptorMap = class { x = scriptedVariable }
{ const k = new PropertyDescriptorMap(); k["x"].A = 90 }
const scriptedVariableRead = (n: number): number => scriptedVariable.A + n
const scriptedPrinted: { A: number } = { A: 24 }
const ThisType = class { x = scriptedPrinted }
{ const k = new ThisType(); void k.toString(); k["x"].A = 90 }
const scriptedPrintedRead = (n: number): number => scriptedPrinted.A + n
const scriptedReturned: { A: number } = { A: 25 }
const ArrayLike = class { constructor() { return scriptedReturned } } as unknown as { new (): { A: number } }
{ const k = new ArrayLike(); k["A"] = 90 }
const scriptedReturnedRead = (n: number): number => scriptedReturned.A + n
// Extracted: an interface of the program that merges with a built-in constructor's adds no value, so `new Map()` still allocates.
interface Map<K, V> { readonly scripted?: never }
const scriptedDict: { A: number } = { A: 26 }
{ const box = new Map<string, { A: number }>(); box.set("a", { A: 0 }); box.get("a")!.A = 90; const kept = [scriptedDict]; void kept }
const scriptedDictRead = (n: number): number => scriptedDict.A + n
