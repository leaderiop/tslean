// A script, not a module: its class merges with the `WeakKeyTypes` interface of the lib, so the name has a declaration there
// too. `new` still runs the program's class, whose field is the constant.
const scripted: { A: number } = { A: 22 }
class WeakKeyTypes { x = scripted }
{ const k = new WeakKeyTypes(); k["x"].A = 90 }
const scriptedRead = (n: number): number => scripted.A + n
