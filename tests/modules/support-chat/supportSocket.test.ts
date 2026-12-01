import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  RECONNECT_BASE_MS,
  RECONNECT_CEILING_MS,
  createSupportSocket,
  reconnectDelayMs,
} from "@/modules/support-chat/utils/supportSocket";
import { fakeStompFactory } from "../../helpers/fakeStomp";

const event = (overrides: object = {}) => ({
  eventType: "SUPPORT_MESSAGE",
  establishmentId: 12,
  messageId: 120,
  side: "RESTAURANT",
  createdAt: "2026-12-01T12:00:00Z",
  ...overrides,
});

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

/** random = 0 makes every wait the lowest of its range: 3 s, 6 s, 12 s, 24 s, then the 30 s ceiling. */
const setup = (getConnectHeaders: () => Promise<Record<string, string>> = async () => ({ Authorization: "Bearer t" })) => {
  const factory = fakeStompFactory();
  const getHeaders = vi.fn(getConnectHeaders);
  const socket = createSupportSocket({ createClient: factory.createClient, getConnectHeaders: getHeaders, random: () => 0 });
  const flush = () => vi.advanceTimersByTimeAsync(0);
  return { socket, factory, getHeaders, flush };
};

describe("reconnectDelayMs", () => {
  it("parte de unos 4 s y se duplica con cada fallo hasta el techo de 30 s, con +-25 % de azar", () => {
    expect(RECONNECT_BASE_MS).toBe(4_000);
    expect(RECONNECT_CEILING_MS).toBe(30_000);
    expect([1, 2, 3, 4, 5, 6].map((failures) => reconnectDelayMs(failures, () => 0))).toEqual([3_000, 6_000, 12_000, 24_000, 30_000, 30_000]);
    expect([1, 2, 3, 4, 5].map((failures) => reconnectDelayMs(failures, () => 1))).toEqual([5_000, 10_000, 20_000, 30_000, 30_000]);
  });

  it("el azar nunca hace que una espera sea menor que la anterior (las franjas no se pisan): crece SIEMPRE", () => {
    for (const [a, b] of [[1, 2], [2, 3], [3, 4], [4, 5]]) {
      expect(reconnectDelayMs(b, () => 0)).toBeGreaterThanOrEqual(reconnectDelayMs(a, () => 1));
    }
  });

  it("sin fallos cuenta como el primero, y un montón de fallos no pasa del techo", () => {
    expect(reconnectDelayMs(0, () => 0)).toBe(3_000);
    expect(reconnectDelayMs(500, () => 1)).toBe(30_000);
  });
});

