import { create } from "zustand";

interface OpenThreadState {
  /** The restaurant whose thread the chat page shows right now (null: none, or not on the chat page). */
  establishmentId: number | null;
  setOpen: (establishmentId: number | null) => void;
}

/** Tells the toast watcher, mounted in the shell, which conversation the admin is looking at. */
export const useOpenThreadStore = create<OpenThreadState>()((set) => ({
  establishmentId: null,
  setOpen: (establishmentId) => set({ establishmentId }),
}));
