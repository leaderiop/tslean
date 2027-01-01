import { settings, cache, getInner, innerN, level, names } from "./p042-module-state-a.ts"
export function bump(): void { settings.level += 1 }
export function addName(): void { settings.names.push("b") }
export function put(): void { cache.set("k", 1) }
export function seen(): number { settings.level = 5; return level() }
export function seenNames(): number { const l = settings.names; l.push("z"); return names() }
export function alias(): boolean { return getInner() === getInner() }
export function keep(): number { const i = getInner(); return i.n + innerN() }
