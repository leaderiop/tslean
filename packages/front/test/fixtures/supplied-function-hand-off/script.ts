// No import and no export: a script, whose functions another script of the project can call.
interface ScriptBox { v: number }
function refusedScript(b: ScriptBox, f: (b: ScriptBox) => number): number {
  return f(b)
}
const scriptValue: number = refusedScript({ v: 1 }, (b) => b.v)
