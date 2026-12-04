import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Con los diálogos de Radix en jsdom, en frío o con la máquina cargada, 1 s de espera se queda corto.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const billing = vi.hoisted(() => ({
  voidPaymentService: vi.fn(),
  uploadReceiptService: vi.fn(),
  getReceiptService: vi.fn(),
  revokeGrantService: vi.fn(),
  BILLING_PAGE_SIZE: 20,
  RECEIPT_UPLOAD_TIMEOUT_MS: 60_000,
}));
vi.mock("@/modules/billing/services/billingService", () => billing);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { ReceiptDialog } from "@/modules/billing/components/ReceiptDialog";
import { RevokeGrantDialog } from "@/modules/billing/components/RevokeGrantDialog";
import { UploadReceiptDialog } from "@/modules/billing/components/UploadReceiptDialog";
import { VoidPaymentDialog } from "@/modules/billing/components/VoidPaymentDialog";
import { makeAxiosError, makeCodedAxiosError } from "../../helpers/rbac";
import { makeGrant, makePayment, makeReceipt } from "../../helpers/billing";

const onOpenChange = vi.fn();

const wrap = (ui: React.ReactElement) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
};

beforeEach(() => {
  vi.clearAllMocks();
  billing.voidPaymentService.mockResolvedValue(makePayment({ status: "VOIDED" }));
  billing.uploadReceiptService.mockResolvedValue(makePayment({ receipt: makeReceipt() }));
  billing.revokeGrantService.mockResolvedValue(makeGrant({ state: "REVOKED" }));
});

