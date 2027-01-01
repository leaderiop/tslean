/** spec 005:576: a member that the host put on `Math`, read where the source does not show that it is one of `Math` */
interface Ext { readonly PI: number; readonly ext?: () => unknown }
function use(m: Ext): unknown { return m.ext?.() }
export function call(): string { return typeof use(Math) }
