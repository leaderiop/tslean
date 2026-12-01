// T-P0-69: a namespace object used as a value hands every declaration of its
// module to the code; `tb.T_NS2` reads the table itself.
import * as tb from "./nsvictim.ts"
import * as tb2 from "./nsvictim2.ts"
{ const all = tb as unknown as Record<string, { a: number }>; all["T_NS"]!.a = 4 }
{ (tb2.T_NS2 as { a: number }).a = 5 }
