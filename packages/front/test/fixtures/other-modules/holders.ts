/** Types that hold a recursive one of another module, by each way of naming it. */
import * as All from "./barrel.ts"
import { seed } from "./types.ts"
export interface ByNamespace { readonly tree: All.Tree }
export type InPlace = { readonly shape: import("./barrel.ts").Shape }
export type OfValue = { readonly kids: (typeof seed)["kids"] }
