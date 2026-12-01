import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.setConfig({ testTimeout: 30_000 });

// The real panel is a web component with its own data: here a button stands in for it.
vi.mock("@/modules/support-chat/components/EmojiPicker", () => ({
  default: ({ onPick }: { onPick: (emoji: string) => void }) => (
    <button type="button" onClick={() => onPick("😀")}>
      Elegir 😀
    </button>
  ),
}));

import { Composer, type EditingTarget } from "@/modules/support-chat/components/Composer";

const setPointer = (fine: boolean) => {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query === "(pointer: fine)" ? fine : false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
};

const box = () => screen.getByRole("textbox", { name: "Escribí un mensaje" }) as HTMLTextAreaElement;

const renderComposer = (props: { editing?: EditingTarget | null; onSubmit?: (text: string, editing: EditingTarget | null) => Promise<boolean> } = {}) => {
  const onSubmit = props.onSubmit ?? vi.fn(async () => true);
  const onCancelEdit = vi.fn();
  const onTyping = vi.fn();
  const view = render(<Composer editing={props.editing ?? null} onSubmit={onSubmit} onCancelEdit={onCancelEdit} onTyping={onTyping} />);
  return { onSubmit, onCancelEdit, onTyping, view };
};

beforeEach(() => setPointer(true));
afterEach(() => vi.restoreAllMocks());

describe("Composer: enviar", () => {
  it("el placeholder es 'Escribí un mensaje' y el botón de enviar espera a que haya texto", async () => {
    renderComposer();
    expect(box()).toHaveAttribute("placeholder", "Escribí un mensaje");
    expect(screen.getByRole("button", { name: "Enviar mensaje" })).toBeDisabled();

    await userEvent.type(box(), "   ");
    expect(screen.getByRole("button", { name: "Enviar mensaje" })).toBeDisabled();

    await userEvent.type(box(), "hola");
    expect(screen.getByRole("button", { name: "Enviar mensaje" })).toBeEnabled();
  });

  it("Enter envía con puntero fino y deja el cuadro vacío", async () => {
    const { onSubmit } = renderComposer();
    await userEvent.type(box(), "hola{Enter}");

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith("hola", null));
    await waitFor(() => expect(box()).toHaveValue(""));
  });

  it("Shift+Enter inserta un salto de línea y no envía", async () => {
    const { onSubmit } = renderComposer();
    await userEvent.type(box(), "uno{Shift>}{Enter}{/Shift}dos");

    expect(onSubmit).not.toHaveBeenCalled();
    expect(box()).toHaveValue("uno\ndos");
  });

  it("en una pantalla táctil Enter es un salto de línea (se envía con el botón)", async () => {
    setPointer(false);
    const { onSubmit } = renderComposer();
    await userEvent.type(box(), "hola{Enter}chau");

    expect(onSubmit).not.toHaveBeenCalled();
    expect(box()).toHaveValue("hola\nchau");

    await userEvent.click(screen.getByRole("button", { name: "Enviar mensaje" }));
    expect(onSubmit).toHaveBeenCalledWith("hola\nchau", null);
  });

  it("el Enter que confirma una composición (IME) no envía", async () => {
    const { onSubmit } = renderComposer();
    await userEvent.type(box(), "ni");

    const event = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, isComposing: true });
    box().dispatchEvent(event);

    expect(onSubmit).not.toHaveBeenCalled();
    expect(box()).toHaveValue("ni");
  });

  it("si el envío falla, el texto queda para reintentar", async () => {
    const onSubmit = vi.fn(async () => false);
    renderComposer({ onSubmit });
    await userEvent.type(box(), "importante{Enter}");

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(box()).toHaveValue("importante");
    expect(screen.getByRole("button", { name: "Enviar mensaje" })).toBeEnabled();
  });

  it("mientras envía el botón muestra el spinner y no se puede enviar dos veces", async () => {
    let finish: (ok: boolean) => void = () => undefined;
    const onSubmit = vi.fn(() => new Promise<boolean>((resolve) => (finish = resolve)));
    renderComposer({ onSubmit });
    await userEvent.type(box(), "hola");

    await userEvent.click(screen.getByRole("button", { name: "Enviar mensaje" }));
    expect(screen.getByRole("button", { name: "Enviar mensaje" })).toBeDisabled();
    expect(document.querySelector(".animate-spin")).not.toBeNull();
    await userEvent.type(box(), "{Enter}");
    expect(onSubmit).toHaveBeenCalledTimes(1);

    finish(true);
    await waitFor(() => expect(screen.getByRole("button", { name: "Enviar mensaje" })).toBeDisabled());
    expect(box()).toHaveValue("");
  });

  it("escribir avisa al hilo para que limpie el error anterior", async () => {
    const { onTyping } = renderComposer();
    await userEvent.type(box(), "a");
    expect(onTyping).toHaveBeenCalled();
  });
});

