/** `tsc` accepts this file and writes CommonJS. Node puts the text into `function (exports, require, module, __filename, __dirname) { … }`, where a `const`
 *  with the name of a parameter is an early error (ECMA-262 15.2.1): nothing of the file ever runs. */
const module = { step: 1 }
export function next(n: number): number { return n + module.step }
