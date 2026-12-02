// Append-only import block (D-10 §2 / PROTOCOL §8): each area module
// registers its rows into `catalogue.ts` as a side effect of being imported.
// A later task adds its area with one more line, never reordering these.
import "./array.ts"
import "./collections.ts"
import "./string.ts"
import "./number.ts"
import "./math.ts"
import "./object.ts"
import "./typed-arrays.ts"
import "./date-regexp.ts"
import "./iterators.ts"
import "./misc.ts"
import "./constants.ts"
import "./globals.ts"
