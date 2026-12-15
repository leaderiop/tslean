// T-P0-46: the data class imported from another module maps in place (`mapObject`), and is refused there too.
import type { Held } from "./data-class.ts"

export const importedHeldN = (h: Held): number => h.n
