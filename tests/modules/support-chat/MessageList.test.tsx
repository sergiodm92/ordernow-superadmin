import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.setConfig({ testTimeout: 30_000 });

import { MessageList } from "@/modules/support-chat/components/MessageList";
import type { SupportMessage } from "@/modules/support-chat/types/supportChat";
import { makeMessage } from "../../helpers/supportChat";

const noop = () => undefined;

const renderList = (messages: SupportMessage[], props: Partial<Parameters<typeof MessageList>[0]> = {}) => {
  const all = {
    ownerName: "Juan Pérez",
    otherReadUpTo: 0,
    hasOlder: false,
    loadingOlder: false,
    onLoadOlder: async () => undefined,
    editingMessageId: null,
    deletingMessageId: null,
    onEdit: noop,
    onDelete: async () => undefined,
    onNearBottomChange: noop,
    ...props,
  };
  const view = render(<MessageList messages={messages} {...all} />);
  return { ...view, rerenderWith: (next: SupportMessage[]) => view.rerender(<MessageList messages={next} {...all} />) };
};

/** jsdom has no layout: the list's metrics are whatever the test says, and can change. */
const withMetrics = (log: HTMLElement, metrics: { height: number; client: number }) => {
  Object.defineProperty(log, "scrollHeight", { configurable: true, get: () => metrics.height });
  Object.defineProperty(log, "clientHeight", { configurable: true, get: () => metrics.client });
};

const messageAt = (id: number, createdAt: Date, body = `mensaje ${id}`) => makeMessage({ id, body, createdAt: createdAt.toISOString() });

afterEach(() => {
  vi.useRealTimers();
});

describe("MessageList: mensajes anteriores", () => {
  it("al llegar los anteriores el hilo conserva el lugar: el scroll baja lo que creció el contenido", async () => {
    const metrics = { height: 2000, client: 400 };
    const first = [makeMessage({ id: 41 }), makeMessage({ id: 42 })];
    const { rerenderWith } = renderList(first, { hasOlder: true });
    const log = screen.getByRole("log", { name: "Mensajes" });
    withMetrics(log, metrics);
    log.scrollTop = 0;
    fireEvent.scroll(log);

    // 1200 px of older messages land on top
    metrics.height = 3200;
    rerenderWith([makeMessage({ id: 3 }), makeMessage({ id: 4 }), ...first]);

    expect(log.scrollTop).toBe(1200);
  });

  it("si la lectura de los anteriores FALLA no queda nada pendiente: un mensaje nuevo después no hace saltar la lista", async () => {
    const metrics = { height: 2000, client: 400 };
    const first = [makeMessage({ id: 41 }), makeMessage({ id: 42 })];
    const onLoadOlder = vi.fn(() => Promise.reject(new Error("boom")));
    const { rerenderWith } = renderList(first, { hasOlder: true, onLoadOlder });
    const log = screen.getByRole("log", { name: "Mensajes" });
    withMetrics(log, metrics);
    log.scrollTop = 100;
    fireEvent.scroll(log);

    await userEvent.click(screen.getByRole("button", { name: "Ver mensajes anteriores" }));
    expect(onLoadOlder).toHaveBeenCalledTimes(1);

    // the restaurant writes; the content grows below and the admin is up in the list
    metrics.height = 2100;
    rerenderWith([...first, makeMessage({ id: 43, body: "nuevo" })]);

    expect(log.scrollTop).toBe(100);
    expect(screen.getByRole("button", { name: "Mensajes nuevos" })).toBeInTheDocument();
  });

  it("un cambio que no son mensajes anteriores (uno nuevo al final) no se confunde con ellos aunque se esté cargando", async () => {
    const metrics = { height: 2000, client: 400 };
    const first = [makeMessage({ id: 41 }), makeMessage({ id: 42 })];
    let finish: () => void = () => undefined;
    const onLoadOlder = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const { rerenderWith } = renderList(first, { hasOlder: true, onLoadOlder });
    const log = screen.getByRole("log", { name: "Mensajes" });
    withMetrics(log, metrics);
    log.scrollTop = 100;
    fireEvent.scroll(log);

    await userEvent.click(screen.getByRole("button", { name: "Ver mensajes anteriores" }));
    metrics.height = 2100;
    rerenderWith([...first, makeMessage({ id: 43 })]);
    expect(log.scrollTop).toBe(100);

    // later the older ones do land: now the place is restored
    metrics.height = 3300;
    await act(async () => {
      finish();
    });
    rerenderWith([makeMessage({ id: 3 }), ...first, makeMessage({ id: 43 })]);
    expect(log.scrollTop).toBe(100 + (3300 - 2100));
  });
});

describe("MessageList: 'Hoy' y 'Ayer' después de medianoche", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it("con la pestaña abierta cuando cambia el día, los separadores se vuelven a nombrar (en un minuto como mucho)", () => {
    vi.setSystemTime(new Date(2026, 11, 1, 23, 58));
    renderList([messageAt(1, new Date(2026, 11, 1, 23, 50))]);
    expect(screen.getByText("Hoy")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(3 * 60_000); // 00:01 of the next day
    });

    expect(screen.getByText("Ayer")).toBeInTheDocument();
    expect(screen.queryByText("Hoy")).not.toBeInTheDocument();
  });
});