describe("Composer: lo que se escribe mientras se envía", () => {
  it("el cuadro se vacía ANTES de la respuesta: lo que se teclea con el envío en vuelo es un borrador nuevo y no se borra al terminar", async () => {
    let finish: (ok: boolean) => void = () => undefined;
    const onSubmit = vi.fn(() => new Promise<boolean>((resolve) => (finish = resolve)));
    renderComposer({ onSubmit });
    await userEvent.type(box(), "primero{Enter}");
    expect(box()).toHaveValue("");

    await userEvent.type(box(), "ya sigo con otra cosa");
    finish(true);

    await waitFor(() => expect(screen.getByRole("button", { name: "Enviar mensaje" })).toBeEnabled());
    expect(box()).toHaveValue("ya sigo con otra cosa");
  });

  it("si el envío falla el texto vuelve al cuadro para reintentar", async () => {
    let finish: (ok: boolean) => void = () => undefined;
    const onSubmit = vi.fn(() => new Promise<boolean>((resolve) => (finish = resolve)));
    renderComposer({ onSubmit });
    await userEvent.type(box(), "importante{Enter}");
    expect(box()).toHaveValue("");

    finish(false);

    await waitFor(() => expect(box()).toHaveValue("importante"));
  });

  it("si falla pero ya se tecleó algo nuevo, NO se pisa lo nuevo", async () => {
    let finish: (ok: boolean) => void = () => undefined;
    const onSubmit = vi.fn(() => new Promise<boolean>((resolve) => (finish = resolve)));
    renderComposer({ onSubmit });
    await userEvent.type(box(), "importante{Enter}");
    await userEvent.type(box(), "otra cosa");

    finish(false);

    await waitFor(() => expect(screen.getByRole("button", { name: "Enviar mensaje" })).toBeEnabled());
    expect(box()).toHaveValue("otra cosa");
  });
});

describe("Composer: límite de 4000 puntos de código", () => {
  it("no hay contador hasta acercarse al límite", async () => {
    renderComposer();
    await userEvent.type(box(), "hola");
    expect(screen.queryByText(/\/4000/)).not.toBeInTheDocument();
  });

  it("cerca del límite aparece, y cuenta cada emoji como uno", async () => {
    renderComposer();
    const text = "😀".repeat(3600);
    await userEvent.click(box());
    await userEvent.paste(text);

    expect(screen.getByText("3600/4000")).toBeInTheDocument();
  });

  it("nunca deja pasar de 4000 puntos de código (ni parte un emoji)", async () => {
    renderComposer();
    await userEvent.click(box());
    await userEvent.paste("😀".repeat(4100));

    expect(screen.getByText("4000/4000")).toBeInTheDocument();
    expect(Array.from(box().value)).toHaveLength(4000);
  });
});

