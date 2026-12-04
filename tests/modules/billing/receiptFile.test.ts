import { describe, expect, it } from "vitest";
import {
  MAX_RECEIPT_BYTES,
  formatFileSize,
  isImageReceipt,
  isPdfReceipt,
  isPreviewableReceipt,
  receiptBlobForUrl,
  receiptDownloadName,
  validateReceiptFile,
} from "@/modules/billing/utils/receiptFile";

const file = (name: string, size: number, type: string) => ({ name, size, type });

describe("validateReceiptFile", () => {
  it.each([
    ["recibo.pdf", "application/pdf"],
    ["foto.jpg", "image/jpeg"],
    ["foto.jpeg", "image/jpeg"],
    ["captura.png", "image/png"],
    ["captura.webp", "image/webp"],
  ])("acepta %s", (name, type) => {
    expect(validateReceiptFile(file(name, 1000, type))).toBeUndefined();
  });

  it("si el navegador no informa el tipo, alcanza la extensión (en mayúsculas también)", () => {
    expect(validateReceiptFile(file("RECIBO.PDF", 1000, ""))).toBeUndefined();
  });

  it("rechaza lo que no es PDF, JPEG, PNG ni WebP (un GIF, un SVG, un ejecutable)", () => {
    expect(validateReceiptFile(file("animado.gif", 1000, "image/gif"))).toMatch(/PDF, JPEG, PNG o WebP/);
    expect(validateReceiptFile(file("logo.svg", 1000, "image/svg+xml"))).toMatch(/PDF, JPEG, PNG o WebP/);
    expect(validateReceiptFile(file("virus.exe", 1000, "application/x-msdownload"))).toMatch(/PDF, JPEG, PNG o WebP/);
  });

  it("rechaza un archivo vacío y uno de más de 10 MB; 10 MB justos pasa", () => {
    expect(validateReceiptFile(file("a.pdf", 0, "application/pdf"))).toMatch(/vacío/);
    expect(validateReceiptFile(file("a.pdf", MAX_RECEIPT_BYTES + 1, "application/pdf"))).toMatch(/10 MB/);
    expect(validateReceiptFile(file("a.pdf", MAX_RECEIPT_BYTES, "application/pdf"))).toBeUndefined();
  });
});

describe("formatFileSize y tipos", () => {
  it("escribe el tamaño en B, KB o MB", () => {
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(2048)).toBe("2 KB");
    expect(formatFileSize(2.5 * 1024 * 1024)).toBe("2,5 MB");
  });

  it("distingue imagen y PDF", () => {
    expect(isImageReceipt("image/png")).toBe(true);
    expect(isImageReceipt("application/pdf")).toBe(false);
    expect(isImageReceipt(null)).toBe(false);
    expect(isPdfReceipt("application/pdf")).toBe(true);
  });

  it("solo los cuatro tipos de comprobante se muestran: un SVG o un HTML no son imágenes ni se abren", () => {
    for (const type of ["application/pdf", "image/jpeg", "image/png", "image/webp", "IMAGE/PNG; charset=binary"]) {
      expect(isPreviewableReceipt(type)).toBe(true);
    }
    for (const type of ["image/svg+xml", "text/html", "application/octet-stream", "image/gif", "", null, undefined]) {
      expect(isPreviewableReceipt(type)).toBe(false);
    }
    expect(isImageReceipt("image/svg+xml")).toBe(false);
    expect(isImageReceipt("image/gif")).toBe(false);
  });
});

describe("receiptDownloadName", () => {
  it("se arma con el id del pago y la extensión del tipo detectado, nunca con el nombre que puso quien lo mandó", () => {
    expect(receiptDownloadName("pay-1", "application/pdf")).toBe("comprobante-pay-1.pdf");
    expect(receiptDownloadName("pay-1", "image/jpeg")).toBe("comprobante-pay-1.jpg");
    expect(receiptDownloadName("pay-1", "image/png")).toBe("comprobante-pay-1.png");
    expect(receiptDownloadName("pay-1", "image/webp")).toBe("comprobante-pay-1.webp");
    expect(receiptDownloadName("pay-1", "application/pdf; charset=binary")).toBe("comprobante-pay-1.pdf");
  });

  it("un tipo que no es de comprobante baja como .bin, igual que el backend", () => {
    expect(receiptDownloadName("pay-1", "text/html")).toBe("comprobante-pay-1.bin");
    expect(receiptDownloadName("pay-1", undefined)).toBe("comprobante-pay-1.bin");
  });
});

describe("receiptBlobForUrl", () => {
  const blobOf = (type: string) => new Blob(["x"], { type });

  it("un tipo de comprobante conserva su tipo (limpio, sin parámetros)", () => {
    expect(receiptBlobForUrl(blobOf("image/png"), "image/png").type).toBe("image/png");
    expect(receiptBlobForUrl(blobOf(""), "Application/PDF; charset=x").type).toBe("application/pdf");
  });

  it("cualquier otro tipo se neutraliza a octet-stream: un blob corre en el origen del panel y no se debe interpretar", () => {
    expect(receiptBlobForUrl(blobOf("text/html"), "text/html").type).toBe("application/octet-stream");
    expect(receiptBlobForUrl(blobOf("image/svg+xml"), "image/svg+xml").type).toBe("application/octet-stream");
  });
});
