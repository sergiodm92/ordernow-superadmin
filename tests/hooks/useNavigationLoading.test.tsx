import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, renderHook } from "@testing-library/react";

const navigation = vi.hoisted(() => ({ pathname: "/dashboard" }));
vi.mock("next/navigation", () => ({ usePathname: () => navigation.pathname }));

import { useNavigationLoading } from "@/hooks/useNavigationLoading";

/** An anchor in the page (jsdom's location is http://localhost:3000/). */
const addLink = (href: string, attributes: Record<string, string> = {}) => {
  const link = document.createElement("a");
  link.href = href;
  link.textContent = "link";
  for (const [name, value] of Object.entries(attributes)) link.setAttribute(name, value);
  document.body.appendChild(link);
  return link;
};

/** Click, then let the 150 ms the overlay waits (so fast navigations never flash it) go by. */
const clickAndWait = (link: HTMLElement, init: MouseEventInit = {}) => {
  fireEvent.click(link, init);
  act(() => {
    vi.advanceTimersByTime(200);
  });
};

// jsdom cannot navigate ("Not implemented"): swallow the default action after every other listener ran.
const swallowNavigation = (event: Event) => event.preventDefault();

beforeEach(() => {
  vi.useFakeTimers();
  navigation.pathname = "/dashboard";
  window.addEventListener("click", swallowNavigation);
});

afterEach(() => {
  window.removeEventListener("click", swallowNavigation);
  document.body.innerHTML = "";
  vi.useRealTimers();
});

describe("useNavigationLoading: cuándo aparece el overlay", () => {
  it("un clic normal en un link a otra página de este sitio lo muestra, con el mensaje de esa página", () => {
    const { result } = renderHook(() => useNavigationLoading());

    clickAndWait(addLink("/dashboard/users"));

    expect(result.current.isLoading).toBe(true);
    expect(result.current.loadingMessage).toBe("Cargando usuarios...");
  });

  it("no espera a que nadie lo apague a mano: al cambiar la ruta se oculta solo", () => {
    const { result, rerender } = renderHook(() => useNavigationLoading());
    clickAndWait(addLink("/dashboard/plans"));
    expect(result.current.isLoading).toBe(true);

    navigation.pathname = "/dashboard/plans";
    rerender();

    expect(result.current.isLoading).toBe(false);
  });

  it("también cuando el link ya canceló el comportamiento por defecto: el <Link> de Next lo hace él mismo y navega por el cliente", () => {
    const { result } = renderHook(() => useNavigationLoading());
    // Como el <Link> de Next: un listener que corre antes y llama a preventDefault().
    document.body.addEventListener("click", (event) => event.preventDefault());

    clickAndWait(addLink("/dashboard/roles"));

    expect(result.current.isLoading).toBe(true);
  });

  it.each([
    ["Ctrl", { ctrlKey: true }],
    ["Cmd", { metaKey: true }],
    ["Shift", { shiftKey: true }],
    ["Alt", { altKey: true }],
    ["botón del medio", { button: 1 }],
    ["botón derecho", { button: 2 }],
  ])("un clic con %s no navega esta pestaña: no tapa la pantalla (antes quedaba trabado)", (_name, init) => {
    const { result } = renderHook(() => useNavigationLoading());

    clickAndWait(addLink("/dashboard/users"), init);

    expect(result.current.isLoading).toBe(false);
  });

  it.each([
    ["target=_blank", { target: "_blank" }],
    ["download", { download: "" }],
  ])("un link con %s tampoco", (_name, attributes) => {
    const { result } = renderHook(() => useNavigationLoading());

    clickAndWait(addLink("/dashboard/users", attributes));

    expect(result.current.isLoading).toBe(false);
  });

  it("un link con target=_self sí cuenta", () => {
    const { result } = renderHook(() => useNavigationLoading());

    clickAndWait(addLink("/dashboard/users", { target: "_self" }));

    expect(result.current.isLoading).toBe(true);
  });

  it.each([
    ["otro sitio", "https://example.com/dashboard/users"],
    ["la misma página", "/"],
    ["mailto", "mailto:ayuda@ordernow.test"],
  ])("un link a %s no lo muestra", (_name, href) => {
    const { result } = renderHook(() => useNavigationLoading());

    clickAndWait(addLink(href));

    expect(result.current.isLoading).toBe(false);
  });
});
