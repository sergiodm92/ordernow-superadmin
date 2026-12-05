import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Con los diálogos de Radix en jsdom, en frío o con la máquina cargada, 1 s de espera se queda corto.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const billing = vi.hoisted(() => ({
  createGrantsService: vi.fn(),
  getEstablishmentBillingService: vi.fn(),
  BILLING_PAGE_SIZE: 20,
  RECEIPT_UPLOAD_TIMEOUT_MS: 60_000,
}));
vi.mock("@/modules/billing/services/billingService", () => billing);

const establishments = vi.hoisted(() => ({ getEstablishmentsOverviewService: vi.fn() }));
vi.mock("@/modules/admin/services/establishmentService", () => establishments);

const users = vi.hoisted(() => ({ getUsersPageService: vi.fn(), getUserByIdService: vi.fn() }));
vi.mock("@/modules/admin/services/userService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/admin/services/userService")>()),
  ...users,
}));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { CreateGrantDialog } from "@/modules/billing/components/CreateGrantDialog";
import { makeCodedAxiosError } from "../../helpers/rbac";
import { makeBilling, makeGrant } from "../../helpers/billing";
import { makeOverview, makeOverviewOwner } from "../../helpers/establishments";
import { makeAdminUser } from "../../helpers/users";

const ana = makeAdminUser({ id: "owner-ana", firstName: "Ana", lastName: "García", email: "ana@example.com" });
const onOpenChange = vi.fn();

const renderDialog = (props: Partial<React.ComponentProps<typeof CreateGrantDialog>> = {}) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <CreateGrantDialog open onOpenChange={onOpenChange} initialEstablishmentIds={[12]} {...props} />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

const submit = () => screen.getByRole("button", { name: "Crear bonificación" });
const reasonField = () => screen.getByLabelText("Motivo") as HTMLTextAreaElement;
const lastBody = () => billing.createGrantsService.mock.calls.at(-1)?.[0];
// The chip says "Restaurante #12" until the overview loads: wait for the name.
const waitForChip = async (name = "La Parrilla · La Plata") => {
  await screen.findByText(name);
  return screen.getByRole("list", { name: "Restaurantes elegidos" });
};

beforeEach(() => {
  vi.clearAllMocks();
  billing.createGrantsService.mockResolvedValue([makeGrant()]);
  billing.getEstablishmentBillingService.mockImplementation(async (id: number) =>
    makeBilling({ establishmentId: id, establishmentName: `Restaurante ${id}` })
  );
  establishments.getEstablishmentsOverviewService.mockResolvedValue([
    makeOverview({ id: 12, name: "La Parrilla" }),
    makeOverview({ id: 15, name: "La Pizzería", owner: makeOverviewOwner({ id: "owner-ana", email: "ana@example.com" }) }),
    makeOverview({ id: 16, name: "La Cantina", owner: makeOverviewOwner({ id: "owner-ana", email: "ana@example.com" }) }),
  ]);
  users.getUsersPageService.mockResolvedValue({ data: [ana], total: 1, page: 1, size: 20 });
});

describe("CreateGrantDialog: restaurantes con la suscripción cancelada", () => {
  const cancelled = (id: number) =>
    makeBilling({
      establishmentId: id,
      cancellation: { requestedAt: "2026-12-05T15:30:00.000Z", endsAt: "2027-01-04T15:00:00.000Z" },
    });

  it("avisa que una bonificación que cubra después del día en que termina anula la cancelación", async () => {
    billing.getEstablishmentBillingService.mockImplementation(async (id: number) => cancelled(id));
    renderDialog();

    expect(
      await screen.findByText(
        "Este local tiene una suscripción cancelada que termina el 4 de enero de 2027. Si registrás un pago o una bonificación que cubra después de esa fecha, la cancelación se anula."
      )
    ).toBeInTheDocument();
    expect(billing.getEstablishmentBillingService).toHaveBeenCalledWith(12);
  });

  it("con varios restaurantes nombra los que tienen una cancelación pendiente", async () => {
    billing.getEstablishmentBillingService.mockImplementation(async (id: number) =>
      id === 15 ? cancelled(id) : makeBilling({ establishmentId: id })
    );
    renderDialog({ initialEstablishmentIds: [12, 15] });

    expect(await screen.findByText(/La Pizzería.* tiene una suscripción cancelada que termina el 4 de enero de 2027\./)).toBeInTheDocument();
    expect(screen.queryByText(/La Parrilla.* tiene una suscripción cancelada/)).not.toBeInTheDocument();
  });

  it("no dice nada cuando ningún restaurante elegido tiene una", async () => {
    renderDialog();
    await waitForChip();

    expect(screen.queryByText(/suscripción cancelada/)).not.toBeInTheDocument();
  });
});

