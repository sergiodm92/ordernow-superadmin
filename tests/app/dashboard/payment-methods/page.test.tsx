import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import PaymentMethodsPage from "@/app/(dashboard)/dashboard/payment-methods/page";

describe("PaymentMethodsPage", () => {
  it("dice honestamente que todavía no hay una vista de plataforma y explica por qué", () => {
    render(<PaymentMethodsPage />);

    expect(screen.getByRole("heading", { level: 1, name: "Métodos de pago" })).toBeInTheDocument();
    expect(screen.getByText("Próximamente")).toBeInTheDocument();
    expect(screen.getByText(/se administran en cada establecimiento/i)).toBeInTheDocument();
  });

  it("no muestra la tarjeta de mentira (Visa terminada en 4242)", () => {
    render(<PaymentMethodsPage />);

    expect(screen.queryByText(/visa|4242|expires/i)).not.toBeInTheDocument();
  });
});
