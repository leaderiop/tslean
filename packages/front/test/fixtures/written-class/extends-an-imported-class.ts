import { B } from "./inherited.ts"
class C extends B { static make(): number { return 1 } }
export const read = (): number => C.make()
