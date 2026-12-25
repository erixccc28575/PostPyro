import { useSyncExternalStore } from 'react';

/** Tiny observable value shared between components. */
export function createStore<T>(initial: T) {
  let value = initial;
  const subs = new Set<() => void>();
  const get = () => value;
  return {
    get,
    set(next: T | ((v: T) => T)) {
      value = typeof next === 'function' ? (next as (v: T) => T)(value) : next;
      subs.forEach(f => f());
    },
    subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
    use: () => useSyncExternalStore(s => { subs.add(s); return () => { subs.delete(s); }; }, get),
  };
}
