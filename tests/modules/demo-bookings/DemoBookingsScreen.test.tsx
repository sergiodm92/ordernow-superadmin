import { beforeEach, describe, expect, it, vi } from "vitest";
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
import { makeDemoAvailability, makeDemoBooking, makeDemoBookingsPage } from "../../helpers/demoBookings";

const ana = makeDemoBooking();
const luis = makeDemoBooking({ id: 18, name: "Luis Paz", email: "luis@example.com", company: null, phone: null, notes: null, startsAt: "2026-12-16T14:00:00.000Z" });

const renderScreen = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <DemoBookingsScreen />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

const lastQuery = () => service.getDemoBookingsPageService.mock.calls.at(-1)?.[0];

beforeEach(() => {
  vi.clearAllMocks();
  service.getDemoBookingsPageService.mockResolvedValue(makeDemoBookingsPage([ana, luis]));
  service.getUpcomingDemoBookingsCountService.mockResolvedValue(2);
  service.getDemoAvailabilityService.mockResolvedValue(makeDemoAvailability([{ date: "2026-12-15", startHour: 10, endHour: 18 }]));
  service.updateDemoBookingStatusService.mockImplementation(async (id: number, status: string) =>
    makeDemoBooking({ id, status: status as never, statusChangedAt: "2026-12-12T19:00:00.000Z" })
  );
  service.deleteDemoBookingService.mockResolvedValue(undefined);
});

