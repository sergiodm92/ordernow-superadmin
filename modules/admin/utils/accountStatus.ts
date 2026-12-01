import type { StatusPillTone } from "@/components/common/StatusPill";
import type { AdminUser } from "../types/user";

/** What the account state filter offers, one value per state the backend can report. */
export type AccountStatusKey = "locked" | "disabled" | "unverified" | "verified";

export interface AccountStatus {
  key: AccountStatusKey;
  tone: StatusPillTone;
  label: string;
}

/** Only the flags the state is read from: a user of the list and a member of an establishment both have them. */
export type AccountStatusSource = Pick<AdminUser, "accountLocked" | "accountEnabled" | "isEmailVerified">;

/** The state of the account, from what the backend reports (the worst one wins). */
export const accountStatus = (user: AccountStatusSource): AccountStatus => {
  if (user.accountLocked) return { key: "locked", tone: "danger", label: "Bloqueado" };
  if (user.accountEnabled === false) return { key: "disabled", tone: "neutral", label: "Deshabilitado" };
  if (!user.isEmailVerified) return { key: "unverified", tone: "warning", label: "Email sin verificar" };
  return { key: "verified", tone: "success", label: "Verificado" };
};

/** The options of the state filter, in the order of the severity of the state. */
export const ACCOUNT_STATUS_OPTIONS: readonly { value: AccountStatusKey; label: string }[] = [
  { value: "locked", label: "Bloqueado" },
  { value: "disabled", label: "Deshabilitado" },
  { value: "unverified", label: "Email sin verificar" },
  { value: "verified", label: "Verificado" },
];
