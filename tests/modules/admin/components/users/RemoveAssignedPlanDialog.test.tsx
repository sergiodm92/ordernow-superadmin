import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// With the Radix dialogs in jsdom, cold or on a loaded machine, 1 s is too short.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const service = vi.hoisted(() => ({
  removeAssignedPlanService: vi.fn(),
  getUsersSubscriptionsService: vi.fn(),
}));
vi.mock("@/modules/admin/services/subscriptionService", () => service);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { RemoveAssignedPlanDialog } from "@/modules/admin/components/users/RemoveAssignedPlanDialog";
import { BILLING_QUERY_KEY } from "@/modules/billing/hooks/useBilling";
import type { SubscriptionSummary } from "@/modules/admin/types/subscription";
import { formatDate } from "@/modules/admin/utils/establishmentDetail";
import { makeCodedAxiosError } from "../../../../helpers/rbac";
import { daysFromNow } from "../../../../helpers/subscriptions";

// A plan assigned to the owner by hand that still covers: the backend sends the end (month plus grace) and it is ahead.
const COVERED_UNTIL = daysFromNow(10);
const assigned: SubscriptionSummary = {
  plan: { planType: "PRO", displayName: "Pro" },
  status: "ACTIVE",
  paymentProvider: null,
  assignedPlanCoveredUntil: COVERED_UNTIL,
};

// null = no stored subscription (the implicit FREE plan): `undefined` would take the default.
const renderDialog = (subscription: SubscriptionSummary | null = assigned, variant?: "icon" | "button") => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const view = render(
    <QueryClientProvider client={client}>
      <RemoveAssignedPlanDialog userId="user-1" name="Ana García" subscription={subscription ?? undefined} variant={variant} />
    </QueryClientProvider>
  );
  return { ui: userEvent.setup(), invalidate, view };
};

const trigger = () => screen.getByRole("button", { name: "Quitar el plan asignado a Ana García" });
const confirm = () => screen.getByRole("button", { name: "Quitar plan" });

beforeEach(() => {
  vi.clearAllMocks();
  service.removeAssignedPlanService.mockResolvedValue({});
});

describe("RemoveAssignedPlanDialog: cuándo se ofrece", () => {
  it("se ofrece para un plan asignado al dueño que sigue vigente (su fin está por delante)", () => {
    renderDialog();

    expect(trigger()).toBeInTheDocument();
  });

  it("también para uno CANCELED que todavía cubre hasta fin de mes: el backend acepta FREE sobre él", () => {
    renderDialog({ ...assigned, status: "CANCELED" });

    expect(trigger()).toBeInTheDocument();
  });

  it("en una tarjeta es un botón con texto, no un ícono", () => {
    renderDialog(assigned, "button");

    expect(screen.getByRole("button", { name: "Quitar plan asignado" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Quitar el plan asignado a/ })).not.toBeInTheDocument();
  });

  it.each<[string, SubscriptionSummary | null]>([
    ["sin suscripción guardada (la FREE implícita)", null],
    ["un plan FREE (el backend manda null)", { plan: { planType: "FREE", displayName: "Free" }, status: "ACTIVE", paymentProvider: null, assignedPlanCoveredUntil: null }],
    ["un plan cobrado por Stripe (null: el backend respondería 409)", { ...assigned, paymentProvider: "STRIPE", assignedPlanCoveredUntil: null }],
    ["un plan cobrado por Mercado Pago (null)", { ...assigned, paymentProvider: "MERCADO_PAGO", assignedPlanCoveredUntil: null }],
    ["un plan ACTIVE vencido: la suscripción sigue diciendo ACTIVE pero ya no cubre nada", { ...assigned, assignedPlanCoveredUntil: daysFromNow(-3) }],
    ["un plan CANCELED vencido", { ...assigned, status: "CANCELED", assignedPlanCoveredUntil: daysFromNow(-3) }],
    ["otro estado (null)", { ...assigned, status: "PAST_DUE", assignedPlanCoveredUntil: null }],
    ["un backend que no manda assignedPlanCoveredUntil", { plan: assigned.plan, status: "ACTIVE", paymentProvider: null }],
  ])("no se ofrece para %s", (_case, subscription) => {
    const { view } = renderDialog(subscription);

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(view.container).toBeEmptyDOMElement();
  });
});

