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
  service.getDemoAvailabilityService.mockResolvedValue(makeDemoAvailability([{ weekday: 2, startHour: 10, endHour: 18 }]));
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
  const openAvailability = async () => {
    const user = renderScreen();
    await screen.findByText("Ana Gómez");
    await user.click(screen.getByRole("tab", { name: "Disponibilidad" }));
    await screen.findByRole("button", { name: "Guardar disponibilidad" });
    return user;
  };

  it("muestra las franjas guardadas por día y deja Guardar apagado hasta que algo cambie", async () => {
    await openAvailability();

    expect(screen.getByLabelText("Martes: desde")).toHaveValue("10");
    expect(screen.getByLabelText("Martes: hasta")).toHaveValue("18");
    expect(screen.getByText("8 demos")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Guardar disponibilidad" })).toBeDisabled();
  });

  it("agrega una franja a un día, la cambia y guarda TODAS las franjas", async () => {
    service.setDemoAvailabilityService.mockResolvedValue(
      makeDemoAvailability([
        { weekday: 1, startHour: 9, endHour: 13 },
        { weekday: 2, startHour: 10, endHour: 18 },
      ])
    );
    const user = await openAvailability();

    const lunes = screen.getAllByRole("button", { name: "Agregar franja" })[0];
    await user.click(lunes);
    expect(screen.getByLabelText("Lunes: desde")).toHaveValue("9");
    expect(screen.getByLabelText("Lunes: hasta")).toHaveValue("13");
    await user.click(screen.getByRole("button", { name: "Guardar disponibilidad" }));

    await waitFor(() =>
      expect(service.setDemoAvailabilityService).toHaveBeenCalledWith([
        { weekday: 1, startHour: 9, endHour: 13 },
        { weekday: 2, startHour: 10, endHour: 18 },
      ])
    );
    expect(toast.success).toHaveBeenCalledWith("Disponibilidad guardada");
    await waitFor(() => expect(screen.getByRole("button", { name: "Guardar disponibilidad" })).toBeDisabled());
  });

  it("quitar la última franja deja el calendario cerrado, con el aviso", async () => {
    service.setDemoAvailabilityService.mockResolvedValue(makeDemoAvailability([]));
    const user = await openAvailability();

    await user.click(screen.getByRole("button", { name: "Martes: quitar la franja de 10:00 a 18:00" }));

    expect(screen.getByText(/Sin ninguna franja no se puede agendar/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Guardar disponibilidad" }));
    await waitFor(() => expect(service.setDemoAvailabilityService).toHaveBeenCalledWith([]));
  });

  it("no deja guardar franjas que se pisan y dice en qué día", async () => {
    const user = await openAvailability();

    await user.click(screen.getAllByRole("button", { name: "Agregar franja" })[1]);
    await user.selectOptions(screen.getAllByLabelText("Martes: desde")[1], "12");

    expect(screen.getByRole("alert")).toHaveTextContent(/se pisan/);
    expect(screen.getByRole("button", { name: "Guardar disponibilidad" })).toBeDisabled();
  });

  it("si la disponibilidad no carga, lo dice y deja reintentar", async () => {
    // La lista también la lee (para el aviso): mientras falle, falla en las dos pestañas.
    service.getDemoAvailabilityService.mockRejectedValue(new Error("boom"));
    const user = renderScreen();
    await screen.findByText("Ana Gómez");
    await user.click(screen.getByRole("tab", { name: "Disponibilidad" }));

    expect(await screen.findByText("No se pudo cargar la disponibilidad.")).toBeInTheDocument();
    service.getDemoAvailabilityService.mockResolvedValue(makeDemoAvailability([{ weekday: 2, startHour: 10, endHour: 18 }]));
    await user.click(screen.getByRole("button", { name: /Reintentar/ }));

    expect(await screen.findByLabelText("Martes: desde")).toHaveValue("10");
  });
});
