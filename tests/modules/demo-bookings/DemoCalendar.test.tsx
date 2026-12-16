import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Con los diálogos de Radix en jsdom, en frío o con la máquina cargada, 1 s de espera se queda corto.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const service = vi.hoisted(() => ({
  DEMO_BOOKINGS_PAGE_SIZE: 20,
  getDemoBookingsPageService: vi.fn(),
  getUpcomingDemoBookingsCountService: vi.fn(),
  updateDemoBookingStatusService: vi.fn(),
  deleteDemoBookingService: vi.fn(),
  getDemoAvailabilityService: vi.fn(),
  setDemoAvailabilityService: vi.fn(),
}));
vi.mock("@/modules/demo-bookings/services/demoBookingsService", () => service);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { DemoBookingsScreen } from "@/modules/demo-bookings/components/DemoBookingsScreen";
import { makeCalendarBooking, makeDemoAvailability, makeDemoBookingsPage } from "../../helpers/demoBookings";

/** Tuesday 15/12/2026, 12:00 in Argentina (15:00 UTC): the day the helpers call "today". */
const NOW = new Date("2026-12-15T15:00:00.000Z");

const WINDOWS = [
  { date: "2026-12-15", startHour: 10, endHour: 18 },
  { date: "2026-12-24", startHour: 9, endHour: 20 },
  { date: "2026-12-28", startHour: 9, endHour: 12 },
];

const carla = makeCalendarBooking({ id: 21, name: "Carla Ruiz", company: "Café Sur", phone: null, date: "2026-12-24", startHour: 11, startsAt: "2026-12-24T14:00:00.000Z", endsAt: "2026-12-24T15:00:00.000Z" });
const diego = makeCalendarBooking({ id: 22, name: "Diego Pardo", company: null, phone: "+54 11 4444-0000", date: "2026-12-24", startHour: 15, startsAt: "2026-12-24T18:00:00.000Z", endsAt: "2026-12-24T19:00:00.000Z" });
// Booked at 15:00 and then the windows of that day were narrowed to 9-12: it stays booked, outside every window
const elena = makeCalendarBooking({ id: 23, name: "Elena Gil", company: "Pampa", phone: null, date: "2026-12-28", startHour: 15, startsAt: "2026-12-28T18:00:00.000Z", endsAt: "2026-12-28T19:00:00.000Z" });

const renderScreen = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <DemoBookingsScreen />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

