/** The most a receipt can weigh (the backend answers 413 above it). */
export const MAX_RECEIPT_BYTES = 10 * 1024 * 1024;

const ALLOWED_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const ALLOWED_EXTENSIONS = [".pdf", ".jpg", ".jpeg", ".png", ".webp"];

/** For the `accept` of the file input. The backend decides from the content of the file, never from this. */
export const RECEIPT_ACCEPT = [...ALLOWED_TYPES, ...ALLOWED_EXTENSIONS].join(",");

export const RECEIPT_HELP = "PDF, JPEG, PNG o WebP, de hasta 10 MB.";

const hasAllowedExtension = (name: string): boolean => {
  const lower = name.toLowerCase();
  return ALLOWED_EXTENSIONS.some((extension) => lower.endsWith(extension));
};

/**
 * Why a file cannot be a receipt, or undefined when it can. A first filter only: the backend reads the first
 * bytes of the file and refuses (400 INVALID_FILE) whatever is not really a PDF, JPEG, PNG or WebP.
 */
export const validateReceiptFile = (file: Pick<File, "name" | "size" | "type">): string | undefined => {
  if (file.size === 0) return "El archivo está vacío.";
  if (file.size > MAX_RECEIPT_BYTES) return "El comprobante pesa más de 10 MB. Elige un archivo más liviano.";
  if (!ALLOWED_TYPES.includes(file.type) && !hasAllowedExtension(file.name)) {
    return "El comprobante tiene que ser un PDF, JPEG, PNG o WebP.";
  }
  return undefined;
};

/** "2,4 MB", "310 KB". */
export const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 }).format(bytes / (1024 * 1024))} MB`;
};

/** The four types a receipt can be (the backend decides from the content of the file), and the extension each one downloads as. */
const EXTENSION_BY_TYPE: Readonly<Record<string, string>> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** "Application/PDF; charset=x" -> "application/pdf". */
export const normalizeContentType = (contentType: string | null | undefined): string =>
  (contentType ?? "").split(";")[0].trim().toLowerCase();

/** Whether the browser may render the file inline: only the four receipt types. Anything else is download-only. */
export const isPreviewableReceipt = (contentType: string | null | undefined): boolean =>
  normalizeContentType(contentType) in EXTENSION_BY_TYPE;

export const isImageReceipt = (contentType: string | null | undefined): boolean =>
  isPreviewableReceipt(contentType) && normalizeContentType(contentType).startsWith("image/");
export const isPdfReceipt = (contentType: string | null | undefined): boolean => normalizeContentType(contentType) === "application/pdf";

/**
 * The name a download is offered under: made here from the id of the payment (or of the receipt a restaurant sent)
 * and the type of the file, never the sender's file name (it is only displayed). Same rule as the backend's
 * download: `.bin` for a type that is not a receipt type.
 */
export const receiptDownloadName = (id: string, contentType: string | null | undefined): string =>
  `comprobante-${id}.${EXTENSION_BY_TYPE[normalizeContentType(contentType)] ?? "bin"}`;

/** The Blob to put behind an object URL: a receipt type keeps its (clean) type; anything else is neutralized to a download-only octet-stream. */
export const receiptBlobForUrl = (blob: Blob, contentType: string | null | undefined): Blob =>
  new Blob([blob], { type: isPreviewableReceipt(contentType) ? normalizeContentType(contentType) : "application/octet-stream" });
