// T-P6-288: a module of the program imported under the name `Schema`.
import * as Schema from "./own.ts"
export const imported = Schema.useOwn()
export const useImported = (): number => imported
