// T-P6-449: each block writes a constant through a member of a built-in that code took out of its owner. `read_…` is refused with it.
const K_declared = { x: 1 }
const w_declared = (o: { x: number }): void => { const { assign: p } = Object; p(o, { x: 2 }) }
w_declared(K_declared)
export const read_declared = (): number => K_declared.x
const K_declaredDefault = { x: 1 }
const w_declaredDefault = (o: { x: number }): void => { const { assign: p = Object.keys } = Object; (p as typeof Object.assign)(o, { x: 2 }) }
w_declaredDefault(K_declaredDefault)
export const read_declaredDefault = (): number => K_declaredDefault.x
const K_declaredComputed = { x: 1 }
const w_declaredComputed = (o: { x: number }): void => { const { ["assign"]: p } = Object; p(o, { x: 2 }) }
w_declaredComputed(K_declaredComputed)
export const read_declaredComputed = (): number => K_declaredComputed.x
const K_declaredNested = { x: 1 }
const w_declaredNested = (o: { x: number }): void => { const { a: { assign: p } } = { a: Object }; p(o, { x: 2 }) }
w_declaredNested(K_declaredNested)
export const read_declaredNested = (): number => K_declaredNested.x
const K_assigned = { x: 1 }
const w_assigned = (o: { x: number }): void => { let p: typeof Object.assign; ({ assign: p } = Object); p(o, { x: 2 }) }
w_assigned(K_assigned)
export const read_assigned = (): number => K_assigned.x
const K_assignedShorthand = { x: 1 }
const w_assignedShorthand = (o: { x: number }): void => { let assign: typeof Object.assign; ({ assign } = Object); assign(o, { x: 2 }) }
w_assignedShorthand(K_assignedShorthand)
export const read_assignedShorthand = (): number => K_assignedShorthand.x
const K_assignedDefault = { x: 1 }
const w_assignedDefault = (o: { x: number }): void => { let p: typeof Object.assign; ({ assign: p = Object.assign.bind(Object) } = Object); p(o, { x: 2 }) }
w_assignedDefault(K_assignedDefault)
export const read_assignedDefault = (): number => K_assignedDefault.x
const K_assignedString = { x: 1 }
const w_assignedString = (o: { x: number }): void => { let p: typeof Object.assign; ({ "assign": p } = Object); p(o, { x: 2 }) }
w_assignedString(K_assignedString)
export const read_assignedString = (): number => K_assignedString.x
const K_assignedComputed = { x: 1 }
const w_assignedComputed = (o: { x: number }): void => { let p: typeof Object.assign; ({ ["assign"]: p } = Object); p(o, { x: 2 }) }
w_assignedComputed(K_assignedComputed)
export const read_assignedComputed = (): number => K_assignedComputed.x
const K_assignedConstantKey = { x: 1 }
const w_assignedConstantKey = (o: { x: number }): void => { const k = "assign"; let p: typeof Object.assign; ({ [k]: p } = Object); p(o, { x: 2 }) }
w_assignedConstantKey(K_assignedConstantKey)
export const read_assignedConstantKey = (): number => K_assignedConstantKey.x
const K_assignedNested = { x: 1 }
const w_assignedNested = (o: { x: number }): void => { let p: typeof Object.assign; ({ a: { assign: p } } = { a: Object }); p(o, { x: 2 }) }
w_assignedNested(K_assignedNested)
export const read_assignedNested = (): number => K_assignedNested.x
const K_assignedInList = { x: 1 }
const w_assignedInList = (o: { x: number }): void => { let p: typeof Object.assign; [{ assign: p }] = [Object]; p(o, { x: 2 }) }
w_assignedInList(K_assignedInList)
export const read_assignedInList = (): number => K_assignedInList.x
const K_parameter = { x: 1 }
const w_parameter = (o: { x: number }): void => { const f = ({ assign: p }: typeof Object): void => { p(o, { x: 2 }) }; f(Object) }
w_parameter(K_parameter)
export const read_parameter = (): number => K_parameter.x
const K_parameterDefault = { x: 1 }
const w_parameterDefault = (o: { x: number }): void => { const f = ({ assign: p } = Object): void => { p(o, { x: 2 }) }; f() }
w_parameterDefault(K_parameterDefault)
export const read_parameterDefault = (): number => K_parameterDefault.x
const K_forOfDeclared = { x: 1 }
const w_forOfDeclared = (o: { x: number }): void => { for (const { assign: p } of [Object]) p(o, { x: 2 }) }
w_forOfDeclared(K_forOfDeclared)
export const read_forOfDeclared = (): number => K_forOfDeclared.x
const K_forOfAssigned = { x: 1 }
const w_forOfAssigned = (o: { x: number }): void => { let p: typeof Object.assign; for ({ assign: p } of [Object]) p(o, { x: 2 }) }
w_forOfAssigned(K_forOfAssigned)
export const read_forOfAssigned = (): number => K_forOfAssigned.x
const K_caught = { x: 1 }
const w_caught = (o: { x: number }): void => { try { throw Object } catch ({ assign: p }: any) { p(o, { x: 2 }) } }
w_caught(K_caught)
export const read_caught = (): number => K_caught.x
const K_renamedOwner = { x: 1 }
const w_renamedOwner = (o: { x: number }): void => { const q = Object; q.assign(o, { x: 2 }) }
w_renamedOwner(K_renamedOwner)
export const read_renamedOwner = (): number => K_renamedOwner.x
const K_reflectSet = { x: 1 }
const w_reflectSet = (o: { x: number }): void => { Reflect.set(o, "x", 2) }
w_reflectSet(K_reflectSet)
export const read_reflectSet = (): number => K_reflectSet.x
const K_reflectDefine = { x: 1 }
const w_reflectDefine = (o: { x: number }): void => { Reflect.defineProperty(o, "x", { value: 2 }) }
w_reflectDefine(K_reflectDefine)
export const read_reflectDefine = (): number => K_reflectDefine.x
const K_objectDefine = { x: 1 }
const w_objectDefine = (o: { x: number }): void => { Object.defineProperty(o, "x", { value: 2 }) }
w_objectDefine(K_objectDefine)
export const read_objectDefine = (): number => K_objectDefine.x
const K_objectDefineAll = { x: 1 }
const w_objectDefineAll = (o: { x: number }): void => { Object.defineProperties(o, { x: { value: 2 } }) }
w_objectDefineAll(K_objectDefineAll)
export const read_objectDefineAll = (): number => K_objectDefineAll.x
const K_prototypeSet = { x: 1 }
const w_prototypeSet = (o: { x: number }): void => { delete (o as { x?: number }).x; Object.setPrototypeOf(o, { x: 2 }) }
w_prototypeSet(K_prototypeSet)
export const read_prototypeSet = (): number => K_prototypeSet.x
const K_called = { x: 1 }
const w_called = (o: { x: number }): void => { Object.assign.call(Object, o, { x: 2 }) }
w_called(K_called)
export const read_called = (): number => K_called.x
const K_applied = { x: 1 }
const w_applied = (o: { x: number }): void => { Object.assign.apply(Object, [o, { x: 2 }]) }
w_applied(K_applied)
export const read_applied = (): number => K_applied.x
const K_bound = { x: 1 }
const w_bound = (o: { x: number }): void => { const p = Object.assign.bind(Object, o); p({ x: 2 }) }
w_bound(K_bound)
export const read_bound = (): number => K_bound.x
const K_argument = { x: 1 }
const w_argument = (o: { x: number }): void => { const f = (p: typeof Object.assign): void => { p(o, { x: 2 }) }; f(Object.assign) }
w_argument(K_argument)
export const read_argument = (): number => K_argument.x
const K_stored = { x: 1 }
const w_stored = (o: { x: number }): void => { const h = { p: Object.assign }; h.p(o, { x: 2 }) }
w_stored(K_stored)
export const read_stored = (): number => K_stored.x
const K_returned = { x: 1 }
const w_returned = (o: { x: number }): void => { const f = (): typeof Object.assign => Object.assign; f()(o, { x: 2 }) }
w_returned(K_returned)
export const read_returned = (): number => K_returned.x
const K_readByName = { x: 1 }
const w_readByName = (o: { x: number }): void => { Reflect.get(Object, "assign")(o, { x: 2 }) }
w_readByName(K_readByName)
export const read_readByName = (): number => K_readByName.x
const K_readDescriptor = { x: 1 }
const w_readDescriptor = (o: { x: number }): void => { Object.getOwnPropertyDescriptor(Object, "assign")!.value(o, { x: 2 }) }
w_readDescriptor(K_readDescriptor)
export const read_readDescriptor = (): number => K_readDescriptor.x
const K_ownerInList = { x: 1 }
const w_ownerInList = (o: { x: number }): void => { for (const q of [Object]) q["assign"](o, { x: 2 }) }
w_ownerInList(K_ownerInList)
export const read_ownerInList = (): number => K_ownerInList.x
const K_ownerShorthand = { x: 1 }
const w_ownerShorthand = (o: { x: number }): void => { const k: string = "assign"; const [t] = Object.values<object>({ Object }); const p = (t as Record<string, typeof Object.assign>)[k]!; p(o, { x: 2 }) }
w_ownerShorthand(K_ownerShorthand)
export const read_ownerShorthand = (): number => K_ownerShorthand.x
const K_ownerOfGlobal = { x: 1 }
const w_ownerOfGlobal = (o: { x: number }): void => { globalThis.Reflect.get(Object, "assign")(o, { x: 2 }) }
w_ownerOfGlobal(K_ownerOfGlobal)
export const read_ownerOfGlobal = (): number => K_ownerOfGlobal.x
const K_ownerAsGlobal = { x: 1 }
const w_ownerAsGlobal = (o: { x: number }): void => { const k: string = "assign"; const t: object = globalThis.Object; const p = (t as Record<string, typeof Object.assign>)[k]!; p(o, { x: 2 }) }
w_ownerAsGlobal(K_ownerAsGlobal)
export const read_ownerAsGlobal = (): number => K_ownerAsGlobal.x
// The lists: `Array.prototype.push` handed on.
const L_called = [1]
const l_called = (xs: number[]): void => { Array.prototype.push.call(xs, 2) }
l_called(L_called)
export const read_listCalled = (): number => L_called.length
const L_applied = [1]
const l_applied = (xs: number[]): void => { Array.prototype.push.apply(xs, [2]) }
l_applied(L_applied)
export const read_listApplied = (): number => L_applied.length
const L_taken = [1]
const l_taken = (xs: number[]): void => { let p: typeof xs.push; ({ push: p } = xs); p.call(xs, 2) }
l_taken(L_taken)
export const read_listTaken = (): number => L_taken.length
const L_everyDescriptor = [1]
const l_everyDescriptor = (xs: number[], k: string): void => { const d = Object.getOwnPropertyDescriptors(Array.prototype)[k]!; [2].forEach(d.value as (n: number) => void, xs) }
l_everyDescriptor(L_everyDescriptor, "push")
export const read_listEveryDescriptor = (): number => L_everyDescriptor.length > 1 ? 2 : 1
