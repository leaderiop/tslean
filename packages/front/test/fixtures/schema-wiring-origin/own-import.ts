// T-P6-288: a module of the program imported as `Schema`, and under another name.
import * as Schema from "./own-class.ts"
import * as Other from "./own-class.ts"
export const imported = Schema.useMade()
export const importedOther = Other.useMade()
