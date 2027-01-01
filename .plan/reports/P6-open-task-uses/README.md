# Uses of the open P6 tasks in the real programs

Measured on 2026-12-31 on main b87e53c69 (before T-P6-323), by obj-O5, by order of the coordinator: which ready P6 task helps a real program. Programs: qadi core at the pin and the five libraries of `fixtures/generality`.

- `node .plan/reports/P6-open-task-uses/uses.mjs [--places]` counts the shapes in the sources. It reads `control.ts` first, which has each shape once, and stops when it misses one.
- `node --experimental-strip-types .plan/reports/P6-open-task-uses/refusals.mjs [<text or code>]` lists the refused declarations with the reason.

**Alone** means that every refusal reported for a declaration has this cause. The front end often reports only the first cause, so it is an upper bound. Luxon is refused as a whole (TSL-E007), so it counts for the uses only.

| Task | Alone | Uses | Note |
|---|---:|---:|---|
| T-P6-511 | 2 | 1 | qadi: `hydrationDropReasons`, `isHydrationDropReason` |
| T-P6-343 | 0 | 24 | qadi: 21 with a block, a default or a pattern, 3 by name; table below |
| T-P6-356 | 0 | 15 | calls of `match` on a text; the refused ones have other causes |
| T-P6-249 | 0 | 6 | qadi; five in generic functions, one behind an intersection |
| T-P6-338 | 0 | 5 | zod, all in classes |
| T-P6-230, 236, 261, 288, 339, 342, 346, 347, 355 | 0 | 0 | |
| T-P6-269 | 0 | not counted | nine refusals with TSL-E246 were read; none looks like the case of the task |

Not about refusals: T-P6-596 (entries for predicates: qadi 6, std-semver 2), T-P6-487 (a reason), T-P6-695 (would refuse more; 0 such writes). Not counted: T-P6-450, T-P6-673. About tools: T-P6-502, 505, 550, 575, 728.

## What stands before T-P6-343
Its 24 places are in 17 declarations of qadi. The first refusal of each:

| Cause | Declarations | Places |
|---|---:|---:|
| TSL-E122, a generic function that no call gives a type | 6 | 6 |
| TSL-E401, a member of Effect that is not modelled (`Effect.suspend` 2, `Clock.currentTimeMillis` 1, `.pipe` 1) | 4 | 5 |
| TSL-E402, a `Layer`, recognized and never verified | 2 | 8 |
| TSL-E101, E104, E115, E205, E230 | 1 each | 5 |

No cause stands before most of them.

## The largest first causes in qadi
Counted by the first refusal of each of the 509 refused declarations of qadi core. What stands behind the first cause was not measured, so these are no promised gains.

| First cause | Declarations | Task |
|---|---:|---|
| TSL-E101, an `unknown` value that is used | 94 | not looked up; one code with many forms |
| TSL-E122, a generic function that no call gives a type | 52 | T-P11-21 is the nearest: one Lean definition with a type variable, for a generic that only moves values. How many of the 52 do no more than that was not counted |
| TSL-E217, only another declaration is refused | 44 | the task of that declaration |
| TSL-E401, `.pipe` | 37 | T-P15-03, which waits for T-P11-21 and T-P9-08 |

## Three refusals that no task has (obj-O1, 2026-12-31)
Found by random programs, counted with `uses.mjs` on main b87e53c69.

| Refusal | qadi | zod | The other four |
|---|---:|---:|---:|
| TSL-E122: a generic function calls a generic function of the program with a type that is still open (`const id = <T>(v: T): T => v`, `function g<T>(d: T): T { return id(d) }`, `g<string>("a")`) | 50 calls | 8 calls | 0 |
| TSL-E103: a local without a written type takes a `T` without its nils (`if (o.f !== undefined) { const f = o.f }` with `f?: T`) | 0 | 0 | 0 |
| TSL-E103: `t \|\| b` or `t ?? b` with `t: T` and a `b` of another type (`<T>(t: T, d: string) => t ?? d`), refused at every instance, `number` too | 0 | 0 | 0 |

- **The first is frequent.** The 50 calls in qadi go to 27 functions; 21 of these are refused today with this code as the first cause, of 54 declarations of qadi that are. The message says "no monomorphic call site resolved a type-argument tuple", which is also what a function gets that nobody calls: it does not tell the two apart. In the small example every instance is known (`g` at `string` gives `id` at `string`), so there it is a gap and not a limit of the rule. The branch of T-P6-327 (dd0f321cf), which takes self-calls, refuses the example too.
- **Not measured:** how many of these functions would be accepted. Where no program calls the outer function at a concrete type there is no instance to follow; T-P11-21 is the nearest task for those.
- **The second and the third do not occur in the real programs**, so they need no task for their sake.

## Refused forms beside `null` that no task has (obj-O7-rev-421, 2026-12-31)
Found with T-P6-792 and counted with `refusals.mjs` on its branch. The number is how often the form is the first or the only cause of a refusal. Luxon is refused as a whole, so it is not among the five.

| Refusal | qadi, compare-versions, std-semver, tempo, zod |
|---|---:|
| A generic read at a `T` that holds `null` where `undefined` stands beside it (TSL-E123, TSL-E246) | 0 |
| `typeof x === "number"` of a value that may be `null` or `undefined` (TSL-E500) | 0 |
| `x === value` of such a value (TSL-E500) | 0 |
| `o?.f` of a field that may be `null` (TSL-E500) | 0 |

None is a cause three times or more, so none has a task. TSL-E500 and TSL-E123 occur nowhere among the refusals. The TSL-E246 there are about an index read or the keys of an object with a compiler flag off, not about `null`. Not measured: a form that stands behind another first cause.

## Schema constants of qadi that have a code since T-P6-802 (obj-O5, 2027-01-01)
Measured with the sources of core, http, react and audit: 15 constants were `typeOnly` and are TSL-E217 now, which names the cause. No other outcome changed, and no function is lost.

| Cause | Constants | What brings them back |
|---|---:|---|
| http, `QadiHttpError.ts`: the table `ENFORCEMENT_ERROR_WIRE` is refused (TSL-E213) | 12 | T-P6-810: it is enough to know that the schemas in the table are made; the table keeps its code |
| react, `HydrationEngine.ts`: `AllowEntry` and `DenyEntry` are refused (TSL-E401) | 3 | T-P6-809: these two are refused wrongly, for the name `fields` that is handed to `Struct.omit` |
