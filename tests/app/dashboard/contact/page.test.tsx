import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const service = vi.hoisted(() => ({
  getContactInfoService: vi.fn(),
  updateContactInfoService: vi.fn(),
}));
vi.mock("@/modules/admin/services/platformSettingsService", () => service);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import ContactPage from "@/app/(dashboard)/dashboard/contact/page";
import type { ContactInfo } from "@/modules/admin/types/platformSettings";
import { CONTACT_MESSAGES } from "@/modules/admin/validations/contactValidation";
import { makeAxiosError } from "../../../helpers/rbac";

const saved: ContactInfo = {
  email: "hola@ordernow.com",
  phone: "+54 11 5555-0100",
  phoneHours: "Lun-Vie 9:00 - 18:00",
  whatsappDisplay: "+54 11 5555-0200",
  whatsappNumber: "5491155550200",
  officeAddressEs: "Av. Corrientes 1234, Piso 8\nBuenos Aires, Argentina",
  officeAddressEn: null,
  updatedAt: "2026-12-10T15:00:00.000Z",
};

const renderPage = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ContactPage />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

const saveButton = () => screen.getByRole("button", { name: "Guardar datos de contacto" });
const input = (label: string) => screen.findByLabelText(label);

const replace = async (ui: ReturnType<typeof userEvent.setup>, label: string, text: string) => {
  const field = await input(label);
  await ui.clear(field);
  if (text) await ui.type(field, text);
};

const lastPayload = () => {
  expect(service.updateContactInfoService).toHaveBeenCalledTimes(1);
  return service.updateContactInfoService.mock.calls[0][0] as Record<string, unknown>;
};

beforeEach(() => {
  vi.clearAllMocks();
  service.getContactInfoService.mockResolvedValue(saved);
  service.updateContactInfoService.mockImplementation(async (payload: Record<string, unknown>) => ({ ...saved, ...payload }));
});

