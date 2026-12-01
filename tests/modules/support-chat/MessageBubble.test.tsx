import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.setConfig({ testTimeout: 30_000 });

import { MessageBubble } from "@/modules/support-chat/components/MessageBubble";
import type { SupportMessage } from "@/modules/support-chat/types/supportChat";
import { makeMessage, makeMine } from "../../helpers/supportChat";

const handlers = () => ({
  onEdit: vi.fn(),
  onAskDelete: vi.fn(),
  onConfirmDelete: vi.fn(),
  onCancelDelete: vi.fn(),
});

const renderBubble = (message: SupportMessage, props: Partial<Parameters<typeof MessageBubble>[0]> = {}) => {
  const fns = handlers();
  render(
    <MessageBubble
      message={message}
      startsRun
      ownerName="Juan Pérez"
      otherReadUpTo={0}
      isEditing={false}
      confirmingDelete={false}
      deleting={false}
      {...fns}
      {...props}
    />
  );
  return fns;
};

describe("MessageBubble", () => {
  it("el texto se muestra como TEXTO: sin HTML, sin enlaces, con los saltos de línea", () => {
    renderBubble(makeMessage({ body: "<img src=x onerror=alert(1)> https://ordernow.test\nsegunda línea" }));

    const paragraph = screen.getByText(/segunda línea/);
    expect(paragraph.tagName).toBe("P");
    expect(paragraph).toHaveClass("whitespace-pre-wrap");
    expect(paragraph.textContent).toBe("<img src=x onerror=alert(1)> https://ordernow.test\nsegunda línea");
    expect(document.querySelector("img")).toBeNull();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("el mensaje del otro lado va con el nombre de su autor al empezar la tanda", () => {
    renderBubble(makeMessage());
    expect(screen.getByText("Juan Pérez")).toBeInTheDocument();
  });

  it("dentro de una tanda el nombre no se repite", () => {
    renderBubble(makeMessage(), { startsRun: false });
    expect(screen.queryByText("Juan Pérez")).not.toBeInTheDocument();
  });

  it("mi mensaje no lleva nombre", () => {
    renderBubble(makeMine());
    expect(screen.queryByText("Sergio Root")).not.toBeInTheDocument();
  });

  it("la hora va en 24 h", () => {
    renderBubble(makeMessage({ createdAt: new Date(2026, 11, 1, 9, 5).toISOString() }));
    expect(screen.getByText("09:05")).toBeInTheDocument();
  });

  it("recibos: ✓ (Enviado) mientras el restaurante no lo vio", () => {
    renderBubble(makeMine({ id: 10 }), { otherReadUpTo: 9 });
    expect(screen.getByRole("img", { name: "Enviado" })).toHaveTextContent("✓");
    expect(screen.getByRole("img", { name: "Enviado" })).not.toHaveTextContent("✓✓");
  });

  it("✓✓ en el color de marca cuando id <= otherReadUpTo", () => {
    renderBubble(makeMine({ id: 10 }), { otherReadUpTo: 10 });
    const seen = screen.getByRole("img", { name: "Visto" });
    expect(seen).toHaveTextContent("✓✓");
    expect(seen).toHaveAttribute("title", "Visto");
    expect(seen).toHaveClass("text-brand-dark");
  });

  it("los mensajes del restaurante no llevan recibos", () => {
    renderBubble(makeMessage());
    expect(screen.queryByRole("img", { name: /Visto|Enviado/ })).not.toBeInTheDocument();
  });

  it("'Editado' antes de la hora cuando hay editedAt", () => {
    renderBubble(makeMine({ editedAt: "2026-12-01T12:05:00Z" }));
    expect(screen.getByText("Editado")).toBeInTheDocument();
  });

  it("eliminado: burbuja gris en cursiva con la hora; el autor ve 'Eliminaste este mensaje'", () => {
    renderBubble(makeMine({ deletedAt: "2026-12-01T12:10:00Z", body: null, canEdit: false, canDelete: false }));
    expect(screen.getByText("Eliminaste este mensaje")).toHaveClass("italic");
    expect(screen.queryByRole("img", { name: /Visto|Enviado/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("eliminado por el restaurante: '<Nombre> eliminó este mensaje'", () => {
    renderBubble(makeMessage({ deletedAt: "2026-12-01T12:10:00Z", body: null }));
    expect(screen.getByText("Juan Pérez eliminó este mensaje")).toBeInTheDocument();
  });

  it("el lápiz y el tacho solo aparecen cuando el servidor dice canEdit / canDelete", () => {
    renderBubble(makeMine({ canEdit: false, canDelete: true }));
    expect(screen.queryByRole("button", { name: "Editar mensaje" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Eliminar mensaje" })).toBeInTheDocument();
  });

  it("los botones avisan al hilo", async () => {
    const message = makeMine();
    const fns = renderBubble(message);

    await userEvent.click(screen.getByRole("button", { name: "Editar mensaje" }));
    await userEvent.click(screen.getByRole("button", { name: "Eliminar mensaje" }));

    expect(fns.onEdit).toHaveBeenCalledWith(message);
    expect(fns.onAskDelete).toHaveBeenCalledWith(message);
  });

  it("confirmación en línea: '¿Eliminar para todos?' con Eliminar y Cancelar", async () => {
    const message = makeMine();
    const fns = renderBubble(message, { confirmingDelete: true });

    const group = screen.getByRole("group", { name: "Confirmar eliminación" });
    expect(within(group).getByText("¿Eliminar para todos?")).toBeInTheDocument();
    // while confirming, the pencil and the trash are out of the way
    expect(screen.queryByRole("button", { name: "Editar mensaje" })).not.toBeInTheDocument();

    await userEvent.click(within(group).getByRole("button", { name: "Eliminar" }));
    await userEvent.click(within(group).getByRole("button", { name: "Cancelar" }));
    expect(fns.onConfirmDelete).toHaveBeenCalledWith(message);
    expect(fns.onCancelDelete).toHaveBeenCalledTimes(1);
  });

  it("mientras se elimina, los dos botones esperan", () => {
    renderBubble(makeMine(), { confirmingDelete: true, deleting: true });
    expect(screen.getByRole("button", { name: "Eliminando…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled();
  });
});
