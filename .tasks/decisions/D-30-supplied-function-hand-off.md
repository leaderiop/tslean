---
id: D-30
title: "What may admit a record or a `Date` handed to a function value whose body the program does not show (R-External, `TSL-E309`)?"
status: decided
decided_by: "wf147-impl-T-P6-110 (implementer of T-P6-110, whose instruction 1 asks for this decision), 2026-12-24, under the owner's standing instruction to decide with the recommended option; no panel was held; open to the reviewer and to the human owner's veto"
date: 2026-12-24
epics: []
adrs: [ADR-EL-012]
reopens: []
human_gate: null
---

# D-30 — A supplied function: its bodies decide when the program shows them all, else a located reliance

## Question

R-External (EL-COMP-007 §9) refuses `TSL-E309` a call that hands a value with a writable slot, reachable by another name, to a function value whose body is not in the program. The function could write it, at once or after the call, and the model would keep the old value. Two declarations of tempo need the form: `calendarDiff` (`diffUnit(current, target)`, not exported, called with functions of the module) and `format` (`parts(…).filter(partFilter ?? (() => true))`, the function comes from the caller of an export). What may admit each?

## Findings (`main` @ 40c9c938a)

- The refusal is sound, and no declared type can lift it: `readonly` is no contract (EL-COMP-007 §2), nor is a parameter list.
- A function parameter is already an ASSUMED input: T-P6-91 records `a:function-input.<name>.<n>` at each call of one ("answers equal calls equally, as the Lean function the model applies does").
- A port operation, also code bound outside the program, is admitted under an ASSUMED contract, recorded at the call (T-P6-72).
- A program function that writes its parameters is refused upstream where it is used as a value, and one that keeps an argument in module state is refused (`TSL-E313`), with each user (`TSL-E217`). A declaration refused this way is no longer in the program, so a call it held is not seen by R-External.

## Options considered

1. **The refusal stays for every parameter.** No new trust. But `f(n)` is admitted under a reliance on `f` being a function, and `f(b)` is not, though the model applies the same Lean function; and a private helper is refused for functions whose bodies are all there.
2. **A reliance for every function value of unknown body.** One rule. But it also covers a function read out of an array or a call's result, for which nobody showed a need, and it assumes of the program's own functions what their bodies can answer.
3. **Two cases (chosen).** The bodies where the program shows all of them; a reliance only for a function that comes from the caller of an export; the refusal elsewhere.

## Decision

**Option 3.**

- **(a) The program shows every function that can reach the parameter: the bodies decide, with no assumption.** This holds for a parameter of a function that is not exported, when every mention of the function's name in its module is the callee of a call the program holds. Each call's argument is then judged like any function value. If a mention is anything else (the function used as a value, a call in a refused declaration), the program does not show every function, and the refusal stays: the text of the module holds a function the model does not, which is no matter for an assumption.
- **(b) The function comes from the caller of an exported function: a located reliance.** This holds for a parameter of an exported function, or a function-typed field of one. The entry T-P6-91 records at that call also states that the function writes nothing it is handed and keeps none of it. A program caller that is seen to pass a writer of its parameters still refuses.
- **(c) Every other function value of unknown body stays refused `TSL-E309`:** an element, a callback's own parameter, the result of a call, a rebound local, a port operation read as a value.

A function that keeps its argument and writes it later is as bad as one that writes it at once: (a) needs a body that does neither, and (b) assumes neither.

## Consequences

- Every theorem over a declaration of case (b), and over its callers, lists the reliance (EL-COMP-013 §3, §4). DRT does not test it: a declaration with a function-typed parameter is not run.
- qadi's `fieldsClause` (`fields.map(term)`, an exported function's parameter) is extracted (96/986).
- `calendarDiff` is extracted once `diff`, its only caller, is. Until then case (a) refuses it.
- No gate, KPI threshold or census rule changes.
