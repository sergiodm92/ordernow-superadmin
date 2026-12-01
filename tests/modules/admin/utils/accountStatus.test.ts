import { describe, expect, it } from "vitest";
import { ACCOUNT_STATUS_OPTIONS, accountStatus } from "@/modules/admin/utils/accountStatus";

const verified = { accountLocked: false, accountEnabled: true, isEmailVerified: true };

describe("accountStatus", () => {
  it("una cuenta sana está verificada", () => {
    expect(accountStatus(verified)).toEqual({ key: "verified", tone: "success", label: "Verificado" });
  });

  it("el email sin verificar avisa", () => {
    expect(accountStatus({ ...verified, isEmailVerified: false })).toMatchObject({ key: "unverified", tone: "warning", label: "Email sin verificar" });
  });

  it("una cuenta deshabilitada es neutra, y gana al email sin verificar", () => {
    expect(accountStatus({ ...verified, accountEnabled: false, isEmailVerified: false })).toMatchObject({ key: "disabled", tone: "neutral", label: "Deshabilitado" });
  });

  it("el bloqueo es lo peor y gana a todo", () => {
    expect(accountStatus({ accountLocked: true, accountEnabled: false, isEmailVerified: false })).toMatchObject({ key: "locked", tone: "danger", label: "Bloqueado" });
  });

  it("los null del backend cuentan como habilitada y sin bloqueo, y un email null como sin verificar", () => {
    expect(accountStatus({ accountLocked: null, accountEnabled: null, isEmailVerified: true }).key).toBe("verified");
    expect(accountStatus({ accountLocked: null, accountEnabled: null, isEmailVerified: null }).key).toBe("unverified");
  });

  it("el filtro ofrece cada estado una sola vez, con el mismo texto que la pastilla", () => {
    expect(ACCOUNT_STATUS_OPTIONS.map((option) => option.value)).toEqual(["locked", "disabled", "unverified", "verified"]);
    for (const option of ACCOUNT_STATUS_OPTIONS) {
      const sample = {
        locked: { accountLocked: true, accountEnabled: true, isEmailVerified: true },
        disabled: { accountLocked: false, accountEnabled: false, isEmailVerified: true },
        unverified: { accountLocked: false, accountEnabled: true, isEmailVerified: false },
        verified: verified,
      }[option.value];
      expect(accountStatus(sample).label).toBe(option.label);
    }
  });
});