beforeEach(() => {
  vi.clearAllMocks();
  // Only the clock: the timers (Radix, userEvent) keep running
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  service.getDemoBookingsPageService.mockResolvedValue(makeDemoBookingsPage([]));
  service.getUpcomingDemoBookingsCountService.mockResolvedValue(0);
  service.getDemoAvailabilityService.mockResolvedValue(makeDemoAvailability(WINDOWS, { bookings: [carla, diego, elena] }));
  service.updateDemoBookingStatusService.mockImplementation(async (id: number, status: string) => ({ ...carla, id, status }));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("DemoBookingsScreen: el calendario de demos", () => {
  const day = (label: string) => screen.getByRole("button", { name: label });

  const openCalendar = async () => {
    const user = renderScreen();
    await user.click(await screen.findByRole("tab", { name: "Calendario" }));
    await screen.findByRole("heading", { name: "Diciembre 2026" });
    return user;
  };

  it("dice en cada día cuántas demos tiene, y distingue un día abierto sin demos de uno cerrado", async () => {
    await openCalendar();

    expect(day("jueves, 24 de diciembre de 2026: 2 demos")).toBeEnabled();
    expect(day("lunes, 28 de diciembre de 2026: 1 demo")).toBeEnabled();
    expect(day("martes, 15 de diciembre de 2026: sin demos")).toBeEnabled();
    expect(day("viernes, 18 de diciembre de 2026: cerrado")).toBeEnabled();
    expect(screen.getByText("3 demos agendadas en 2 días.")).toBeInTheDocument();
  });

  it("abre en el próximo día con demos y lo muestra hora por hora, con quién agendó cada una", async () => {
    await openCalendar();

    const agenda = screen.getByRole("region", { name: /Horas del jueves, 24 de diciembre de 2026/ });
    expect(within(agenda).getByRole("heading", { name: "Jueves, 24 de diciembre de 2026" })).toBeInTheDocument();
    // 9 a 20 son 11 horas: 2 reservadas y 9 libres
    expect(within(agenda).getByText(/2 demos · 9 horas libres/)).toBeInTheDocument();
    expect(within(agenda).getByRole("button", { name: "Ver la demo de Carla Ruiz de las 11:00" })).toHaveTextContent("Café Sur");
    expect(within(agenda).getByRole("button", { name: "Ver la demo de Diego Pardo de las 15:00" })).toHaveTextContent("+54 11 4444-0000");
    expect(within(agenda).getByText("09:00")).toBeInTheDocument();
    expect(within(agenda).getAllByText("Libre")).toHaveLength(9);
  });

  it("tocar otro día cambia el detalle, y tocarlo otra vez lo cierra", async () => {
    const user = await openCalendar();

    await user.click(day("lunes, 28 de diciembre de 2026: 1 demo"));
    expect(screen.getByRole("heading", { name: "Lunes, 28 de diciembre de 2026" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Jueves, 24 de diciembre de 2026" })).not.toBeInTheDocument();

    await user.click(day("lunes, 28 de diciembre de 2026: 1 demo"));
    expect(screen.getByText(/Toca un día del calendario para ver sus horas una por una/)).toBeInTheDocument();
  });

  it("un día cerrado dice que nadie puede agendar y dónde abrirlo", async () => {
    const user = await openCalendar();

    await user.click(day("viernes, 18 de diciembre de 2026: cerrado"));

    expect(screen.getByText(/Este día está cerrado: nadie puede agendar una demo/)).toBeInTheDocument();
    expect(screen.getByText(/pestaña «Disponibilidad»/)).toBeInTheDocument();
  });

  it("una demo que quedó fuera de las franjas se marca, y las horas que nadie da se juntan en una línea", async () => {
    const user = await openCalendar();

    await user.click(day("lunes, 28 de diciembre de 2026: 1 demo"));

    const agenda = screen.getByRole("region", { name: /Horas del lunes, 28 de diciembre de 2026/ });
    expect(within(agenda).getByRole("button", { name: "Ver la demo de Elena Gil de las 15:00" })).toHaveTextContent("Fuera de tus horas: sigue agendada.");
    expect(within(agenda).getByText("12:00 a 15:00 · sin horario")).toBeInTheDocument();
  });

  it("las horas de hoy que ya empezaron dicen que ya pasaron, y no cuentan como libres", async () => {
    const user = await openCalendar();

    await user.click(day("martes, 15 de diciembre de 2026: sin demos"));

    const agenda = screen.getByRole("region", { name: /Horas del martes, 15 de diciembre de 2026/ });
    // Son las 12:00: las 10, 11 y 12 ya empezaron; quedan 13 a 17
    expect(within(agenda).getAllByText("Ya pasó")).toHaveLength(3);
    expect(within(agenda).getAllByText("Libre")).toHaveLength(5);
    expect(within(agenda).getByText(/0 demos · 5 horas libres/)).toBeInTheDocument();
  });

  it("abrir una demo del día muestra todo de ella, y cancelarla refresca el calendario", async () => {
    const user = await openCalendar();

    await user.click(screen.getByRole("button", { name: "Ver la demo de Carla Ruiz de las 11:00" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Demo con Carla Ruiz")).toBeInTheDocument();

    service.getDemoAvailabilityService.mockResolvedValue(makeDemoAvailability(WINDOWS, { bookings: [diego, elena] }));
    await user.click(within(dialog).getByRole("button", { name: /Cancelar demo|Cancelar la demo/ }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Cancelar la demo" }));

    await waitFor(() => expect(service.updateDemoBookingStatusService).toHaveBeenCalledWith(21, "CANCELED"));
    // La hora quedó libre: el día ahora tiene una demo menos
    expect(await screen.findByRole("button", { name: "jueves, 24 de diciembre de 2026: 1 demo" })).toBeInTheDocument();
  });

  it("sin demos lo dice, y no inventa un día elegido", async () => {
    service.getDemoAvailabilityService.mockResolvedValue(makeDemoAvailability(WINDOWS, { bookings: [] }));
    await openCalendar();

    expect(screen.getByText("Todavía no hay demos agendadas.")).toBeInTheDocument();
    expect(screen.getByText(/Toca un día del calendario/)).toBeInTheDocument();
  });

  it("si el calendario no carga, lo dice y deja reintentar", async () => {
    service.getDemoAvailabilityService.mockRejectedValue(new Error("boom"));
    const user = renderScreen();
    await user.click(await screen.findByRole("tab", { name: "Calendario" }));

    expect(await screen.findByText("No se pudo cargar el calendario.")).toBeInTheDocument();
    service.getDemoAvailabilityService.mockResolvedValue(makeDemoAvailability(WINDOWS, { bookings: [carla] }));
    await user.click(screen.getByRole("button", { name: /Reintentar/ }));

    expect(await screen.findByRole("heading", { name: "Diciembre 2026" })).toBeInTheDocument();
  });
});

describe("DemoBookingsScreen: la disponibilidad marca las horas reservadas", () => {
  const day = (label: string) => screen.getByRole("button", { name: label });

  const openAvailability = async () => {
    const user = renderScreen();
    await user.click(await screen.findByRole("tab", { name: "Disponibilidad" }));
    await screen.findByRole("heading", { name: "Diciembre 2026" });
    return user;
  };

  it("el calendario marca los días con demos ya reservadas y las cuenta arriba", async () => {
    await openAvailability();

    expect(day("jueves, 24 de diciembre de 2026: 9–20, 2 reservadas")).toBeInTheDocument();
    expect(day("lunes, 28 de diciembre de 2026: 9–12, 1 reservada")).toBeInTheDocument();
    // Un día sin demos reservadas queda como antes
    expect(day("martes, 15 de diciembre de 2026: 10–18")).toBeInTheDocument();
    expect(screen.getByText(/3 reservadas/)).toBeInTheDocument();
  });

  it("al marcar un día, el editor distingue las horas reservadas y dice de quién son", async () => {
    const user = await openAvailability();

    await user.click(day("jueves, 24 de diciembre de 2026: 9–20, 2 reservadas"));

    const editor = screen.getByRole("region", { name: "Horas de los días elegidos" });
    expect(within(editor).getByText("Ya hay 2 demos reservadas")).toBeInTheDocument();
    const hours = within(editor).getByRole("list", { name: "Horas del día" });
    expect(within(hours).getByText("11:00 · Carla Ruiz")).toBeInTheDocument();
    expect(within(hours).getByText("15:00 · Diego Pardo")).toBeInTheDocument();
    // Las libres van sin nombre
    expect(within(hours).getByText("09:00")).toBeInTheDocument();
    expect(within(editor).getByText(/Guardar no toca las demos ya agendadas/)).toBeInTheDocument();
  });

  it("un día sin demos reservadas no dibuja nada de eso", async () => {
    const user = await openAvailability();

    await user.click(day("martes, 15 de diciembre de 2026: 10–18"));

    const editor = screen.getByRole("region", { name: "Horas de los días elegidos" });
    expect(within(editor).queryByText(/Ya hay/)).not.toBeInTheDocument();
    expect(within(editor).queryByRole("list", { name: "Horas del día" })).not.toBeInTheDocument();
  });

  it("avisa cuando las franjas nuevas dejan fuera una demo ya reservada, y no la quita", async () => {
    const user = await openAvailability();
    await user.click(day("jueves, 24 de diciembre de 2026: 9–20, 2 reservadas"));

    // De 13 a 20: la demo de las 11 queda fuera
    await user.selectOptions(screen.getByLabelText("Desde"), "13");

    const editor = screen.getByRole("region", { name: "Horas de los días elegidos" });
    expect(within(editor).getByText(/Una demo queda fuera de las franjas: sigue agendada igual/)).toBeInTheDocument();
    expect(within(editor).getByText("11:00 · Carla Ruiz")).toHaveClass("border-dashed");
    expect(within(editor).getByText("15:00 · Diego Pardo")).not.toHaveClass("border-dashed");
  });

  it("con varios días elegidos lista las demos con su día y hora", async () => {
    const user = await openAvailability();

    await user.click(day("jueves, 24 de diciembre de 2026: 9–20, 2 reservadas"));
    await user.click(day("lunes, 28 de diciembre de 2026: 9–12, 1 reservada"));

    const editor = screen.getByRole("region", { name: "Horas de los días elegidos" });
    expect(within(editor).getByText("3 demos reservadas en estos días")).toBeInTheDocument();
    expect(within(editor).getByText("24/12 · 11:00")).toBeInTheDocument();
    expect(within(editor).getByText("28/12 · 15:00")).toBeInTheDocument();
    expect(within(editor).getByText("Elena Gil")).toBeInTheDocument();
    // Su hora no está en las franjas comunes del día elegido: lo dice
    expect(within(editor).getAllByText("fuera de tus horas").length).toBeGreaterThan(0);
  });

  it("guardar manda solo los días y las franjas: las demos no viajan", async () => {
    service.setDemoAvailabilityService.mockResolvedValue(makeDemoAvailability(WINDOWS, { bookings: [carla, diego, elena] }));
    const user = await openAvailability();

    await user.click(day("jueves, 24 de diciembre de 2026: 9–20, 2 reservadas"));
    await user.click(screen.getByRole("button", { name: "Guardar este día" }));

    await waitFor(() => expect(service.setDemoAvailabilityService).toHaveBeenCalledWith({ dates: ["2026-12-24"], windows: [{ startHour: 9, endHour: 20 }] }));
  });
});
