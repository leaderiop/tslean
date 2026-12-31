import { double, list, shown } from "./lets.ts"
export function acrossModules(): number { return shown + list.length }
export function calls(): number { return double(21) }
