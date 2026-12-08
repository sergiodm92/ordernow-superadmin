import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AxiosError } from "axios";

// Con los diálogos de Radix en jsdom, en frío o con la máquina cargada, 1 s de espera se queda corto.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const service = vi.hoisted(() => ({
  assignPlanService: vi.fn(),
  getUsersSubscriptionsService: vi.fn(),
}));
vi.mock("@/modules/admin/services/subscriptionService", () => service);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { ChangePlanDialog } from "@/modules/admin/components/users/ChangePlanDialog";
import type { IUser } from "@/modules/auth/types/user";
import { makePlan } from "../../../../helpers/plans";
import { makeSubscription } from "../../../../helpers/subscriptions";

const user = { id: "user-1", firstName: "Ana", lastName: "García", email: "ana@example.com", roles: [], createdAt: "" } as IUser;

const free = makePlan({ id: 1, planType: "FREE", displayName: "Free", maxTables: 5, deliveryEnabled: false });
const pro = makePlan({ id: 3, planType: "PRO", displayName: "Pro", maxTables: 100 });
const enterprise = makePlan({ id: 4, planType: "ENTERPRISE", displayName: "Enterprise", maxTables: -1 });
const plans = [free, pro, enterprise];

const renderDialog = (subscription = makeSubscription({ plan: free })) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ChangePlanDialog user={user} plans={plans} subscription={subscription} />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

const open = (ui: ReturnType<typeof userEvent.setup>) => ui.click(screen.getByRole("button", { name: /Cambiar plan de Ana García/ }));
const submitButton = () => screen.getByRole("button", { name: "Asignar plan" });
const selector = () => screen.getByLabelText("Nuevo plan") as HTMLSelectElement;

beforeEach(() => {
  vi.clearAllMocks();
  service.assignPlanService.mockResolvedValue(makeSubscription());
});

