import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.setConfig({ testTimeout: 30_000 });

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const billing = vi.hoisted(() => ({ getSubscribersService: vi.fn() }));
vi.mock("@/modules/billing/services/billingService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/billing/services/billingService")>()),
  ...billing,
}));

import SubscribersPage from "@/app/(dashboard)/dashboard/subscribers/page";
import { makeSubscriber, makeUnpaidSubscriber } from "../../../helpers/billing";

const renderPage = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <SubscribersPage />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

const summary = () => within(screen.getByRole("group", { name: "Filtrar por estado del pago" }));
const bodyRows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const names = () => bodyRows().map((row) => within(row).getAllByRole("cell")[0].textContent ?? "");

const paid = makeSubscriber({ establishmentId: 1, establishmentName: "La Parrilla", ownerName: "Juan Pérez", ownerEmail: "juan@laparrilla.com" });
const late = makeSubscriber({ establishmentId: 2, establishmentName: "El Fogón", ownerName: "Luis Díaz", ownerEmail: "luis@fogon.com", state: "GRACE", planType: "BASIC", amountDue: 51111 });
const unpaid = makeUnpaidSubscriber({
  establishmentId: 3,
  establishmentName: "La Cantina",
  ownerName: "Ana Gómez",
  ownerEmail: "ana@cantina.com",
  amountDue: 135000,
  pendingClaim: true,
});
const left = makeUnpaidSubscriber({ establishmentId: 4, establishmentName: "El Molino", ownerName: "Rosa Paz", ownerEmail: "rosa@molino.com", lockedReason: "CANCELLED", amountDue: null, lastPayment: null });

beforeEach(() => {
  vi.clearAllMocks();
  billing.getSubscribersService.mockResolvedValue([paid, late, unpaid, left]);
});

