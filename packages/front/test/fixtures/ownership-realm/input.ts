/** Realm refusals (TSL-E310, T-BUG-05/T-P3-12, spec 007 §10): reflected
 * realm operations (whatever their operand) and user data types with an
 * accessor/valueOf member. Recognized by resolved origin only (ADR-EL-005). */
interface P {
  readonly a: number;
}

export const reflectGet = (p: P): boolean => {
  return Reflect.get(p, "x") !== undefined;
};

export const reflectSet = (p: P): boolean => {
  return Reflect.set(p, "x", 1);
};

/** Reflect.has on an EXACT operand still refuses: the realm refusal is
 * operand-independent. */
export const reflectHasExact = (): boolean => {
  return Reflect.has({ a: 1 }, "a");
};

export const reflectOwnKeys = (p: P): number => {
  return Reflect.ownKeys(p).length;
};

export const defineProp = (): boolean => {
  return Object.defineProperty({ a: 1 }, "b", { get: () => 2 }) !== undefined;
};

export const setProto = (p: object | null): boolean => {
  return Object.setPrototypeOf({ a: 1 }, p) !== undefined;
};

export const makeProxy = (p: object): boolean => {
  return new Proxy(p, {}) !== undefined;
};

interface G {
  readonly a: number;
  get b(): number;
}

export const getB = (g: G): number => {
  return g.b;
};

interface V {
  readonly n: number;
  valueOf(): number;
}

export const useValueOf = (v: V): number => {
  return v.valueOf();
};

/** A user object named `Reflect`: its origin is user code, never the real
 * `Reflect` namespace (ADR-EL-005). */
export const shadowReflectHas = (o: P): boolean => {
  const Reflect = { has: (_target: P, _key: string): boolean => true };
  const has = Reflect.has;
  return has(o, "x");
};

/** `Map.prototype.size` is a getter in the lib `.d.ts`: a modelled built-in,
 * never refused (the realm.ts header pitfall). */
export const mapSize = (m: Map<string, number>): number => {
  return m.size;
};
