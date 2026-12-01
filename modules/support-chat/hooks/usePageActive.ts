import { useEffect, useState } from "react";

const isActive = (): boolean => typeof document !== "undefined" && document.visibilityState === "visible" && document.hasFocus();

/** True while the tab is visible AND the window has focus: the only time "the admin read it" is true. */
export const usePageActive = (): boolean => {
  const [active, setActive] = useState(isActive);

  useEffect(() => {
    const update = () => setActive(isActive());
    update();
    document.addEventListener("visibilitychange", update);
    window.addEventListener("focus", update);
    window.addEventListener("blur", update);
    return () => {
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("focus", update);
      window.removeEventListener("blur", update);
    };
  }, []);

  return active;
};