describe("Suscripciones (superadmin)", () => {
  it("lista cada restaurante con su estado, primero a quien hay que atender", async () => {
    renderPage();

    await screen.findByText("La Cantina");

    // bloqueado por falta de pago, vencido, dado de baja y al final el que está al día
    expect(names().map((text) => text.split("Ana")[0].split("Luis")[0].split("Rosa")[0].split("Juan")[0])).toEqual(["La Cantina", "El Fogón", "El Molino", "La Parrilla"]);
    const cantina = within(bodyRows()[0]);
    expect(cantina.getByText("Bloqueado por falta de pago")).toBeInTheDocument();
    expect(cantina.getByText("Comprobante por revisar")).toBeInTheDocument();
    // columnas: restaurante, plan, estado, próximo pago, A COBRAR, último pago
    expect(bodyRows()[0].querySelectorAll("td")[4].textContent).toMatch(/135\.000/);
  });

  it("lo que no se debe ni se pagó se ve como «—» y «Sin pagos», nunca como 0", async () => {
    renderPage();

    await screen.findByText("El Molino");
    const molino = within(bodyRows().find((row) => within(row).queryByText("El Molino")) as HTMLElement);

    expect(molino.getByText("Dado de baja")).toBeInTheDocument();
    expect(molino.getByText("Sin pagos")).toBeInTheDocument();
    expect(molino.queryByText(/\$\s?0/)).not.toBeInTheDocument();
  });

  it("el resumen cuenta cada lugar y filtra la tabla al tocarlo; tocarlo de nuevo muestra todo", async () => {
    const user = renderPage();
    await screen.findByText("La Cantina");

    expect(summary().getByRole("button", { name: /Pago vencido\s*1/ })).toBeInTheDocument();
    expect(summary().getByRole("button", { name: /Al día\s*1/ })).toBeInTheDocument();
    expect(summary().getByRole("button", { name: /Dado de baja\s*1/ })).toBeInTheDocument();

    await user.click(summary().getByRole("button", { name: /Pago vencido/ }));

    expect(summary().getByRole("button", { name: /Pago vencido/ })).toHaveAttribute("aria-pressed", "true");
    expect(bodyRows()).toHaveLength(1);
    expect(screen.getByText("1 de 4 restaurantes")).toBeInTheDocument();
    // lo que dice el resumen no cambia con el filtro
    expect(summary().getByRole("button", { name: /Al día\s*1/ })).toBeInTheDocument();

    await user.click(summary().getByRole("button", { name: /Pago vencido/ }));

    expect(bodyRows()).toHaveLength(4);
  });

  describe("restaurants on the Free plan", () => {
    const onFree = makeSubscriber({
      establishmentId: 5,
      establishmentName: "Café Free",
      ownerName: "Eva Soto",
      ownerEmail: "eva@cafe.com",
      source: "FREE_PLAN",
      planType: "FREE",
      coveredUntil: null,
      paymentMode: "NONE",
      nextPaymentAt: null,
      amountDue: null,
      lastPayment: null,
    });

    it("counts them in their own 'Plan Free' card, not under 'Al día', and the card filters the table", async () => {
      billing.getSubscribersService.mockResolvedValue([paid, onFree]);
      const user = renderPage();
      await screen.findByText("Café Free");

      expect(summary().getByRole("button", { name: /Al día\s*1/ })).toBeInTheDocument();
      expect(summary().getByRole("button", { name: /Plan Free\s*1/ })).toBeInTheDocument();
      const row = within(bodyRows().find((candidate) => within(candidate).queryByText("Café Free")) as HTMLElement);
      expect(row.getByText("Plan Free")).toBeInTheDocument();
      expect(row.queryByText("Al día")).not.toBeInTheDocument();
      // The plan column says Free, not a raw enum.
      expect(row.getByText("Free")).toBeInTheDocument();

      await user.click(summary().getByRole("button", { name: /Plan Free/ }));

      expect(bodyRows()).toHaveLength(1);
      expect(screen.getByText("1 de 2 restaurantes")).toBeInTheDocument();
    });

    it("the plan filter offers Free (and Light) and finds them", async () => {
      billing.getSubscribersService.mockResolvedValue([paid, onFree]);
      const user = renderPage();
      await screen.findByText("Café Free");

      await user.click(screen.getByRole("combobox", { name: "Plan" }));
      expect((await screen.findAllByRole("option")).map((option) => option.textContent)).toEqual([
        "Todos los planes",
        "Free",
        "Light",
        "Basic",
        "Pro",
        "Enterprise",
      ]);
      await user.click(screen.getByRole("option", { name: "Free" }));

      await waitFor(() => expect(bodyRows()).toHaveLength(1));
      expect(screen.getByText("Café Free")).toBeInTheDocument();
      expect(screen.getByText("1 de 2 restaurantes")).toBeInTheDocument();
    });

    it("the standing filter offers 'Plan Free' too", async () => {
      billing.getSubscribersService.mockResolvedValue([paid, onFree]);
      const user = renderPage();
      await screen.findByText("Café Free");

      await user.click(screen.getByRole("combobox", { name: "Estado del pago" }));
      expect((await screen.findAllByRole("option")).map((option) => option.textContent)).toContain("Plan Free");
    });
  });

  it("busca por restaurante, dueño o email", async () => {
    const user = renderPage();
    await screen.findByText("La Cantina");

    await user.type(screen.getByPlaceholderText("Buscar por restaurante, dueño o email"), "gomez");

    expect(bodyRows()).toHaveLength(1);
    expect(screen.getByText("La Cantina")).toBeInTheDocument();
  });

  it("filtra los que tienen un comprobante por revisar", async () => {
    const user = renderPage();
    await screen.findByText("La Cantina");

    await user.click(screen.getByRole("button", { name: "Con comprobante por revisar" }));

    expect(bodyRows()).toHaveLength(1);
    expect(screen.getByText("La Cantina")).toBeInTheDocument();
  });

  it("dice cuándo ningún restaurante coincide y «Limpiar» vuelve a mostrar todos", async () => {
    const user = renderPage();
    await screen.findByText("La Cantina");

    await user.type(screen.getByPlaceholderText("Buscar por restaurante, dueño o email"), "zzzz");

    expect(await screen.findByText("Sin coincidencias")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Limpiar/ }));

    expect(bodyRows()).toHaveLength(4);
  });

  it("al tocar un restaurante abre su detalle en la pestaña de suscripción", async () => {
    const user = renderPage();
    await screen.findByText("La Cantina");

    await user.click(within(bodyRows()[0]).getByText("La Cantina"));

    expect(router.push).toHaveBeenCalledWith("/dashboard/establishments/3?tab=suscripcion");
  });

  it("se abre con el teclado: Enter sobre la fila", async () => {
    const user = renderPage();
    await screen.findByText("La Cantina");

    bodyRows()[1].focus();
    await user.keyboard("{Enter}");

    expect(router.push).toHaveBeenCalledWith("/dashboard/establishments/2?tab=suscripcion");
  });

  it("pagina de a 20: la primera página tiene 20 filas y la siguiente el resto", async () => {
    billing.getSubscribersService.mockResolvedValue(
      Array.from({ length: 25 }, (_, i) => makeSubscriber({ establishmentId: i + 1, establishmentName: `Local ${String(i + 1).padStart(2, "0")}`, nextPaymentAt: `2027-01-${String((i % 28) + 1).padStart(2, "0")}T00:00:00.000Z` }))
    );
    const user = renderPage();
    expect(await screen.findByText("Página 1 de 2")).toBeInTheDocument();

    expect(bodyRows()).toHaveLength(20);

    await user.click(screen.getByRole("button", { name: "Siguiente" }));

    expect(bodyRows()).toHaveLength(5);
    expect(screen.getByText("Página 2 de 2")).toBeInTheDocument();
  });

  it("un filtro vuelve a la primera página", async () => {
    billing.getSubscribersService.mockResolvedValue(
      Array.from({ length: 25 }, (_, i) => makeSubscriber({ establishmentId: i + 1, establishmentName: `Local ${String(i + 1).padStart(2, "0")}` }))
    );
    const user = renderPage();
    await screen.findByText("Página 1 de 2");
    await user.click(screen.getByRole("button", { name: "Siguiente" }));

    await user.type(screen.getByPlaceholderText("Buscar por restaurante, dueño o email"), "Local 0");

    expect(screen.queryByText(/Página 2/)).not.toBeInTheDocument();
    expect(bodyRows()).toHaveLength(9);
  });

  it("sin restaurantes lo dice", async () => {
    billing.getSubscribersService.mockResolvedValue([]);
    renderPage();

    expect(await screen.findByText("Sin restaurantes")).toBeInTheDocument();
  });

  it("si no se puede leer, lo dice y deja reintentar", async () => {
    billing.getSubscribersService.mockRejectedValueOnce(new Error("network"));
    const user = renderPage();

    expect(await screen.findByText("No se pudo cargar el estado de las suscripciones.")).toBeInTheDocument();
    billing.getSubscribersService.mockResolvedValue([paid]);
    await user.click(screen.getByRole("button", { name: /Reintentar/ }));

    await waitFor(() => expect(screen.getByText("La Parrilla")).toBeInTheDocument());
  });

  it("«Actualizar» vuelve a leer la lista", async () => {
    const user = renderPage();
    await screen.findByText("La Cantina");
    billing.getSubscribersService.mockClear();

    await user.click(screen.getByRole("button", { name: /Actualizar/ }));

    await waitFor(() => expect(billing.getSubscribersService).toHaveBeenCalledTimes(1));
  });
});