describe("createSupportSocket: una conexión vale cuando el servidor CONFIRMA una suscripción", () => {
  it("el CONNECTED solo no alcanza: el estado sigue en 'connecting', nadie se entera y se pide un RECEIPT", async () => {
    const { socket, factory, flush } = setup();
    const connected = vi.fn();
    const statuses: string[] = [];
    socket.onConnected(connected);
    socket.onStatusChange((status) => statuses.push(status));
    socket.subscribe("/topic/support-admin", vi.fn());

    socket.start();
    await flush();
    expect(factory.latest().activated).toBe(true);
    expect(socket.getStatus()).toBe("connecting");

    factory.latest().open();
    expect(socket.getStatus()).toBe("connecting");
    expect(connected).not.toHaveBeenCalled();
    expect(factory.latest().subscribeCalls).toEqual(["/topic/support-admin"]);
    expect(factory.latest().receiptHeaders.get("/topic/support-admin")).toMatch(/^support-/);

    factory.latest().confirm();
    expect(socket.getStatus()).toBe("connected");
    expect(connected).toHaveBeenCalledTimes(1);
    expect(statuses).toEqual(["connecting", "connected"]);
  });

  it("los encabezados de CONNECT son los del momento de CADA intento", async () => {
    let token = "viejo";
    const { socket, factory, flush } = setup(async () => ({ Authorization: `Bearer ${token}` }));
    socket.subscribe("/topic/support-admin", vi.fn());
    socket.start();
    await flush();
    expect(factory.latest().hooks.connectHeaders).toEqual({ Authorization: "Bearer viejo" });

    token = "nuevo";
    factory.latest().open();
    factory.latest().refuse();
    await vi.advanceTimersByTimeAsync(3_000);

    expect(factory.clients).toHaveLength(2);
    expect(factory.latest().hooks.connectHeaders).toEqual({ Authorization: "Bearer nuevo" });
  });

  it("lo suscripto ANTES de conectar se suscribe al conectar, y cada evento llega a todos los oyentes del tema", async () => {
    const { socket, factory, flush } = setup();
    const first = vi.fn();
    const second = vi.fn();
    socket.subscribe("/topic/support-admin", first);
    socket.subscribe("/topic/support-admin", second);
    socket.start();
    await flush();
    expect(factory.latest().subscribeCalls).toEqual([]);

    factory.latest().openAndConfirm();
    // one STOMP subscription per topic, however many listeners it has
    expect(factory.latest().subscribeCalls).toEqual(["/topic/support-admin"]);

    factory.latest().emit("/topic/support-admin", event());
    expect(first).toHaveBeenCalledWith(expect.objectContaining({ eventType: "SUPPORT_MESSAGE", messageId: 120 }));
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("un evento que no se entiende (JSON roto, tipo desconocido) se ignora sin romper nada", async () => {
    const { socket, factory, flush } = setup();
    const handler = vi.fn();
    socket.subscribe("/topic/support-admin", handler);
    socket.start();
    await flush();
    factory.latest().openAndConfirm();

    factory.latest().emit("/topic/support-admin", "no es json");
    factory.latest().emit("/topic/support-admin", event({ eventType: "SUPPORT_TYPING" }));

    expect(handler).not.toHaveBeenCalled();
  });

  it("suscribirse con la conexión abierta suscribe al instante; el último que se va cierra la suscripción STOMP", async () => {
    const { socket, factory, flush } = setup();
    socket.subscribe("/topic/support-admin", vi.fn());
    socket.start();
    await flush();
    factory.latest().openAndConfirm();

    const stopA = socket.subscribe("/topic/support/12", vi.fn());
    const stopB = socket.subscribe("/topic/support/12", vi.fn());
    expect(factory.latest().subscribeCalls).toEqual(["/topic/support-admin", "/topic/support/12"]);

    stopA();
    expect(factory.latest().subscriptions.has("/topic/support/12")).toBe(true);
    stopB();
    expect(factory.latest().subscriptions.has("/topic/support/12")).toBe(false);
  });

  it("sin nada a lo que suscribirse no hay qué confirmar: el CONNECTED basta", async () => {
    const { socket, factory, flush } = setup();
    socket.start();
    await flush();
    factory.latest().open();
    expect(socket.getStatus()).toBe("connected");
  });
});

describe("createSupportSocket: un token rechazado NO es un bucle de reconexiones", () => {
  it("CONNECTED + ERROR una y otra vez: la espera CRECE (3, 6, 12, 24, 30, 30 s), nunca pasa a connected y nunca avisa", async () => {
    const { socket, factory, flush } = setup();
    const connected = vi.fn();
    const statuses: string[] = [];
    socket.onConnected(connected);
    socket.onStatusChange((status) => statuses.push(status));
    socket.subscribe("/topic/support-admin", vi.fn());
    socket.start();
    await flush();

    for (const [index, wait] of [3_000, 6_000, 12_000, 24_000, 30_000, 30_000].entries()) {
      const client = factory.latest();
      expect(factory.clients).toHaveLength(index + 1);
      client.open(); // the server answers CONNECTED even to an expired token...
      expect(socket.getStatus()).toBe("connecting");
      client.refuse(); // ...and only refuses the SUBSCRIBE: ERROR, then it hangs up

      expect(socket.getStatus()).toBe("disconnected");
      await vi.advanceTimersByTimeAsync(wait - 1);
      expect(factory.clients).toHaveLength(index + 1);
      await vi.advanceTimersByTimeAsync(1);
      expect(factory.clients).toHaveLength(index + 2);
    }

    expect(connected).not.toHaveBeenCalled();
    expect(statuses).not.toContain("connected");
  });

  it("el ERROR y el cierre del socket que lo sigue cuentan UN solo fallo, no dos", async () => {
    const { socket, factory, flush } = setup();
    socket.subscribe("/topic/support-admin", vi.fn());
    socket.start();
    await flush();

    factory.latest().open();
    factory.latest().refuse(); // onError + onClosed
    await vi.advanceTimersByTimeAsync(3_000); // the first wait, not the second one

    expect(factory.clients).toHaveLength(2);
  });

  it("un RECEIPT reinicia la cuenta: tras una conexión que funcionó, una caída vuelve a esperar lo mínimo", async () => {
    const { socket, factory, flush } = setup();
    socket.subscribe("/topic/support-admin", vi.fn());
    socket.start();
    await flush();

    // two failed attempts: the next wait would be 12 s
    factory.latest().open();
    factory.latest().refuse();
    await vi.advanceTimersByTimeAsync(3_000);
    factory.latest().open();
    factory.latest().refuse();
    await vi.advanceTimersByTimeAsync(6_000);
    expect(factory.clients).toHaveLength(3);

    // the third works
    factory.latest().openAndConfirm();
    expect(socket.getStatus()).toBe("connected");

    // it drops: back to the first wait, not the fourth
    factory.latest().drop();
    await vi.advanceTimersByTimeAsync(2_999);
    expect(factory.clients).toHaveLength(3);
    await vi.advanceTimersByTimeAsync(1);
    expect(factory.clients).toHaveLength(4);
  });

  it("un socket que cae sin llegar a CONNECTED también crece la espera", async () => {
    const { socket, factory, flush } = setup();
    socket.subscribe("/topic/support-admin", vi.fn());
    socket.start();
    await flush();

    factory.latest().drop();
    await vi.advanceTimersByTimeAsync(3_000);
    factory.latest().drop();
    await vi.advanceTimersByTimeAsync(5_999);
    expect(factory.clients).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(factory.clients).toHaveLength(3);
  });

  it("una sesión que no se pudo renovar es un fallo: no se conecta, y la espera crece", async () => {
    let fail = true;
    const { socket, factory, getHeaders, flush } = setup(async () => {
      if (fail) throw new Error("refresh failed");
      return { Authorization: "Bearer renovado" };
    });
    const statuses: string[] = [];
    socket.onStatusChange((status) => statuses.push(status));
    socket.subscribe("/topic/support-admin", vi.fn());
    socket.start();
    await flush();

    expect(factory.clients).toHaveLength(0);
    expect(socket.getStatus()).toBe("disconnected");
    await vi.advanceTimersByTimeAsync(3_000);
    expect(getHeaders).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(5_999);
    expect(getHeaders).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(getHeaders).toHaveBeenCalledTimes(3);
    expect(factory.clients).toHaveLength(0);

    // the session comes back: it connects
    fail = false;
    await vi.advanceTimersByTimeAsync(12_000);
    expect(factory.clients).toHaveLength(1);
    expect(factory.latest().hooks.connectHeaders).toEqual({ Authorization: "Bearer renovado" });
    expect(statuses).not.toContain("connected");
  });

  it("stop cancela el reintento pendiente y cierra el cliente", async () => {
    const { socket, factory, flush } = setup();
    socket.subscribe("/topic/support-admin", vi.fn());
    socket.start();
    await flush();
    const client = factory.latest();
    client.open();
    client.refuse();

    socket.stop();
    await vi.advanceTimersByTimeAsync(120_000);

    expect(factory.clients).toHaveLength(1);
    expect(client.deactivated).toBe(true);
    expect(socket.getStatus()).toBe("disconnected");
  });
});

describe("createSupportSocket: ciclo de vida", () => {
  it("tras una caída y la reconexión cada tema con oyentes se suscribe de nuevo y se avisa al CONFIRMARSE", async () => {
    const { socket, factory, flush } = setup();
    const connected = vi.fn();
    const handler = vi.fn();
    socket.onConnected(connected);
    socket.subscribe("/topic/support-admin", handler);
    socket.subscribe("/topic/support/12", handler);
    socket.start();
    await flush();
    factory.latest().openAndConfirm();
    expect(connected).toHaveBeenCalledTimes(1);

    factory.latest().drop();
    expect(socket.getStatus()).toBe("disconnected");
    await vi.advanceTimersByTimeAsync(3_000);
    expect(socket.getStatus()).toBe("connecting");

    const second = factory.latest();
    expect(second).not.toBe(factory.clients[0]);
    second.open();
    expect(connected).toHaveBeenCalledTimes(1);
    second.confirm();

    expect(socket.getStatus()).toBe("connected");
    expect(connected).toHaveBeenCalledTimes(2);
    expect(second.subscribeCalls).toEqual(["/topic/support-admin", "/topic/support/12"]);
    second.emit("/topic/support/12", event());
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("stop cierra el cliente; los avisos tardíos del cliente viejo no tocan el estado", async () => {
    const { socket, factory, flush } = setup();
    socket.subscribe("/topic/support-admin", vi.fn());
    socket.start();
    await flush();
    const old = factory.latest();
    old.openAndConfirm();

    socket.stop();
    expect(old.deactivated).toBe(true);
    expect(socket.getStatus()).toBe("disconnected");

    old.hooks.onConnected();
    old.hooks.onClosed();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(socket.getStatus()).toBe("disconnected");
    expect(factory.clients).toHaveLength(1);
  });

  it("después de stop se puede volver a start (React StrictMode): los oyentes siguen registrados", async () => {
    const { socket, factory, flush } = setup();
    const handler = vi.fn();
    socket.subscribe("/topic/support-admin", handler);
    socket.start();
    await flush();
    factory.latest().openAndConfirm();
    socket.stop();

    socket.start();
    await flush();
    expect(factory.clients).toHaveLength(2);
    factory.latest().openAndConfirm();
    factory.latest().emit("/topic/support-admin", event());
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("start dos veces seguidas no abre dos conexiones", async () => {
    const { socket, factory, flush } = setup();
    socket.start();
    socket.start();
    await flush();
    expect(factory.clients).toHaveLength(1);
  });
});