describe("RemoveAssignedPlanDialog: confirmar", () => {
  it("dice qué hace: quita el plan que cubre a todos los establecimientos hasta una fecha, cada uno conserva lo suyo y dónde dar uno a un establecimiento", async () => {
    const { ui } = renderDialog();
    await ui.click(trigger());

    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Quitar plan asignado");
    expect(dialog).toHaveTextContent(
      `Se quita el plan Pro que se le asignó a Ana García. Ese plan cubre a todos sus establecimientos hasta el ${formatDate(COVERED_UNTIL)}.`
    );
    expect(dialog).toHaveTextContent("Cada establecimiento conserva solo lo que tiene por sí mismo (sus meses gratis o sus pagos)");
    expect(dialog).toHaveTextContent("El que no tenga ninguno queda sin plan");
    expect(dialog).toHaveTextContent("usa Bonificaciones o la pestaña Suscripción de ese establecimiento");
    expect(service.removeAssignedPlanService).not.toHaveBeenCalled();
  });

  it("confirmar quita el plan del usuario de la fila, avisa, cierra y refresca las listas", async () => {
    const { ui, invalidate } = renderDialog();
    await ui.click(trigger());
    await ui.click(await screen.findByRole("button", { name: "Quitar plan" }));

    await waitFor(() => expect(service.removeAssignedPlanService).toHaveBeenCalledWith("user-1"));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Se quitó el plan asignado a Ana García"));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["admin-user-subscriptions"] });
    // What each establishment is entitled to changed too
    expect(invalidate).toHaveBeenCalledWith({ queryKey: [BILLING_QUERY_KEY] });
  });

  it("Cancelar cierra sin tocar nada", async () => {
    const { ui } = renderDialog();
    await ui.click(trigger());
    await ui.click(await screen.findByRole("button", { name: "Cancelar" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(service.removeAssignedPlanService).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  // The whole service is mocked here, so this proves what the dialog does with a coded 409 it does not word (no inline
  // message, no toast of its own: the backend text is Spanish and the interceptor shows it). Which failures the
  // interceptor skips is proven in subscriptionService.test.ts.
  it("ante un 409 SUBSCRIPTION_BILLED_BY_PROVIDER deja el diálogo abierto, sin mensaje propio ni toast propio", async () => {
    service.removeAssignedPlanService.mockRejectedValue(
      makeCodedAxiosError(409, "SUBSCRIPTION_BILLED_BY_PROVIDER", "El usuario tiene una suscripción que cobra STRIPE.", { paymentProvider: "STRIPE" })
    );
    const { ui } = renderDialog();
    await ui.click(trigger());
    await ui.click(await screen.findByRole("button", { name: "Quitar plan" }));

    await waitFor(() => expect(service.removeAssignedPlanService).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(confirm()).toBeEnabled());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });

  it("ante el 409 PLAN_ASSIGNMENT_IS_PER_RESTAURANT muestra el mensaje en español dentro del diálogo, sin toast propio, y se puede reintentar", async () => {
    service.removeAssignedPlanService.mockRejectedValueOnce(
      makeCodedAxiosError(409, "PLAN_ASSIGNMENT_IS_PER_RESTAURANT", "A plan is given to one restaurant", { planType: "PRO" })
    );
    const { ui } = renderDialog();
    await ui.click(trigger());
    await ui.click(await screen.findByRole("button", { name: "Quitar plan" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Un plan se da a un restaurante, no al dueño");
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();

    await ui.click(confirm());
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Se quitó el plan asignado a Ana García"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("si falla sin respuesta (sin red) deja el diálogo abierto, sin mensaje ni toast propios, y se puede reintentar", async () => {
    service.removeAssignedPlanService.mockRejectedValueOnce(new Error("network"));
    const { ui } = renderDialog();
    await ui.click(trigger());
    await ui.click(await screen.findByRole("button", { name: "Quitar plan" }));

    await waitFor(() => expect(service.removeAssignedPlanService).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(confirm()).toBeEnabled());
    expect(toast.error).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await ui.click(confirm());
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Se quitó el plan asignado a Ana García"));
  });
});
