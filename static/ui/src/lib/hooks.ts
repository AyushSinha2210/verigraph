import { useCallback, useEffect, useRef, useState } from 'preact/hooks';

export interface Loadable<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong. Try again.');

/** Loads data and ignores answers that arrive after a newer request or after the view closed. */
export function useLoad<T>(load: () => Promise<T>, deps: readonly unknown[]): Loadable<T> {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({
    data: null,
    error: null,
    loading: true
  });
  const latest = useRef(0);
  const reload = useCallback(() => {
    const request = ++latest.current;
    setState((current) => ({ ...current, loading: true, error: null }));
    load().then(
      (data) => request === latest.current && setState({ data, error: null, loading: false }),
      (error) => request === latest.current && setState({ data: null, error: messageOf(error), loading: false })
    );
  }, deps);
  useEffect(() => {
    reload();
    return () => {
      latest.current++;
    };
  }, [reload]);
  return { ...state, reload };
}

/** Runs one action at a time and keeps its error on screen until the next attempt. */
export function useAction(): {
  busy: string | null;
  error: string | null;
  run: (name: string, action: () => Promise<unknown>) => Promise<void>;
} {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async (name: string, action: () => Promise<unknown>) => {
    setBusy(name);
    setError(null);
    try {
      await action();
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(null);
    }
  }, []);
  return { busy, error, run };
}