describe("ContactPage: lectura", () => {
  it("dibuja el encabezado y los siete datos con lo guardado", async () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Datos de contacto" })).toBeInTheDocument();
    expect(await input("Email")).toHaveValue("hola@ordernow.com");
    expect(await input("Teléfono")).toHaveValue("+54 11 5555-0100");
    expect(await input("Horario del teléfono")).toHaveValue("Lun-Vie 9:00 - 18:00");
    expect(await input("WhatsApp (cómo se muestra)")).toHaveValue("+54 11 5555-0200");
    expect(await input("WhatsApp (número para el link)")).toHaveValue("5491155550200");
    expect(await input("Oficina en español")).toHaveValue("Av. Corrientes 1234, Piso 8\nBuenos Aires, Argentina");
    expect(await input("Oficina en inglés")).toHaveValue("");
  });

  it("explica que vacío se borra, cómo escribir el número de WhatsApp y que la oficina va por renglones", async () => {
    renderPage();

    await input("Email");
    expect(screen.getByText("Un campo vacío se borra: la página pública deja de mostrar esa fila.")).toBeInTheDocument();
    expect(
      screen.getByText(/En Argentina: 549 \+ código de área \+ número, sin espacios ni signos/)
    ).toBeInTheDocument();
    expect(screen.getAllByText("Un renglón por línea.")).toHaveLength(2);
  });

  it("dice cuándo se guardó por última vez", async () => {
    renderPage();

    expect(await screen.findByText(/Última vez guardado:/)).toBeInTheDocument();
  });

  it("si la carga falla muestra el error con Reintentar, y reintenta", async () => {
    service.getContactInfoService.mockRejectedValueOnce(new Error("Request failed"));
    const ui = renderPage();

    expect(await screen.findByText("No se pudieron cargar los datos de contacto.")).toBeInTheDocument();
    await ui.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await input("Email")).toHaveValue("hola@ordernow.com");
  });

  it("mientras carga, muestra un estado de carga y no el formulario", () => {
    service.getContactInfoService.mockReturnValue(new Promise(() => {}));
    renderPage();

    expect(screen.getByRole("status", { name: "Cargando los datos de contacto" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();
  });
});

describe("ContactPage: guardar", () => {
  it("Guardar está apagado hasta que se cambia algo", async () => {
    const ui = renderPage();

    await input("Email");
    expect(saveButton()).toBeDisabled();

    await replace(ui, "Teléfono", "+54 11 4444-0000");
    expect(saveButton()).toBeEnabled();
  });

  it("manda solo lo que cambió y avisa que quedó guardado", async () => {
    const ui = renderPage();

    await replace(ui, "Teléfono", "+54 11 4444-0000");
    await ui.click(saveButton());

    await waitFor(() => expect(service.updateContactInfoService).toHaveBeenCalledTimes(1));
    expect(lastPayload()).toEqual({ phone: "+54 11 4444-0000" });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Datos de contacto guardados"));
    expect(toast.success).toHaveBeenCalledTimes(1);
  });

  it("después de guardar el formulario es lo guardado: Guardar vuelve a apagarse", async () => {
    const ui = renderPage();

    await replace(ui, "Teléfono", "+54 11 4444-0000");
    await ui.click(saveButton());

    await waitFor(() => expect(saveButton()).toBeDisabled());
    expect(await input("Teléfono")).toHaveValue("+54 11 4444-0000");
  });

  it("vaciar un campo lo manda como null: el backend lo borra", async () => {
    const ui = renderPage();

    await replace(ui, "Horario del teléfono", "");
    await ui.click(saveButton());

    await waitFor(() => expect(service.updateContactInfoService).toHaveBeenCalledTimes(1));
    expect(lastPayload()).toEqual({ phoneHours: null });
  });

  it("la oficina conserva los saltos de línea: un renglón por línea", async () => {
    const ui = renderPage();

    await replace(ui, "Oficina en inglés", "");
    await ui.type(await input("Oficina en inglés"), "Av. Corrientes 1234, Floor 8{Enter}Buenos Aires, Argentina");
    await ui.click(saveButton());

    await waitFor(() => expect(service.updateContactInfoService).toHaveBeenCalledTimes(1));
    expect(lastPayload()).toEqual({ officeAddressEn: "Av. Corrientes 1234, Floor 8\nBuenos Aires, Argentina" });
  });

  it("recorta los espacios de los costados", async () => {
    const ui = renderPage();

    await replace(ui, "Teléfono", "  +54 11 4444-0000  ");
    await ui.click(saveButton());

    await waitFor(() => expect(service.updateContactInfoService).toHaveBeenCalledTimes(1));
    expect(lastPayload()).toEqual({ phone: "+54 11 4444-0000" });
  });

  it("si el guardado falla no avisa éxito y deja lo escrito para corregirlo", async () => {
    service.updateContactInfoService.mockRejectedValueOnce(makeAxiosError(400, "Email must be a valid email address"));
    const ui = renderPage();

    await replace(ui, "Teléfono", "+54 11 4444-0000");
    await ui.click(saveButton());

    await waitFor(() => expect(service.updateContactInfoService).toHaveBeenCalledTimes(1));
    expect(toast.success).not.toHaveBeenCalled();
    expect(await input("Teléfono")).toHaveValue("+54 11 4444-0000");
    await waitFor(() => expect(saveButton()).toBeEnabled());
  });
});

describe("ContactPage: validación", () => {
  it("rechaza un email que no es un email, sin llamar al backend", async () => {
    const ui = renderPage();

    await replace(ui, "Email", "hola@");
    await ui.click(saveButton());

    expect(await screen.findByText(CONTACT_MESSAGES.email)).toBeInTheDocument();
    expect(service.updateContactInfoService).not.toHaveBeenCalled();
  });

  it.each(["+5491155550200", "54 9 11 5555 0200", "1234567"])(
    "rechaza el número de WhatsApp %j: solo dígitos, de 8 a 15",
    async (typed) => {
      const ui = renderPage();

      await replace(ui, "WhatsApp (número para el link)", typed);
      await ui.click(saveButton());

      expect(await screen.findByText(CONTACT_MESSAGES.whatsappNumber)).toBeInTheDocument();
      expect(service.updateContactInfoService).not.toHaveBeenCalled();
    }
  );

  it("acepta el número de WhatsApp con el código de país y lo manda", async () => {
    const ui = renderPage();

    await replace(ui, "WhatsApp (número para el link)", "5491144440000");
    await ui.click(saveButton());

    await waitFor(() => expect(service.updateContactInfoService).toHaveBeenCalledTimes(1));
    expect(lastPayload()).toEqual({ whatsappNumber: "5491144440000" });
  });

  it("un teléfono de más de 60 caracteres se rechaza con su mensaje", async () => {
    const ui = renderPage();

    await replace(ui, "Teléfono", "1".repeat(61));
    await ui.click(saveButton());

    expect(await screen.findByText("No puede superar los 60 caracteres.")).toBeInTheDocument();
    expect(service.updateContactInfoService).not.toHaveBeenCalled();
  });
});