describe("CreateGrantDialog: meses gratis", () => {
  it("con el restaurante ya elegido, manda un cuerpo de meses gratis sin los campos del otro tipo", async () => {
    const ui = renderDialog();
    expect(await waitForChip()).toHaveTextContent("La Parrilla · La Plata");

    await ui.selectOptions(screen.getByLabelText("Plan que se regala"), "PRO");
    await ui.type(reasonField(), "  Socio de lanzamiento  ");
    await ui.click(submit());

    await waitFor(() => expect(billing.createGrantsService).toHaveBeenCalledTimes(1));
    expect(lastBody()).toEqual({
      establishmentIds: [12],
      type: "FREE_PERIOD",
      planType: "PRO",
      reason: "Socio de lanzamiento",
      months: 3,
    });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Bonificación creada"));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("sin plan, sin motivo y sin restaurante no manda nada y marca cada campo", async () => {
    const ui = renderDialog({ initialEstablishmentIds: [] });

    await ui.click(submit());

    expect(await screen.findByText("Elige al menos un restaurante.")).toBeInTheDocument();
    expect(screen.getByText("Elige el plan que se regala.")).toBeInTheDocument();
    expect(screen.getByText("El motivo es obligatorio.")).toBeInTheDocument();
    expect(billing.createGrantsService).not.toHaveBeenCalled();
  });

  it("el motivo avisa que el administrador del local lo ve", async () => {
    renderDialog();
    expect(screen.getByText(/El administrador del local ve este motivo/)).toBeInTheDocument();
  });

  it("por fecha, manda endsAt (fin del día elegido, excluido) y nunca months", async () => {
    const ui = renderDialog();
    await waitForChip();
    await ui.selectOptions(screen.getByLabelText("Plan que se regala"), "BASIC");
    await ui.selectOptions(screen.getByLabelText("Dura"), "date");
    expect(screen.queryByLabelText("Meses")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Último día que vale"), { target: { value: "2099-01-31" } });
    await ui.type(reasonField(), "Prueba hasta enero");

    await ui.click(submit());

    await waitFor(() => expect(billing.createGrantsService).toHaveBeenCalled());
    const body = lastBody();
    expect(body).not.toHaveProperty("months");
    expect(new Date(body.endsAt).getTime()).toBeGreaterThan(Date.parse("2099-01-31T00:00:00Z"));
    expect(new Date(body.endsAt).getTime()).toBeLessThanOrEqual(Date.parse("2099-02-02T00:00:00Z"));
  });

  it("una fecha de fin pasada se rechaza", async () => {
    const ui = renderDialog();
    await waitForChip();
    await ui.selectOptions(screen.getByLabelText("Plan que se regala"), "BASIC");
    await ui.selectOptions(screen.getByLabelText("Dura"), "date");
    fireEvent.change(screen.getByLabelText("Último día que vale"), { target: { value: "2020-01-31" } });
    await ui.type(reasonField(), "Vieja");

    await ui.click(submit());

    expect(await screen.findByText("La bonificación tiene que terminar en el futuro.")).toBeInTheDocument();
    expect(billing.createGrantsService).not.toHaveBeenCalled();
  });

  it("una fecha de inicio futura va como instante y deja la bonificación programada", async () => {
    const ui = renderDialog();
    await waitForChip();
    await ui.selectOptions(screen.getByLabelText("Plan que se regala"), "PRO");
    fireEvent.change(screen.getByLabelText("Empieza el (opcional)"), { target: { value: "2099-06-01" } });
    expect(screen.getByText(/Una fecha futura la deja programada/)).toBeInTheDocument();
    await ui.type(reasonField(), "Programada");

    await ui.click(submit());

    await waitFor(() => expect(billing.createGrantsService).toHaveBeenCalled());
    expect(lastBody().startsAt).toMatch(/^2099-0[56]-\d\dT.*Z$/);
  });
});

describe("CreateGrantDialog: inicio pasado por meses", () => {
  it("un inicio tan viejo que la bonificación ya habría terminado se rechaza en español y no se manda", async () => {
    const ui = renderDialog();
    await waitForChip();
    await ui.selectOptions(screen.getByLabelText("Plan que se regala"), "PRO");
    fireEvent.change(screen.getByLabelText("Empieza el (opcional)"), { target: { value: "2020-01-01" } });
    await ui.type(reasonField(), "Retroactiva");

    await ui.click(submit());

    expect(await screen.findByText(/ya habría terminado/)).toBeInTheDocument();
    expect(billing.createGrantsService).not.toHaveBeenCalled();
  });

  it("al corregir el inicio, el error desaparece y se manda", async () => {
    const ui = renderDialog();
    await waitForChip();
    await ui.selectOptions(screen.getByLabelText("Plan que se regala"), "PRO");
    fireEvent.change(screen.getByLabelText("Empieza el (opcional)"), { target: { value: "2020-01-01" } });
    await ui.type(reasonField(), "Retroactiva");
    await ui.click(submit());
    await screen.findByText(/ya habría terminado/);

    fireEvent.change(screen.getByLabelText("Empieza el (opcional)"), { target: { value: "" } });
    expect(screen.queryByText(/ya habría terminado/)).not.toBeInTheDocument();
    await ui.click(submit());

    await waitFor(() => expect(billing.createGrantsService).toHaveBeenCalledTimes(1));
  });
});

describe("CreateGrantDialog: descuento", () => {
  it("cambia el plan por el porcentaje, explica que 100 % son meses gratis y manda percent sin planType", async () => {
    const ui = renderDialog();
    await waitForChip();

    await ui.click(screen.getByRole("radio", { name: "Descuento" }));

    expect(screen.queryByLabelText("Plan que se regala")).not.toBeInTheDocument();
    expect(screen.getByText(/Un 100 % es «Meses gratis»/)).toBeInTheDocument();
    await ui.type(screen.getByLabelText("Porcentaje de descuento"), "50");
    await ui.type(reasonField(), "Mitad de precio");
    await ui.click(submit());

    await waitFor(() => expect(billing.createGrantsService).toHaveBeenCalled());
    const body = lastBody();
    expect(body).toMatchObject({ establishmentIds: [12], type: "PERCENT_DISCOUNT", percent: 50, months: 3, reason: "Mitad de precio" });
    expect(body).not.toHaveProperty("planType");
  });

  it.each(["0", "100", "150"])("un porcentaje de %s se rechaza y manda al tipo «Meses gratis» para el 100 %%", async (percent) => {
    const ui = renderDialog();
    await waitForChip();
    await ui.click(screen.getByRole("radio", { name: "Descuento" }));
    await ui.type(screen.getByLabelText("Porcentaje de descuento"), percent);
    await ui.type(reasonField(), "Mal porcentaje");

    await ui.click(submit());

    expect(await screen.findByText(/número entero de 1 a 99/)).toBeInTheDocument();
    expect(billing.createGrantsService).not.toHaveBeenCalled();
  });

  it("una duración fuera de 1 a 36 meses se rechaza", async () => {
    const ui = renderDialog();
    await waitForChip();
    await ui.selectOptions(screen.getByLabelText("Plan que se regala"), "PRO");
    await ui.clear(screen.getByLabelText("Meses"));
    await ui.type(screen.getByLabelText("Meses"), "40");
    await ui.type(reasonField(), "Mucho");

    await ui.click(submit());

    expect(await screen.findByText(/de 1 a 36/)).toBeInTheDocument();
    expect(billing.createGrantsService).not.toHaveBeenCalled();
  });
});

describe("CreateGrantDialog: varios restaurantes", () => {
  it("elige varios de la lista, avisa que es todo o nada y los manda juntos", async () => {
    const ui = renderDialog();
    await waitForChip();

    await ui.click(screen.getByRole("combobox", { name: "Restaurantes" }));
    await ui.click(await screen.findByText("La Pizzería · La Plata"));

    // The popover stays open while the admin ticks (a modal popover hides the rest from the accessibility tree).
    expect(screen.getByRole("list", { name: "Restaurantes elegidos", hidden: true })).toHaveTextContent("La Pizzería · La Plata");
    expect(screen.getByText(/Si una no se puede, no se crea ninguna/)).toBeInTheDocument();

    await ui.keyboard("{Escape}");
    await ui.selectOptions(screen.getByLabelText("Plan que se regala"), "PRO");
    await ui.type(reasonField(), "Dos locales");
    await ui.click(submit());

    await waitFor(() => expect(billing.createGrantsService).toHaveBeenCalled());
    expect(lastBody().establishmentIds).toEqual([12, 15]);
  });

  it("un restaurante elegido se quita desde su chip", async () => {
    const ui = renderDialog({ initialEstablishmentIds: [12, 15] });
    await waitForChip();

    await ui.click(await screen.findByRole("button", { name: "Quitar La Pizzería · La Plata" }));

    expect(screen.getByRole("list", { name: "Restaurantes elegidos" })).not.toHaveTextContent("La Pizzería");
  });

  it("agrega de una vez todos los restaurantes de un dueño", async () => {
    const ui = renderDialog({ initialEstablishmentIds: [] });
    await waitFor(() => expect(establishments.getEstablishmentsOverviewService).toHaveBeenCalled());

    await ui.click(screen.getByRole("combobox", { name: "Agregar los restaurantes de un dueño" }));
    await ui.click(await screen.findByText("Ana García (ana@example.com)"));

    expect(await screen.findByText("Se agregaron 2 restaurantes de Ana García.")).toBeInTheDocument();
    const chips = screen.getByRole("list", { name: "Restaurantes elegidos" });
    expect(chips).toHaveTextContent("La Pizzería · La Plata");
    expect(chips).toHaveTextContent("La Cantina · La Plata");
  });

  it("al crear para varios, el aviso dice cuántos", async () => {
    billing.createGrantsService.mockResolvedValue([makeGrant({ id: "g1" }), makeGrant({ id: "g2" })]);
    const ui = renderDialog({ initialEstablishmentIds: [12, 15] });
    await waitForChip();
    await ui.selectOptions(screen.getByLabelText("Plan que se regala"), "PRO");
    await ui.type(reasonField(), "Dos locales");

    await ui.click(submit());

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Bonificación creada para 2 restaurantes"));
  });
});

describe("CreateGrantDialog: mientras se envía", () => {
  it("todo queda apagado pero el selector de dueño conserva su texto (no pasa a decir «Sin propietario»)", async () => {
    billing.createGrantsService.mockReturnValue(new Promise(() => undefined));
    const ui = renderDialog();
    await waitForChip();
    await ui.selectOptions(screen.getByLabelText("Plan que se regala"), "PRO");
    await ui.type(reasonField(), "En vuelo");

    await ui.click(submit());

    await waitFor(() => expect(submit()).toBeDisabled());
    const ownerPicker = screen.getByRole("combobox", { name: "Agregar los restaurantes de un dueño" });
    expect(ownerPicker).toBeDisabled();
    expect(ownerPicker).toHaveTextContent("Agregar los restaurantes de un dueño...");
    expect(ownerPicker).not.toHaveTextContent("Sin propietario");
    expect(screen.getByRole("combobox", { name: "Restaurantes" })).toBeDisabled();
    // A second click must not create the grants twice.
    await ui.click(submit());
    expect(billing.createGrantsService).toHaveBeenCalledTimes(1);
  });
});

describe("CreateGrantDialog: rechazos del backend en español", () => {
  it("una superposición nombra el restaurante, no crea ninguna y deja el diálogo abierto con lo escrito", async () => {
    billing.createGrantsService.mockRejectedValue(
      makeCodedAxiosError(409, "SUBSCRIPTION_GRANT_OVERLAP", "Overlapping grant", { establishmentId: 15 })
    );
    const ui = renderDialog({ initialEstablishmentIds: [12, 15] });
    await screen.findByRole("button", { name: "Quitar La Pizzería · La Plata" });
    await ui.selectOptions(screen.getByLabelText("Plan que se regala"), "PRO");
    await ui.type(reasonField(), "Se superpone");

    await ui.click(submit());

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("«La Pizzería · La Plata» ya tiene una bonificación del mismo tipo");
    expect(alert).toHaveTextContent("No se creó ninguna.");
    expect(alert).not.toHaveTextContent("Overlapping");
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(reasonField().value).toBe("Se superpone");
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("un restaurante que cobra un proveedor se explica en español", async () => {
    billing.createGrantsService.mockRejectedValue(
      makeCodedAxiosError(409, "SUBSCRIPTION_BILLED_BY_PROVIDER", "billed", { establishmentName: "La Parrilla", paymentProvider: "MERCADOPAGO" })
    );
    const ui = renderDialog();
    await waitForChip();
    await ui.selectOptions(screen.getByLabelText("Plan que se regala"), "PRO");
    await ui.type(reasonField(), "Con proveedor");

    await ui.click(submit());

    expect(await screen.findByRole("alert")).toHaveTextContent("El dueño de «La Parrilla» tiene una suscripción que cobra");
  });
});

describe("CreateGrantDialog: al cerrar", () => {
  it("cerrar y volver a abrir deja el formulario limpio", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const tree = (open: boolean) => (
      <QueryClientProvider client={client}>
        <CreateGrantDialog open={open} onOpenChange={onOpenChange} initialEstablishmentIds={[12]} />
      </QueryClientProvider>
    );
    const ui = userEvent.setup();
    const view = render(tree(true));
    await ui.type(reasonField(), "Borrador");
    await ui.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);

    view.rerender(tree(false));
    view.rerender(tree(true));

    expect((await screen.findByLabelText("Motivo")) as HTMLTextAreaElement).toHaveValue("");
  });
});