describe("DemoBookingsScreen: la lista", () => {
  it("abre en «Próximas» con la cuenta y lista quién, cuándo (hora de Argentina) y el negocio", async () => {
    renderScreen();

    expect(await screen.findByText("Ana Gómez")).toBeInTheDocument();
    expect(screen.getByText("Luis Paz")).toBeInTheDocument();
    expect(screen.getByText(/15\/12\/2026.*10:00/)).toBeInTheDocument();
    expect(screen.getByText("La Bambina")).toBeInTheDocument();
    expect(lastQuery()).toMatchObject({ page: 0, size: 20, status: "SCHEDULED" });
    expect(await screen.findByRole("button", { name: "Próximas (2)" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("2 demos en total · horas de Argentina")).toBeInTheDocument();
  });

  it("cambiar de pestaña pide ese estado desde la primera página", async () => {
    const user = renderScreen();
    await screen.findByText("Ana Gómez");

    await user.click(screen.getByRole("button", { name: "Canceladas" }));

    await waitFor(() => expect(lastQuery()).toMatchObject({ page: 0, status: "CANCELED" }));
    expect(screen.getByRole("button", { name: "Canceladas" })).toHaveAttribute("aria-pressed", "true");
  });

  it("busca por texto recién cuando se deja de escribir y no manda espacios", async () => {
    const user = renderScreen();
    await screen.findByText("Ana Gómez");
    service.getDemoBookingsPageService.mockClear();

    await user.type(screen.getByLabelText("Buscar por nombre, email o negocio"), "  bambina ");

    await waitFor(() => expect(lastQuery()).toMatchObject({ status: "SCHEDULED", search: "bambina" }));
    expect(service.getDemoBookingsPageService.mock.calls.length).toBeLessThanOrEqual(2);
  });

  it("sin demos dice qué esperar y ofrece ver todas", async () => {
    service.getDemoBookingsPageService.mockResolvedValue(makeDemoBookingsPage([]));
    const user = renderScreen();

    expect(await screen.findByText("Nada por dar")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ver todas las demos" }));

    await waitFor(() => expect(lastQuery()).toMatchObject({ status: "ALL" }));
  });

  it("avisa que nadie puede agendar mientras no haya disponibilidad cargada", async () => {
    service.getDemoAvailabilityService.mockResolvedValue(makeDemoAvailability([]));
    renderScreen();

    expect(await screen.findByText(/nadie puede agendar una demo/)).toBeInTheDocument();
  });

  it("no avisa nada cuando ya hay disponibilidad", async () => {
    renderScreen();
    await screen.findByText("Ana Gómez");

    expect(screen.queryByText(/nadie puede agendar una demo/)).not.toBeInTheDocument();
  });

  it("marca una demo como hecha desde su fila", async () => {
    const user = renderScreen();
    await screen.findByText("Ana Gómez");

    await user.click(screen.getByRole("button", { name: "Marcar como hecha la demo de Ana Gómez" }));

    await waitFor(() => expect(service.updateDemoBookingStatusService).toHaveBeenCalledWith(17, "COMPLETED"));
    expect(toast.success).toHaveBeenCalledWith("Demo marcada como hecha");
  });

  it("cancelar pide confirmación, dice que la hora queda libre y recién entonces cancela", async () => {
    const user = renderScreen();
    await screen.findByText("Ana Gómez");

    await user.click(screen.getByRole("button", { name: "Cancelar la demo de Ana Gómez" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(/La hora queda libre/)).toBeInTheDocument();
    expect(service.updateDemoBookingStatusService).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Cancelar la demo" }));

    await waitFor(() => expect(service.updateDemoBookingStatusService).toHaveBeenCalledWith(17, "CANCELED"));
    expect(toast.success).toHaveBeenCalledWith("Demo cancelada: la hora quedó libre");
  });

  it("eliminar pide confirmación y borra la demo", async () => {
    const user = renderScreen();
    await screen.findByText("Ana Gómez");

    await user.click(screen.getByRole("button", { name: "Eliminar la demo de Ana Gómez" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Eliminar" }));

    await waitFor(() => expect(service.deleteDemoBookingService).toHaveBeenCalledWith(17));
    expect(toast.success).toHaveBeenCalledWith("Demo eliminada");
  });

  it("una demo que ya pasó sin marcar avisa que hay que cerrarla", async () => {
    service.getDemoBookingsPageService.mockResolvedValue(makeDemoBookingsPage([makeDemoBooking({ startsAt: "2020-01-07T13:00:00.000Z" })]));
    renderScreen();

    expect(await screen.findByText(/Ya empezó/)).toBeInTheDocument();
  });

  it("abrir una demo muestra todo: negocio, teléfono con WhatsApp, lo que quiere ver y el mail para escribirle", async () => {
    const user = renderScreen();
    await screen.findByText("Ana Gómez");

    await user.click(screen.getByRole("button", { name: "Ver la demo de Ana Gómez" }));
    const dialog = await screen.findByRole("dialog");

    expect(within(dialog).getByText("Demo con Ana Gómez")).toBeInTheDocument();
    expect(within(dialog).getByTestId("demo-notes")).toHaveTextContent("Tengo dos locales y quiero ver el delivery.");
    expect(within(dialog).getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", "https://wa.me/541155551234");
    expect(within(dialog).getByRole("link", { name: "+54 11 5555-1234" })).toHaveAttribute("href", "tel:+54 11 5555-1234");
    expect(within(dialog).getByRole("link", { name: /Escribirle/ }).getAttribute("href")).toMatch(/^mailto:ana@example\.com\?subject=/);
    expect(within(dialog).getByText(/desde 190\.123\.45\.67/)).toBeInTheDocument();
  });

  it("una demo cancelada se puede volver a agendar desde su detalle", async () => {
    service.getDemoBookingsPageService.mockResolvedValue(makeDemoBookingsPage([makeDemoBooking({ status: "CANCELED" })]));
    const user = renderScreen();
    await screen.findByText("Ana Gómez");

    await user.click(screen.getByRole("button", { name: "Ver la demo de Ana Gómez" }));
    await user.click(await screen.findByRole("button", { name: "Volver a agendada" }));

    await waitFor(() => expect(service.updateDemoBookingStatusService).toHaveBeenCalledWith(17, "SCHEDULED"));
  });

  it("si la lista no carga, lo dice y deja reintentar", async () => {
    service.getDemoBookingsPageService.mockRejectedValueOnce(new Error("boom"));
    const user = renderScreen();

    expect(await screen.findByText("No se pudieron cargar las demos.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Reintentar/ }));

    expect(await screen.findByText("Ana Gómez")).toBeInTheDocument();
  });
});

describe("DemoBookingsScreen: la disponibilidad", () => {
  const TUESDAY_15 = "martes, 15 de diciembre de 2026: 10–18";
  const day = (label: string) => screen.getByRole("button", { name: label });

  const openAvailability = async () => {
    const user = renderScreen();
    await screen.findByText("Ana Gómez");
    await user.click(screen.getByRole("tab", { name: "Disponibilidad" }));
    await screen.findByRole("heading", { name: "Diciembre 2026" });
    return user;
  };

  it("muestra el mes de hoy con los días abiertos y sus horas, y el último día que se puede abrir", async () => {
    await openAvailability();

    expect(day(TUESDAY_15)).toBeEnabled();
    expect(day("miércoles, 16 de diciembre de 2026: sin demos")).toBeEnabled();
    expect(screen.getByText("1 día abierto · 8 demos posibles")).toBeInTheDocument();
    expect(screen.getByText(/hasta el 15\/06\/2027 \(6 meses\)/)).toBeInTheDocument();
  });

  it("los días que ya pasaron no se pueden abrir", async () => {
    await openAvailability();

    expect(day("lunes, 14 de diciembre de 2026: sin demos")).toBeDisabled();
  });

  it("marcar un día carga sus horas en el editor, y cerrar la elección lo vacía", async () => {
    const user = await openAvailability();
    expect(screen.queryByLabelText("Desde")).not.toBeInTheDocument();

    await user.click(day(TUESDAY_15));

    expect(screen.getByRole("heading", { name: /Martes, 15 de diciembre de 2026/ })).toBeInTheDocument();
    expect(screen.getByLabelText("Desde")).toHaveValue("10");
    expect(screen.getByLabelText("Hasta")).toHaveValue("18");
    expect(day(TUESDAY_15)).toHaveAttribute("aria-pressed", "true");

    await user.click(screen.getByRole("button", { name: "Quitar elección" }));
    expect(screen.queryByLabelText("Desde")).not.toBeInTheDocument();
  });

  it("abre un día cerrado: agrega una franja y guarda SOLO ese día", async () => {
    service.setDemoAvailabilityService.mockResolvedValue(
      makeDemoAvailability([
        { date: "2026-12-15", startHour: 10, endHour: 18 },
        { date: "2026-12-16", startHour: 9, endHour: 13 },
      ])
    );
    const user = await openAvailability();

    await user.click(day("miércoles, 16 de diciembre de 2026: sin demos"));
    await user.click(screen.getByRole("button", { name: "Agregar franja" }));
    expect(screen.getByLabelText("Desde")).toHaveValue("9");
    expect(screen.getByLabelText("Hasta")).toHaveValue("13");
    await user.click(screen.getByRole("button", { name: "Guardar este día" }));

    await waitFor(() =>
      expect(service.setDemoAvailabilityService).toHaveBeenCalledWith({ dates: ["2026-12-16"], windows: [{ startHour: 9, endHour: 13 }] })
    );
    expect(toast.success).toHaveBeenCalledWith("Disponibilidad guardada: 1 día");
    // La elección se limpia al guardar y el día queda abierto
    await waitFor(() => expect(screen.queryByLabelText("Desde")).not.toBeInTheDocument());
    expect(await screen.findByText("2 días abiertos · 12 demos posibles")).toBeInTheDocument();
  });

  it("marca varios días y aplica las mismas horas a todos de una vez", async () => {
    service.setDemoAvailabilityService.mockResolvedValue(makeDemoAvailability([]));
    const user = await openAvailability();

    await user.click(day("miércoles, 16 de diciembre de 2026: sin demos"));
    await user.click(day("jueves, 17 de diciembre de 2026: sin demos"));
    expect(screen.getByRole("heading", { name: "2 días elegidos" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Agregar franja" }));
    await user.click(screen.getByRole("button", { name: "Aplicar a 2 días" }));

    await waitFor(() =>
      expect(service.setDemoAvailabilityService).toHaveBeenCalledWith({
        dates: ["2026-12-16", "2026-12-17"],
        windows: [{ startHour: 9, endHour: 13 }],
      })
    );
    expect(toast.success).toHaveBeenCalledWith("Disponibilidad guardada: 2 días");
  });

  it("la cabecera de un día de la semana marca ese día en todo el mes, desde hoy", async () => {
    const user = await openAvailability();

    await user.click(screen.getByRole("button", { name: "Elegir todos los martes de Diciembre 2026" }));

    expect(screen.getByRole("heading", { name: "3 días elegidos" })).toBeInTheDocument(); // 15, 22 y 29
    expect(day(TUESDAY_15)).toHaveAttribute("aria-pressed", "true");
    expect(day("martes, 22 de diciembre de 2026: sin demos")).toHaveAttribute("aria-pressed", "true");
    // Tocarla otra vez desmarca los tres
    await user.click(screen.getByRole("button", { name: "Elegir todos los martes de Diciembre 2026" }));
    expect(screen.queryByRole("heading", { name: "3 días elegidos" })).not.toBeInTheDocument();
  });

  it("«Todo el mes» marca los días que se pueden abrir de ese mes", async () => {
    const user = await openAvailability();

    await user.click(screen.getByRole("button", { name: "Todo el mes" }));

    expect(screen.getByRole("heading", { name: "17 días elegidos" })).toBeInTheDocument(); // del 15 al 31
  });

  it("avisa cuando los días elegidos tienen horas distintas: lo que se cargue las reemplaza todas", async () => {
    const user = await openAvailability();

    await user.click(day(TUESDAY_15));
    await user.click(day("miércoles, 16 de diciembre de 2026: sin demos"));

    expect(screen.getByText(/tienen horas distintas/)).toBeInTheDocument();
  });

  it("cierra un día con «Cerrar este día»: manda ese día sin franjas", async () => {
    service.setDemoAvailabilityService.mockResolvedValue(makeDemoAvailability([]));
    const user = await openAvailability();

    await user.click(day(TUESDAY_15));
    await user.click(screen.getByRole("button", { name: "Cerrar este día" }));

    await waitFor(() => expect(service.setDemoAvailabilityService).toHaveBeenCalledWith({ dates: ["2026-12-15"], windows: [] }));
    expect(await screen.findByText(/Sin ningún día abierto no se puede agendar/)).toBeInTheDocument();
  });

  it("no deja guardar franjas que se pisan", async () => {
    const user = await openAvailability();

    await user.click(day(TUESDAY_15));
    await user.click(screen.getByRole("button", { name: "Agregar franja" }));
    await user.selectOptions(screen.getAllByLabelText("Desde")[1], "12");

    expect(screen.getByRole("alert")).toHaveTextContent(/se pisan/);
    expect(screen.getByRole("button", { name: "Guardar este día" })).toBeDisabled();
  });

  it("navega de mes hasta el último día que se puede abrir, y no más", async () => {
    const user = await openAvailability();
    expect(screen.getByRole("button", { name: "Mes anterior" })).toBeDisabled();

    for (let i = 0; i < 6; i += 1) await user.click(screen.getByRole("button", { name: "Mes siguiente" }));

    expect(screen.getByRole("heading", { name: "Junio 2027" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mes siguiente" })).toBeDisabled();
    expect(day("martes, 15 de junio de 2027: sin demos")).toBeEnabled();
    expect(day("miércoles, 16 de junio de 2027: sin demos")).toBeDisabled();
  });

  it("si la disponibilidad no carga, lo dice y deja reintentar", async () => {
    // La lista también la lee (para el aviso): mientras falle, falla en las dos pestañas.
    service.getDemoAvailabilityService.mockRejectedValue(new Error("boom"));
    const user = renderScreen();
    await screen.findByText("Ana Gómez");
    await user.click(screen.getByRole("tab", { name: "Disponibilidad" }));

    expect(await screen.findByText("No se pudo cargar la disponibilidad.")).toBeInTheDocument();
    service.getDemoAvailabilityService.mockResolvedValue(makeDemoAvailability([{ date: "2026-12-15", startHour: 10, endHour: 18 }]));
    await user.click(screen.getByRole("button", { name: /Reintentar/ }));

    expect(await screen.findByRole("heading", { name: "Diciembre 2026" })).toBeInTheDocument();
  });
});
