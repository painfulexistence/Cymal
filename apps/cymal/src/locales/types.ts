/** A translation of `T`: the same keys, all of them, with strings for values. */
export type Translation<T> = { [K in keyof T]: T[K] extends string ? string : Translation<T[K]> };