describe("Composer: editar un mensaje", () => {
  const editing: EditingTarget = { messageId: 7, body: "texto original" };

  it("el texto pasa al cuadro bajo el aviso 'Editando el mensaje', y el botón guarda", () => {
    renderComposer({ editing });
    expect(screen.getByText("Editando el mensaje")).toBeInTheDocument();
    expect(box()).toHaveValue("texto original");
    expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeEnabled();
  });

  it("guardar manda el texto nuevo con el mensaje que se edita", async () => {
    const { onSubmit, onCancelEdit } = renderComposer({ editing });
    await userEvent.clear(box());
    await userEvent.type(box(), "texto corregido{Enter}");

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith("texto corregido", editing));
    await waitFor(() => expect(onCancelEdit).toHaveBeenCalledTimes(1));
  });

  it("guardar el mismo texto solo cierra la edición, sin llamar a la API", async () => {
    const { onSubmit, onCancelEdit } = renderComposer({ editing });
    await userEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(onCancelEdit).toHaveBeenCalledTimes(1);
  });

  it("vaciar el texto SÍ llama a la API: es ella quien explica que se elimine el mensaje", async () => {
    const { onSubmit } = renderComposer({ editing });
    await userEvent.clear(box());
    await userEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

    expect(onSubmit).toHaveBeenCalledWith("", editing);
  });

  it("si guardar falla, el texto queda y la edición sigue", async () => {
    const onSubmit = vi.fn(async () => false);
    const { onCancelEdit } = renderComposer({ editing, onSubmit });
    await userEvent.type(box(), " más{Enter}");

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onCancelEdit).not.toHaveBeenCalled();
    expect(box()).toHaveValue("texto original más");
  });

  it("Escape cancela la edición y el borrador de antes vuelve al cuadro", async () => {
    const onSubmit = vi.fn(async () => true);
    const onCancelEdit = vi.fn();
    const props = { onSubmit, onCancelEdit, onTyping: vi.fn() };
    const { rerender } = render(<Composer editing={null} {...props} />);
    await userEvent.type(box(), "borrador a medias");

    rerender(<Composer editing={editing} {...props} />);
    expect(box()).toHaveValue("texto original");

    await userEvent.keyboard("{Escape}");
    expect(onCancelEdit).toHaveBeenCalledTimes(1);

    rerender(<Composer editing={null} {...props} />);
    expect(box()).toHaveValue("borrador a medias");
  });

  it("el botón de cancelar del aviso hace lo mismo", async () => {
    const { onCancelEdit } = renderComposer({ editing });
    await userEvent.click(screen.getByRole("button", { name: "Cancelar edición" }));
    expect(onCancelEdit).toHaveBeenCalledTimes(1);
  });
});

describe("Composer: emojis", () => {
  it("el panel no se carga hasta que se abre, y un emoji elegido entra donde está el cursor", async () => {
    renderComposer();
    await userEvent.type(box(), "ab");
    box().setSelectionRange(1, 1);
    expect(screen.queryByRole("dialog", { name: "Selector de emojis" })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Insertar emoji" }));
    await userEvent.click(await screen.findByRole("button", { name: "Elegir 😀" }));

    expect(box()).toHaveValue("a😀b");
  });

  it("sigue abierto después de elegir", async () => {
    renderComposer();
    await userEvent.click(screen.getByRole("button", { name: "Insertar emoji" }));
    await userEvent.click(await screen.findByRole("button", { name: "Elegir 😀" }));
    await userEvent.click(screen.getByRole("button", { name: "Elegir 😀" }));

    expect(box()).toHaveValue("😀😀");
    expect(screen.getByRole("dialog", { name: "Selector de emojis" })).toBeInTheDocument();
  });

  it("se cierra con un clic afuera", async () => {
    renderComposer();
    await userEvent.click(screen.getByRole("button", { name: "Insertar emoji" }));
    await screen.findByRole("dialog", { name: "Selector de emojis" });

    await userEvent.click(document.body);

    expect(screen.queryByRole("dialog", { name: "Selector de emojis" })).not.toBeInTheDocument();
  });

  it("al cerrarlo con Escape el foco vuelve al botón de emojis (no cae a la página)", async () => {
    renderComposer();
    await userEvent.click(screen.getByRole("button", { name: "Insertar emoji" }));
    await screen.findByRole("dialog", { name: "Selector de emojis" });
    await userEvent.click(await screen.findByRole("button", { name: "Elegir 😀" }));
    expect(document.activeElement).not.toBe(document.body);

    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("dialog", { name: "Selector de emojis" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Insertar emoji" })).toHaveFocus();
  });

  it("al cerrarlo con un clic en otro lado no se le roba el foco a lo que se clickeó", async () => {
    renderComposer();
    await userEvent.click(screen.getByRole("button", { name: "Insertar emoji" }));
    await screen.findByRole("dialog", { name: "Selector de emojis" });

    await userEvent.click(box());

    expect(screen.queryByRole("dialog", { name: "Selector de emojis" })).not.toBeInTheDocument();
    expect(box()).toHaveFocus();
  });

  it("Escape cierra el panel PRIMERO y recién el siguiente cancela la edición", async () => {
    const editing: EditingTarget = { messageId: 7, body: "texto" };
    const { onCancelEdit } = renderComposer({ editing });
    await userEvent.click(screen.getByRole("button", { name: "Insertar emoji" }));
    await screen.findByRole("dialog", { name: "Selector de emojis" });

    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Selector de emojis" })).not.toBeInTheDocument();
    expect(onCancelEdit).not.toHaveBeenCalled();

    box().focus();
    await userEvent.keyboard("{Escape}");
    expect(onCancelEdit).toHaveBeenCalledTimes(1);
  });
});