describe("ChangePlanDialog", () => {
  it("muestra el plan actual y los límites del plan elegido, y no deja asignar el mismo plan", async () => {
    const ui = renderDialog();
    await open(ui);

    expect(screen.getByText("Free", { selector: "span.font-medium" })).toBeInTheDocument();
    expect(selector().value).toBe("FREE");
    expect(screen.getByText(/Mesas: 5/)).toBeInTheDocument();
    expect(screen.getByText(/Delivery: no/)).toBeInTheDocument();
    expect(submitButton()).toBeDisabled();
  });

  it("asigna el plan elegido al usuario de la fila, avisa y cierra el diálogo", async () => {
    const ui = renderDialog();
    await open(ui);

    await ui.selectOptions(selector(), "PRO");
    expect(screen.getByText(/Mesas: 100/)).toBeInTheDocument();
    await ui.click(submitButton());

    await waitFor(() => expect(service.assignPlanService).toHaveBeenCalledWith("user-1", "PRO"));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Plan Pro asignado a Ana García"));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("muestra los límites ilimitados como Ilimitado, no como -1", async () => {
    const ui = renderDialog();
    await open(ui);

    await ui.selectOptions(selector(), "ENTERPRISE");

    expect(screen.getByText(/Mesas: Ilimitado/)).toBeInTheDocument();
  });

  it.each([
    ["STRIPE", "Stripe"],
    ["MERCADO_PAGO", "Mercado Pago"],
  ] as const)(
    "si %s puede seguir cobrando avisa, y no deja asignar nada (el backend respondería 409)",
    async (paymentProvider, label) => {
      const ui = renderDialog(makeSubscription({ plan: pro, paymentProvider, status: "ACTIVE" }));
      await open(ui);

      expect(screen.getByRole("alert")).toHaveTextContent(`cobra ${label}`);
      expect(selector()).toBeDisabled();
      expect(submitButton()).toBeDisabled();
      expect(service.assignPlanService).not.toHaveBeenCalled();
    }
  );

  it("una suscripción CANCELED de un proveedor sí se puede reemplazar", async () => {
    const ui = renderDialog(makeSubscription({ plan: pro, paymentProvider: "MERCADO_PAGO", status: "CANCELED" }));
    await open(ui);

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByText(/Cancelado/)).toBeInTheDocument();
    await ui.selectOptions(selector(), "FREE");
    await ui.click(submitButton());

    await waitFor(() => expect(service.assignPlanService).toHaveBeenCalledWith("user-1", "FREE"));
  });

  it("un usuario sin suscripción guardada parte de FREE", async () => {
    const ui = renderDialog(undefined as never);
    await open(ui);

    expect(selector().value).toBe("FREE");
    await ui.selectOptions(selector(), "PRO");
    await ui.click(submitButton());

    await waitFor(() => expect(service.assignPlanService).toHaveBeenCalledWith("user-1", "PRO"));
  });

  // El mensaje del backend (en español) ya lo muestra el interceptor de axios con un toast: si el
  // diálogo mostrara otro, el admin vería el mismo aviso dos veces.
  it("si el backend rechaza, deja el diálogo abierto y no duplica el aviso del interceptor", async () => {
    const message = "El usuario tiene una suscripción que cobra Stripe. Tiene que cancelarla él mismo antes de poder asignarle un plan a mano.";
    service.assignPlanService.mockRejectedValue(
      new AxiosError("Request failed", "ERR_BAD_REQUEST", undefined, undefined, {
        status: 409,
        statusText: "Conflict",
        headers: {},
        config: {} as never,
        data: { code: "SUBSCRIPTION_BILLED_BY_PROVIDER", message },
      })
    );
    const ui = renderDialog();
    await open(ui);

    await ui.selectOptions(selector(), "PRO");
    await ui.click(submitButton());

    await waitFor(() => expect(service.assignPlanService).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(submitButton()).toBeEnabled());
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("si falla sin respuesta (sin red) tampoco duplica el aviso, y se puede reintentar", async () => {
    service.assignPlanService.mockRejectedValueOnce(new Error("network"));
    const ui = renderDialog();
    await open(ui);

    await ui.selectOptions(selector(), "PRO");
    await ui.click(submitButton());

    await waitFor(() => expect(service.assignPlanService).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(submitButton()).toBeEnabled());
    expect(toast.error).not.toHaveBeenCalled();

    await ui.click(submitButton());
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Plan Pro asignado a Ana García"));
  });

  it("al cerrar y volver a abrir, el selector vuelve al plan que el usuario tiene", async () => {
    const ui = renderDialog();
    await open(ui);
    await ui.selectOptions(selector(), "PRO");

    await ui.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await open(ui);

    expect(selector().value).toBe("FREE");
  });

  describe("qué hace con la facturación de sus restaurantes", () => {
    it("desde FREE (o sin plan) cubre un mes desde ahora, con 5 días de gracia después", async () => {
      const ui = renderDialog();
      await open(ui);
      await ui.selectOptions(selector(), "PRO");

      expect(screen.getByText(/rige para todos los restaurantes del dueño/)).toBeInTheDocument();
      expect(screen.getByText("Cubre un mes desde ahora; después hay 5 días de gracia y los restaurantes que nada más cubra quedan bloqueados.")).toBeInTheDocument();
      expect(screen.queryByText(/dura hasta que lo cambies/)).not.toBeInTheDocument();
    });

    it("cambiar de nivel un plan ya asignado conserva el mes en curso y no desbloquea: dice cómo desbloquear", async () => {
      const ui = renderDialog(makeSubscription({ plan: pro, paymentProvider: null, status: "ACTIVE" }));
      await open(ui);
      await ui.selectOptions(selector(), "ENTERPRISE");

      expect(screen.getByText(/Ya tiene un plan asignado: cambiarlo conserva el mes en curso, no suma días ni desbloquea restaurantes/)).toBeInTheDocument();
      expect(screen.getByText(/registra un pago, da meses gratis o confirma un comprobante/)).toBeInTheDocument();
      expect(screen.queryByText(/Cubre un mes desde ahora/)).not.toBeInTheDocument();
    });

    it("desde un plan de un proveedor ya cancelado empieza un mes nuevo", async () => {
      const ui = renderDialog(makeSubscription({ plan: pro, paymentProvider: "MERCADO_PAGO", status: "CANCELED" }));
      await open(ui);
      await ui.selectOptions(selector(), "ENTERPRISE");

      expect(screen.getByText(/Cubre un mes desde ahora/)).toBeInTheDocument();
    });

    it("Free no cubre a ningún restaurante", async () => {
      const ui = renderDialog(makeSubscription({ plan: pro, paymentProvider: null, status: "ACTIVE" }));
      await open(ui);
      await ui.selectOptions(selector(), "FREE");

      expect(screen.getByText(/Free no cubre a ningún restaurante/)).toBeInTheDocument();
      // Locked, or on the Free plan where the server has it on: it must not say they are always locked.
      expect(screen.getByText(/quedan bloqueados o, si el servidor tiene activado el plan Free, pasan a ese plan\./)).toBeInTheDocument();
    });
  });
});
