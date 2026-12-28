// T-P6-441 with T-P6-449: the member that writes is taken out of its owner, or read by its name.
export const byAssignedPattern = (o: { x: number }): void => { let p: typeof Object.assign; ({ assign: p } = Object); p(o, { x: 2 }) }
export const byShorthand = (o: { x: number }): void => { let assign: typeof Object.assign; ({ assign } = Object); assign(o, { x: 2 }) }
export const byDescriptor = (o: { x: number }): void => { Object.getOwnPropertyDescriptor(Object, "assign")!.value(o, { x: 2 }) }
export const byName = (o: { x: number }): void => { Reflect.get(Object, "assign")(o, { x: 2 }) }
