// STUB: Firestore removed — use useQuery + getSupabase() instead.
import { useQuery } from "@tanstack/react-query";

export function useFirestoreQuery<T = unknown>(_opts: any) {
  return useQuery<T[]>({
    queryKey: _opts.queryKey ?? ["stub"],
    queryFn: () => Promise.resolve([] as T[]),
    enabled: false,
  });
}

export function useFirestoreDoc<T = unknown>(_opts: any) {
  return useQuery<T | null>({
    queryKey: _opts.queryKey ?? ["stub-doc"],
    queryFn: () => Promise.resolve(null as T | null),
    enabled: false,
  });
}