describe("VoidPaymentDialog", () => {
  const open = () => wrap(<VoidPaymentDialog payment={makePayment()} open onOpenChange={onOpenChange} />);

  it("advierte que deja de cubrir, que es definitivo y que los administradores del restaurante leen el motivo", () => {
    open();

    expect(screen.getByRole("note")).toHaveTextContent("Un pago anulado deja de cubrir al restaurante");
    expect(screen.getByRole("note")).toHaveTextContent("La anulación es definitiva");
    expect(screen.getByText(/Los administradores del restaurante leen este motivo/)).toBeInTheDocument();
  });

  it("sin motivo no manda nada", async () => {
    const ui = userEvent.setup();
    open();

    await ui.click(screen.getByRole("button", { name: "Anular pago" }));

    expect(await screen.findByText("El motivo es obligatorio.")).toBeInTheDocument();
    await ui.type(screen.getByLabelText("Motivo"), "   ");
    await ui.click(screen.getByRole("button", { name: "Anular pago" }));
    expect(billing.voidPaymentService).not.toHaveBeenCalled();
  });

  it("anula con el motivo recortado, avisa y cierra", async () => {
    const ui = userEvent.setup();
    open();

    await ui.type(screen.getByLabelText("Motivo"), "  Se registró dos veces  ");
    await ui.click(screen.getByRole("button", { name: "Anular pago" }));

    await waitFor(() => expect(billing.voidPaymentService).toHaveBeenCalledWith(makePayment().id, "Se registró dos veces"));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Pago anulado"));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("un pago ya anulado (409) se explica en español dentro del diálogo, que sigue abierto", async () => {
    billing.voidPaymentService.mockRejectedValue(makeCodedAxiosError(409, "SUBSCRIPTION_PAYMENT_ALREADY_VOIDED", "Payment already voided"));
    const ui = userEvent.setup();
    open();

    await ui.type(screen.getByLabelText("Motivo"), "Otra vez");
    await ui.click(screen.getByRole("button", { name: "Anular pago" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Este pago ya estaba anulado");
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("un pago de un proveedor (409) tampoco se anula a mano", async () => {
    billing.voidPaymentService.mockRejectedValue(makeCodedAxiosError(409, "SUBSCRIPTION_PAYMENT_NOT_MANUAL", "not manual"));
    const ui = userEvent.setup();
    open();

    await ui.type(screen.getByLabelText("Motivo"), "Intento");
    await ui.click(screen.getByRole("button", { name: "Anular pago" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Solo los pagos registrados a mano");
  });

  it("al cancelar descarta lo escrito", async () => {
    const ui = userEvent.setup();
    const view = open();
    await ui.type(screen.getByLabelText("Motivo"), "Borrador");

    await ui.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    view.rerender(
      <QueryClientProvider client={new QueryClient()}>
        <VoidPaymentDialog payment={makePayment()} open onOpenChange={onOpenChange} />
      </QueryClientProvider>
    );

    expect(screen.getByLabelText("Motivo")).toHaveValue("");
  });
});

describe("RevokeGrantDialog", () => {
  const open = () => wrap(<RevokeGrantDialog grant={makeGrant()} open onOpenChange={onOpenChange} />);

  it("explica que termina ahora, que no se deshace ni se edita, y que el restaurante NO ve este motivo", () => {
    open();

    expect(screen.getByRole("note")).toHaveTextContent("deja de valer desde ahora");
    expect(screen.getByRole("note")).toHaveTextContent("no se puede deshacer");
    expect(screen.getByRole("note")).toHaveTextContent("revócala y crea otra");
    expect(screen.getByText(/Los administradores del restaurante no ven este motivo/)).toBeInTheDocument();
    expect(screen.getByText(/Plan Pro gratis/)).toBeInTheDocument();
    expect(screen.getByText(/La Parrilla/)).toBeInTheDocument();
  });

  it("el motivo es obligatorio", async () => {
    const ui = userEvent.setup();
    open();

    await ui.click(screen.getByRole("button", { name: "Revocar" }));

    expect(await screen.findByText("El motivo es obligatorio.")).toBeInTheDocument();
    expect(billing.revokeGrantService).not.toHaveBeenCalled();
  });

  it("revoca con el id y el motivo recortado, avisa y cierra", async () => {
    const ui = userEvent.setup();
    open();

    await ui.type(screen.getByLabelText("Motivo de la revocación"), " Local equivocado ");
    await ui.click(screen.getByRole("button", { name: "Revocar" }));

    await waitFor(() => expect(billing.revokeGrantService).toHaveBeenCalledWith(makeGrant().id, "Local equivocado"));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Bonificación revocada"));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it.each([
    ["SUBSCRIPTION_GRANT_ALREADY_REVOKED", "ya estaba revocada"],
    ["SUBSCRIPTION_GRANT_ENDED", "ya terminó por sí sola"],
  ])("un 409 %s se explica en español", async (code, text) => {
    billing.revokeGrantService.mockRejectedValue(makeCodedAxiosError(409, code, "english"));
    const ui = userEvent.setup();
    open();

    await ui.type(screen.getByLabelText("Motivo de la revocación"), "Porque sí");
    await ui.click(screen.getByRole("button", { name: "Revocar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});

describe("UploadReceiptDialog", () => {
  const pdf = () => new File(["%PDF-1.4"], "nuevo.pdf", { type: "application/pdf" });

  it("sin comprobante previo se llama «Subir» y sube el archivo elegido al pago", async () => {
    const ui = userEvent.setup({ applyAccept: false });
    wrap(<UploadReceiptDialog payment={makePayment()} open onOpenChange={onOpenChange} />);

    expect(screen.getByText("Subir el comprobante")).toBeInTheDocument();
    await ui.upload(screen.getByLabelText("Comprobante"), pdf());
    await ui.click(screen.getByRole("button", { name: "Subir comprobante" }));

    await waitFor(() => expect(billing.uploadReceiptService).toHaveBeenCalledTimes(1));
    expect(billing.uploadReceiptService.mock.calls[0][0]).toBe(makePayment().id);
    expect(billing.uploadReceiptService.mock.calls[0][1].name).toBe("nuevo.pdf");
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Comprobante subido"));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("con comprobante previo avisa que el nuevo lo reemplaza", async () => {
    const ui = userEvent.setup({ applyAccept: false });
    wrap(<UploadReceiptDialog payment={makePayment({ receipt: makeReceipt() })} open onOpenChange={onOpenChange} />);

    expect(screen.getByText("Reemplazar el comprobante")).toBeInTheDocument();
    expect(screen.getByText(/Este pago ya tiene un comprobante \(transferencia\.pdf/)).toHaveTextContent("El nuevo lo reemplaza");
    await ui.upload(screen.getByLabelText("Comprobante"), pdf());
    await ui.click(screen.getByRole("button", { name: "Reemplazar" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Comprobante reemplazado"));
  });

  it("sin archivo no manda nada", async () => {
    const ui = userEvent.setup();
    wrap(<UploadReceiptDialog payment={makePayment()} open onOpenChange={onOpenChange} />);

    await ui.click(screen.getByRole("button", { name: "Subir comprobante" }));

    expect(await screen.findByText("Elige el archivo del comprobante.")).toBeInTheDocument();
    expect(billing.uploadReceiptService).not.toHaveBeenCalled();
  });

  it("un archivo de más de 10 MB o de otro tipo se rechaza al elegirlo", async () => {
    const ui = userEvent.setup({ applyAccept: false });
    wrap(<UploadReceiptDialog payment={makePayment()} open onOpenChange={onOpenChange} />);

    const big = new File(["x"], "enorme.pdf", { type: "application/pdf" });
    Object.defineProperty(big, "size", { value: 11 * 1024 * 1024 });
    await ui.upload(screen.getByLabelText("Comprobante"), big);
    expect(await screen.findByText("El comprobante pesa más de 10 MB. Elige un archivo más liviano.")).toBeInTheDocument();

    await ui.upload(screen.getByLabelText("Comprobante"), new File(["x"], "notas.txt", { type: "text/plain" }));
    expect(await screen.findByText("El comprobante tiene que ser un PDF, JPEG, PNG o WebP.")).toBeInTheDocument();

    await ui.click(screen.getByRole("button", { name: "Subir comprobante" }));
    expect(billing.uploadReceiptService).not.toHaveBeenCalled();
  });

  it("si el servidor rechaza el contenido (400 INVALID_FILE) lo explica dentro del diálogo, que sigue abierto", async () => {
    billing.uploadReceiptService.mockRejectedValue(makeCodedAxiosError(400, "INVALID_FILE", "File is not a valid receipt"));
    const ui = userEvent.setup({ applyAccept: false });
    wrap(<UploadReceiptDialog payment={makePayment()} open onOpenChange={onOpenChange} />);

    await ui.upload(screen.getByLabelText("Comprobante"), pdf());
    await ui.click(screen.getByRole("button", { name: "Subir comprobante" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("se revisa el contenido del archivo, no su extensión");
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("un 413 (el servidor lo corta antes de nombrar el error) también dice que pesa de más", async () => {
    billing.uploadReceiptService.mockRejectedValue(makeAxiosError(413, "Payload Too Large"));
    const ui = userEvent.setup({ applyAccept: false });
    wrap(<UploadReceiptDialog payment={makePayment()} open onOpenChange={onOpenChange} />);

    await ui.upload(screen.getByLabelText("Comprobante"), pdf());
    await ui.click(screen.getByRole("button", { name: "Subir comprobante" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("pesa más de 10 MB");
  });

  it("un pago anulado (409) ya no admite comprobante nuevo", async () => {
    billing.uploadReceiptService.mockRejectedValue(makeCodedAxiosError(409, "SUBSCRIPTION_PAYMENT_VOIDED", "voided"));
    const ui = userEvent.setup({ applyAccept: false });
    wrap(<UploadReceiptDialog payment={makePayment()} open onOpenChange={onOpenChange} />);

    await ui.upload(screen.getByLabelText("Comprobante"), pdf());
    await ui.click(screen.getByRole("button", { name: "Subir comprobante" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Este pago está anulado");
  });
});

describe("ReceiptDialog", () => {
  const createObjectURL = vi.fn();
  const revokeObjectURL = vi.fn();

  beforeEach(() => {
    createObjectURL.mockReset().mockReturnValue("blob:http://localhost/receipt-1");
    revokeObjectURL.mockReset();
    Object.defineProperty(URL, "createObjectURL", { configurable: true, writable: true, value: createObjectURL });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, writable: true, value: revokeObjectURL });
  });

  const withReceipt = () => makePayment({ receipt: makeReceipt() });

  it("baja el archivo por el cliente autenticado y lo muestra desde un object URL, nunca desde un link a la API", async () => {
    const blob = new Blob(["%PDF-1.4"], { type: "application/pdf" });
    billing.getReceiptService.mockResolvedValue({ blob, contentType: "application/pdf" });

    wrap(<ReceiptDialog payment={withReceipt()} open onOpenChange={onOpenChange} />);

    expect(screen.getByRole("status")).toHaveTextContent("Cargando el comprobante");
    const frame = await screen.findByTitle("Comprobante: transferencia.pdf");
    expect(billing.getReceiptService).toHaveBeenCalledWith(makePayment().id);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(createObjectURL.mock.calls[0][0].type).toBe("application/pdf");
    expect(frame).toHaveAttribute("src", "blob:http://localhost/receipt-1");
    expect(screen.getByRole("link", { name: /Descargar/ })).toHaveAttribute("href", "blob:http://localhost/receipt-1");
    expect(screen.getByRole("link", { name: /Abrir en otra pestaña/ })).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("la descarga se llama con el id del pago y la extensión del tipo detectado, no con el nombre que puso quien lo mandó", async () => {
    billing.getReceiptService.mockResolvedValue({ blob: new Blob(["x"], { type: "application/pdf" }), contentType: "application/pdf" });

    wrap(
      <ReceiptDialog
        payment={makePayment({ receipt: makeReceipt({ fileName: "../../evil name.html" }) })}
        open
        onOpenChange={onOpenChange}
      />
    );

    const download = await screen.findByRole("link", { name: /Descargar/ });
    expect(download).toHaveAttribute("download", `comprobante-${makePayment().id}.pdf`);
    // The sender's name is only shown on the screen.
    expect(screen.getByText(/evil name\.html/)).toBeInTheDocument();
  });

  it("una imagen se muestra como imagen y baja como .png", async () => {
    billing.getReceiptService.mockResolvedValue({ blob: new Blob(["x"], { type: "image/png" }), contentType: "image/png" });

    wrap(
      <ReceiptDialog
        payment={makePayment({ receipt: makeReceipt({ fileName: "foto.png", contentType: "image/png" }) })}
        open
        onOpenChange={onOpenChange}
      />
    );

    expect(await screen.findByRole("img", { name: "Comprobante: foto.png" })).toHaveAttribute("src", "blob:http://localhost/receipt-1");
    expect(screen.getByRole("link", { name: /Descargar/ })).toHaveAttribute("download", `comprobante-${makePayment().id}.png`);
    expect(screen.getByRole("link", { name: /Abrir en otra pestaña/ })).toBeInTheDocument();
  });

  it.each(["text/html", "image/svg+xml", "application/octet-stream", "image/gif"])(
    "un %s no se muestra ni se abre (un blob corre en el origen del panel): solo se descarga, como octet-stream y .bin",
    async (contentType) => {
      billing.getReceiptService.mockResolvedValue({ blob: new Blob(["<script>alert(1)</script>"], { type: contentType }), contentType });

      wrap(<ReceiptDialog payment={withReceipt()} open onOpenChange={onOpenChange} />);

      expect(await screen.findByText(/no se puede mostrar aquí/)).toBeInTheDocument();
      expect(screen.queryByTitle(/Comprobante:/)).not.toBeInTheDocument();
      expect(screen.queryByRole("img")).not.toBeInTheDocument();
      expect(screen.queryByRole("link", { name: /Abrir en otra pestaña/ })).not.toBeInTheDocument();
      expect(createObjectURL.mock.calls[0][0].type).toBe("application/octet-stream");
      expect(screen.getByRole("link", { name: /Descargar/ })).toHaveAttribute("download", `comprobante-${makePayment().id}.bin`);
    }
  );

  it("libera el object URL al cerrar el diálogo", async () => {
    billing.getReceiptService.mockResolvedValue({ blob: new Blob(["x"], { type: "application/pdf" }), contentType: "application/pdf" });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const tree = (isOpen: boolean) => (
      <QueryClientProvider client={client}>
        <ReceiptDialog payment={withReceipt()} open={isOpen} onOpenChange={onOpenChange} />
      </QueryClientProvider>
    );
    const view = render(tree(true));
    await screen.findByTitle("Comprobante: transferencia.pdf");
    expect(revokeObjectURL).not.toHaveBeenCalled();

    view.rerender(tree(false));

    await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith("blob:http://localhost/receipt-1"));
  });

  it("no pide nada mientras el diálogo está cerrado", () => {
    wrap(<ReceiptDialog payment={withReceipt()} open={false} onOpenChange={onOpenChange} />);

    expect(billing.getReceiptService).not.toHaveBeenCalled();
    expect(createObjectURL).not.toHaveBeenCalled();
  });

  it.each([
    [404, "Este pago no tiene comprobante, o ya no existe."],
    [503, "El almacenamiento de comprobantes no está disponible"],
  ])("un %s dice qué pasó y deja reintentar", async (status, text) => {
    billing.getReceiptService.mockRejectedValue(makeAxiosError(status, "x"));
    const ui = userEvent.setup();
    wrap(<ReceiptDialog payment={withReceipt()} open onOpenChange={onOpenChange} />);

    expect(await screen.findByText(new RegExp(text.replace(/[.]/g, "\\.")))).toBeInTheDocument();
    billing.getReceiptService.mockResolvedValue({ blob: new Blob(["x"], { type: "application/pdf" }), contentType: "application/pdf" });
    await ui.click(screen.getByRole("button", { name: /Reintentar/ }));

    expect(await screen.findByTitle("Comprobante: transferencia.pdf")).toBeInTheDocument();
  });
});
