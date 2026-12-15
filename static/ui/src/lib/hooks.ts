import { useCallback, useEffect, useRef, useState } from 'preact/hooks';

export interface Loadable<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong. Try again.');
