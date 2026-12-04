/**
 * The invoicing module switch of one establishment (GET/PUT /fiscal/admin/establishments/{id}/module).
 * Hand-written until the backend commits the fiscal routes to the OpenAPI file `gen:api` reads; the
 * generated types may replace these afterwards.
 */

export const FISCAL_PROFILE_STATUSES = [
  "NOT_CONFIGURED",
  "CSR_GENERATED",
  "CERTIFICATE_UPLOADED",
  "READY",
  "SUSPENDED",
] as const;

export type FiscalProfileStatus = (typeof FISCAL_PROFILE_STATUSES)[number];

export interface FiscalModuleStatus {
  establishmentId: number;
  enabled: boolean;
  /** Who made the last change, as the backend sends it; null when the module was never switched. */
  changedBy: string | null;
  /** ISO date of the last change; null when the module was never switched. */
  changedAt: string | null;
  /** The fiscal profile's state; null when the establishment has no profile yet. */
  profileStatus: FiscalProfileStatus | null;
}

export interface SetFiscalModuleDto {
  enabled: boolean;
}
