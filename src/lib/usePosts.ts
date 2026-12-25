import { useCallback, useEffect, useRef, useState } from 'react';
import { errorKey, gone, listPosts, posts as postStore, type ListParams, type Post } from './api';

/** One paged list of posts. Ignores repeated requests and answers that arrive after a refresh. */
export function usePosts(q: ListParams, limit = 10) {
  const key = JSON.stringify(q);
  const [st, setSt] = useState<{ ids: string[]; loading: boolean; done: boolean; error: ReturnType<typeof errorKey> | null }>({ ids: [], loading: true, done: false, error: null });
  const run = useRef(0), busy = useRef(false), last = useRef<Post | undefined>(undefined), done = useRef(false);

  const load = useCallback(async (reset: boolean) => {
    if (!reset && (busy.current || done.current)) return;
    const mine = reset ? ++run.current : run.current;
    busy.current = true;
    setSt(s => ({ ...s, loading: true, error: null }));
    try {
      const list = await listPosts(JSON.parse(key) as ListParams, reset ? undefined : last.current, limit);
      if (mine !== run.current) return;
      last.current = list.at(-1) ?? last.current;
      done.current = list.length < limit;
      setSt(s => {
        const ids = reset ? [] : s.ids, seen = new Set(ids);
        return { ids: [...ids, ...list.map(p => p.id).filter(i => !seen.has(i))], loading: false, done: done.current, error: null };
      });
    } catch (e) {
      if (mine !== run.current) return;
      console.error(e);
      setSt(s => ({ ...s, loading: false, error: errorKey(e) }));
    } finally { if (mine === run.current) busy.current = false; }
  }, [key, limit]);

  useEffect(() => { done.current = false; last.current = undefined; setSt({ ids: [], loading: true, done: false, error: null }); void load(true); }, [load]);

  const all = postStore.use(), g = gone.use();
  const items = st.ids.map(i => all[i]).filter(p => p && !g.posts.has(p.id) && !g.users.has(p.author_id));
  return { ...st, items, more: useCallback(() => load(false), [load]), refresh: useCallback(() => load(true), [load]) };
}
export type PostList = ReturnType<typeof usePosts>;
