import { useSyncExternalStore } from "react";

const subscribe = () => () => undefined;

/**
 * `false` on the server and on the browser's first paint (the hydration one), `true` from the next
 * one. Use it to draw only after mount whatever depends on something the server cannot know
 * (`localStorage`, a persisted store, the window width): until hydration the server and the client
 * draw the same thing, so there is no hydration warning.
 *
 * Unlike `useState` + `useEffect`, on a client-side navigation (no hydration) it is `true` from the
 * first paint: there is no server HTML to match.
 */
export const useHydrated = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );
