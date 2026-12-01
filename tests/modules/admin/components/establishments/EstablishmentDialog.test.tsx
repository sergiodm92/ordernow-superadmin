import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Con los diálogos de Radix en jsdom, en frío o con la máquina cargada, 1 s de espera se queda corto.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const users = vi.hoisted(() => ({ getUsersPageService: vi.fn(), getUserByIdService: vi.fn() }));
vi.mock("@/modules/admin/services/userService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/admin/services/userService")>()),
  ...users,
}));
// The dialog reads the establishments overview (the same query the page uses) for its owner-limit hint
const overviewService = vi.hoisted(() => ({ getEstablishmentsOverviewService: vi.fn() }));
vi.mock("@/modules/admin/services/establishmentService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/admin/services/establishmentService")>()),
  ...overviewService,
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { EstablishmentDialog } from "@/modules/admin/components/establishments/EstablishmentDialog";
import { ESTABLISHMENTS_OVERVIEW_QUERY_KEY } from "@/modules/admin/hooks/useEstablishmentsOverview";
import type { IEstablishment } from "@/modules/admin/types/establishment";
import { roleNamed } from "../../../../helpers/auth";
import { makeOverview, makeOverviewOwner } from "../../../../helpers/establishments";
import { makeCodedAxiosError } from "../../../../helpers/rbac";
import { makeAdminUser } from "../../../../helpers/users";

const owner = makeAdminUser({ id: "owner-1", firstName: "Ana", lastName: "García", email: "ana@example.com" });
const otherOwner = makeAdminUser({ id: "owner-2", firstName: "Beto", lastName: "Pérez", email: "beto@example.com" });
const usersPage = (data = [owner, otherOwner]) => ({ data, total: data.length, page: 1, size: 20 });

const establishment: IEstablishment = {
  id: 12,
  name: "La Parrilla de Juan",
  country: "Argentina",
  state: "Buenos Aires",
  city: "La Plata",
  address: "Calle 7 1234",
  phone: "+54-221-4567890",
  email: "contacto@laparrilla.com",
  userOwnerId: "owner-1",
} as IEstablishment;

const onOpenChange = vi.fn();
const onSubmit = vi.fn();

const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const dialog = (props: Partial<React.ComponentProps<typeof EstablishmentDialog>> = {}) => (
  <QueryClientProvider client={client}>
    <EstablishmentDialog open mode="create" onOpenChange={onOpenChange} onSubmit={onSubmit} {...props} />
  </QueryClientProvider>
);

const field = (placeholder: string) => screen.getByPlaceholderText(placeholder) as HTMLInputElement;

beforeEach(() => {
  vi.clearAllMocks();
  client.clear();
  onSubmit.mockResolvedValue(undefined);
  users.getUsersPageService.mockResolvedValue(usersPage());
  users.getUserByIdService.mockResolvedValue(owner);
  overviewService.getEstablishmentsOverviewService.mockResolvedValue([]);
});

describe("EstablishmentDialog: valores al editar", () => {
  it("abre en modo edición con los valores actuales del establecimiento", () => {
    render(dialog({ mode: "edit", establishment }));

    expect(field("Nombre del establecimiento")).toHaveValue("La Parrilla de Juan");
    expect(field("País")).toHaveValue("Argentina");
    expect(field("Estado")).toHaveValue("Buenos Aires");
    expect(field("Ciudad")).toHaveValue("La Plata");
    expect(field("Dirección")).toHaveValue("Calle 7 1234");
    expect(field("Teléfono")).toHaveValue("+54-221-4567890");
    expect(field("Email")).toHaveValue("contacto@laparrilla.com");
  });

  it("carga los valores aunque el diálogo ya estuviera montado sin establecimiento (la página lo monta siempre)", () => {
    const { rerender } = render(dialog({ open: false }));

    rerender(dialog({ mode: "edit", establishment }));

    expect(field("Nombre del establecimiento")).toHaveValue("La Parrilla de Juan");
    expect(field("Email")).toHaveValue("contacto@laparrilla.com");
  });

  it("cambia a los valores de otro establecimiento cuando se edita otro", () => {
    const { rerender } = render(dialog({ mode: "edit", establishment }));

    rerender(dialog({ mode: "edit", establishment: { ...establishment, id: 13, name: "El Rincón", city: "Tandil" } }));

    expect(field("Nombre del establecimiento")).toHaveValue("El Rincón");
    expect(field("Ciudad")).toHaveValue("Tandil");
  });

  it("al crear después de editar, el formulario vuelve vacío", () => {
    const { rerender } = render(dialog({ mode: "edit", establishment }));

    rerender(dialog({ mode: "create" }));

    expect(field("Nombre del establecimiento")).toHaveValue("");
    expect(field("Email")).toHaveValue("");
  });
});

describe("EstablishmentDialog: propietario", () => {
  it("no deja cambiar el propietario al editar: el backend rechaza userOwnerId en el PUT", () => {
    render(dialog({ mode: "edit", establishment }));

    expect(screen.getByRole("combobox")).toBeDisabled();
  });

  it("al crear sí deja elegir el propietario", () => {
    render(dialog());

    expect(screen.getByRole("combobox")).toBeEnabled();
  });

  it("al editar muestra el propietario actual aunque no esté entre los primeros usuarios: lo pide por id", async () => {
    render(dialog({ mode: "edit", establishment }));

    expect(await screen.findByText("Ana García (ana@example.com)")).toBeInTheDocument();
    expect(users.getUserByIdService).toHaveBeenCalledWith("owner-1");
    // Y no pidió la lista: el selector está deshabilitado y cerrado
    expect(users.getUsersPageService).not.toHaveBeenCalled();
  });

  // El backend devuelve '' en un establecimiento sin propietario, y el selector está deshabilitado al
  // editar: exigirlo ahí dejaba ese establecimiento imposible de editar.
  it("un establecimiento sin propietario se puede editar: el propietario solo es obligatorio al crear", async () => {
    const ui = userEvent.setup();
    render(dialog({ mode: "edit", establishment: { ...establishment, userOwnerId: "" } }));

    expect(screen.getByRole("combobox")).toHaveTextContent("Sin propietario");
    await ui.click(screen.getByRole("button", { name: "Actualizar" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(screen.queryByText("El propietario es requerido")).not.toBeInTheDocument();
  });

  it("al crear sin elegir propietario no se manda y lo pide", async () => {
    const ui = userEvent.setup();
    render(dialog({ mode: "create" }));
    await ui.type(field("Nombre del establecimiento"), "Local");
    await ui.type(field("País"), "Argentina");
    await ui.type(field("Estado"), "Buenos Aires");
    await ui.type(field("Ciudad"), "La Plata");
    await ui.type(field("Dirección"), "Calle 7");
    await ui.type(field("Teléfono"), "2214567890");
    await ui.type(field("Email"), "local@local.com");

    await ui.click(screen.getByRole("button", { name: "Crear" }));

    expect(await screen.findByText("El propietario es requerido")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("busca en el servidor mientras se escribe, no entre unos pocos usuarios ya cargados", async () => {
    const ui = userEvent.setup();
    render(dialog());

    await ui.click(screen.getByRole("combobox"));
    await waitFor(() => expect(users.getUsersPageService).toHaveBeenCalledWith({ page: 0, size: 20, query: "" }));

    users.getUsersPageService.mockResolvedValue(usersPage([otherOwner]));
    await ui.type(screen.getByPlaceholderText("Buscar por nombre o email..."), "bet");

    await waitFor(() => expect(users.getUsersPageService).toHaveBeenCalledWith({ page: 0, size: 20, query: "bet" }));
    expect(await screen.findByText("Beto Pérez (beto@example.com)")).toBeInTheDocument();
  });

  it("al elegir un resultado lo deja visible en el selector y lo usa como propietario", async () => {
    const ui = userEvent.setup();
    render(dialog());

    await ui.click(screen.getByRole("combobox"));
    await ui.click(await screen.findByText("Beto Pérez (beto@example.com)"));

    await waitFor(() => expect(screen.getByRole("combobox")).toHaveTextContent("Beto Pérez (beto@example.com)"));

    await ui.type(field("Nombre del establecimiento"), "Nuevo Local");
    await ui.type(field("País"), "Argentina");
    await ui.type(field("Estado"), "Buenos Aires");
    await ui.type(field("Ciudad"), "La Plata");
    await ui.type(field("Dirección"), "Calle 7 1234");
    await ui.type(field("Teléfono"), "221 456 7890");
    await ui.type(field("Email"), "nuevo@local.com");
    await ui.click(screen.getByRole("button", { name: "Crear" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ userOwnerId: "owner-2" });
  });

  it("la lista se abre debajo del selector (arriba tapaba el resto del formulario)", async () => {
    const ui = userEvent.setup();
    render(dialog());

    await ui.click(screen.getByRole("combobox"));
    const search = await screen.findByPlaceholderText("Buscar por nombre o email...");

    expect(search.closest("[data-side]")).toHaveAttribute("data-side", "bottom");
    expect(document.querySelector("button[role=combobox]")).toHaveAttribute("aria-expanded", "true");
  });

  it("si la búsqueda falla lo dice en el selector", async () => {
    users.getUsersPageService.mockRejectedValue(new Error("Request failed"));
    const ui = userEvent.setup();
    render(dialog());

    await ui.click(screen.getByRole("combobox"));

    expect(await screen.findByText("No se pudo buscar usuarios.")).toBeInTheDocument();
  });
});

describe("EstablishmentDialog: teléfono", () => {
  // PUT /establishments/{id} exige ^\+?[0-9-]+$ (máx. 15) aunque el POST acepta cualquier texto:
  // un establecimiento creado con espacios no se podía volver a editar (400).
  const submitEdit = async (phone: string) => {
    const ui = userEvent.setup();
    render(dialog({ mode: "edit", establishment: { ...establishment, phone } }));
    await ui.click(screen.getByRole("button", { name: "Actualizar" }));
    return ui;
  };

  it("sanea un teléfono con espacios, paréntesis o puntos antes de mandarlo", async () => {
    await submitEdit("+54 (221) 456.7890");

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].phone).toBe("+542214567890");
  });

  it("un teléfono que ya es válido se manda tal cual", async () => {
    await submitEdit("+54-221-4567890");

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].phone).toBe("+54-221-4567890");
  });

  it("lo que se manda cumple siempre la regla del backend", async () => {
    await submitEdit("(011) 5555 1234");

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const sent: string = onSubmit.mock.calls[0][0].phone;
    expect(sent).toMatch(/^\+?[0-9-]+$/);
    expect(sent.length).toBeLessThanOrEqual(15);
  });

  it.each([
    ["con letras", "221 456 7890 int 5"],
    ["demasiado largo", "+54 221 456 7890 123456"],
  ])("un teléfono %s no se manda y muestra el error en español", async (_label, phone) => {
    await submitEdit(phone);

    expect(await screen.findByText(/Teléfono inválido: usa solo números y guiones/)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("también se sanea al crear, para que lo creado se pueda editar después", async () => {
    const ui = userEvent.setup();
    render(dialog({ mode: "create" }));
    await ui.click(screen.getByRole("combobox"));
    await ui.click(await screen.findByText("Ana García (ana@example.com)"));
    await ui.type(field("Nombre del establecimiento"), "Local");
    await ui.type(field("País"), "Argentina");
    await ui.type(field("Estado"), "Buenos Aires");
    await ui.type(field("Ciudad"), "La Plata");
    await ui.type(field("Dirección"), "Calle 7");
    await ui.type(field("Teléfono"), "221 456 7890");
    await ui.type(field("Email"), "local@local.com");

    await ui.click(screen.getByRole("button", { name: "Crear" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].phone).toBe("2214567890");
  });
});

describe("EstablishmentDialog: un dueño Administrador solo puede tener un establecimiento", () => {
  const LIMIT_CODE = "ESTABLISHMENT_LIMIT_REQUIRES_MULTI_ADMIN";
  const NOTICE = /Este dueño ya tiene/;
  const multiOwner = makeAdminUser({
    id: "owner-3",
    firstName: "Carla",
    lastName: "Díaz",
    email: "carla@example.com",
    roles: [{ ...roleNamed("ROLE_MULTI_ADMIN"), id: "role-multi" }],
  });
  const limitError = (context?: Record<string, unknown>) =>
    makeCodedAxiosError(409, LIMIT_CODE, "This owner already has 1 establishment and a ROLE_ADMIN owner can have only one.", context);

  /** The overview says `owner-1` (Ana, ROLE_ADMIN) already owns `count` establishments. */
  const anaOwns = (count: number) =>
    overviewService.getEstablishmentsOverviewService.mockResolvedValue(
      Array.from({ length: count }, (_, index) =>
        makeOverview({ id: 100 + index, name: `Local ${index + 1}`, owner: makeOverviewOwner({ id: "owner-1" }) })
      )
    );

  /** The overview is in the cache: what the page already has when it opens the dialog. */
  const overviewLoaded = () =>
    waitFor(() => expect(client.getQueryState(ESTABLISHMENTS_OVERVIEW_QUERY_KEY)?.status).toBe("success"));

  const pick = async (ui: ReturnType<typeof userEvent.setup>, label: string) => {
    await ui.click(screen.getByRole("combobox"));
    await ui.click(await screen.findByText(label));
    await waitFor(() => expect(screen.getByRole("combobox")).toHaveTextContent(label));
  };

  const fillAndSubmit = async (ui: ReturnType<typeof userEvent.setup>) => {
    await ui.type(field("Nombre del establecimiento"), "Nuevo Local");
    await ui.type(field("País"), "Argentina");
    await ui.type(field("Estado"), "Buenos Aires");
    await ui.type(field("Ciudad"), "La Plata");
    await ui.type(field("Dirección"), "Calle 7 1234");
    await ui.type(field("Teléfono"), "221 456 7890");
    await ui.type(field("Email"), "nuevo@local.com");
    await ui.click(screen.getByRole("button", { name: "Crear" }));
  };

  const ANA = "Ana García (ana@example.com)";
  const CARLA = "Carla Díaz (carla@example.com)";
  const BETO = "Beto Pérez (beto@example.com)";

  describe("el rechazo del backend (409 ESTABLISHMENT_LIMIT_REQUIRES_MULTI_ADMIN)", () => {
    it("lo explica en español debajo del propietario, con la cantidad, y deja el diálogo abierto con lo escrito", async () => {
      onSubmit.mockRejectedValue(limitError({ ownedEstablishments: 1 }));
      const ui = userEvent.setup();
      render(dialog());
      await pick(ui, ANA);

      await fillAndSubmit(ui);

      const notice = await screen.findByRole("alert");
      expect(notice).toHaveTextContent(
        "Este dueño ya tiene 1 establecimiento y su rol es Administrador, que solo puede tener uno. Primero cámbialo a Multiadministrador desde Usuarios y vuelve a crear este."
      );
      // Under the owner picker, in the same field
      expect(notice.closest("div.space-y-2")).toContainElement(screen.getByRole("combobox"));
      // The dialog stays open with everything the admin typed (and the owner chosen)
      expect(screen.getByRole("dialog")).toBeInTheDocument();
      expect(onOpenChange).not.toHaveBeenCalled();
      expect(field("Nombre del establecimiento")).toHaveValue("Nuevo Local");
      expect(field("Ciudad")).toHaveValue("La Plata");
      expect(field("Teléfono")).toHaveValue("221 456 7890");
      expect(field("Email")).toHaveValue("nuevo@local.com");
      expect(screen.getByRole("combobox")).toHaveTextContent(ANA);
      // The form can be submitted again, and nothing was toasted on top of the inline message
      expect(screen.getByRole("button", { name: "Crear" })).toBeEnabled();
      expect(toast.error).not.toHaveBeenCalled();
      expect(screen.getAllByText(NOTICE)).toHaveLength(1);
    });

    it("pone el plural con la cantidad que manda context.ownedEstablishments", async () => {
      onSubmit.mockRejectedValue(limitError({ ownedEstablishments: 3 }));
      const ui = userEvent.setup();
      render(dialog());
      await pick(ui, ANA);

      await fillAndSubmit(ui);

      expect(await screen.findByRole("alert")).toHaveTextContent(/^Este dueño ya tiene 3 establecimientos y su rol es Administrador/);
    });

    it("sin context lo dice igual, sin inventar la cantidad", async () => {
      onSubmit.mockRejectedValue(limitError());
      const ui = userEvent.setup();
      render(dialog());
      await pick(ui, ANA);

      await fillAndSubmit(ui);

      expect(await screen.findByRole("alert")).toHaveTextContent(/^Este dueño ya tiene un establecimiento y su rol es Administrador/);
    });

    it("desaparece al cambiar el propietario, y el formulario sigue con lo escrito", async () => {
      onSubmit.mockRejectedValue(limitError({ ownedEstablishments: 1 }));
      const ui = userEvent.setup();
      render(dialog());
      await pick(ui, ANA);
      await fillAndSubmit(ui);
      await screen.findByRole("alert");

      await pick(ui, BETO);

      expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
      expect(field("Nombre del establecimiento")).toHaveValue("Nuevo Local");
    });

    it("al reintentar se limpia, y si el backend vuelve a rechazar aparece de nuevo una sola vez", async () => {
      let attempt = 0;
      onSubmit.mockImplementation(async () => {
        attempt += 1;
        if (attempt === 1) throw limitError({ ownedEstablishments: 1 });
        if (attempt === 2) throw limitError({ ownedEstablishments: 2 });
      });
      const ui = userEvent.setup();
      render(dialog());
      await pick(ui, ANA);
      await fillAndSubmit(ui);
      expect(await screen.findByRole("alert")).toHaveTextContent("ya tiene 1 establecimiento y");

      await ui.click(screen.getByRole("button", { name: "Crear" }));
      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
      expect(await screen.findByText(/ya tiene 2 establecimientos y/)).toBeInTheDocument();
      expect(screen.getAllByText(NOTICE)).toHaveLength(1);

      // The third attempt goes through: the notice is gone
      await ui.click(screen.getByRole("button", { name: "Crear" }));
      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(3));
      await waitFor(() => expect(screen.queryByText(NOTICE)).not.toBeInTheDocument());
    });

    it("no aparece si el propietario cambió mientras la petición estaba en curso", async () => {
      let reject: (error: unknown) => void = () => undefined;
      onSubmit.mockImplementation(() => new Promise((_resolve, rejectPromise) => (reject = rejectPromise)));
      const ui = userEvent.setup();
      render(dialog());
      await pick(ui, ANA);
      await fillAndSubmit(ui);
      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));

      await pick(ui, BETO);
      reject(limitError({ ownedEstablishments: 1 }));

      await waitFor(() => expect(screen.getByRole("button", { name: "Crear" })).toBeEnabled());
      expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
    });

    it.each([
      ["otro 409", makeCodedAxiosError(409, "ESTABLISHMENT_HAS_HISTORY", "Establishment has history")],
      ["un 400", makeCodedAxiosError(400, "VALIDATION_ERROR", "Establishment with this name already exists")],
      ["el mismo código con otro estado", makeCodedAxiosError(400, LIMIT_CODE, "bad request")],
      ["un error sin respuesta", new Error("Network Error")],
    ])("%s no muestra el aviso del límite (lo avisó quien mandó el formulario) y mantiene el diálogo abierto", async (_label, failure) => {
      onSubmit.mockRejectedValue(failure);
      const ui = userEvent.setup();
      render(dialog());
      await pick(ui, ANA);

      await fillAndSubmit(ui);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(screen.getByRole("button", { name: "Crear" })).toBeEnabled());
      expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(field("Nombre del establecimiento")).toHaveValue("Nuevo Local");
      expect(onOpenChange).not.toHaveBeenCalled();
      expect(toast.error).not.toHaveBeenCalled();
    });
  });

  describe("el aviso anticipado, antes de que el backend rechace", () => {
    it("un propietario Administrador que ya tiene un establecimiento muestra el aviso al elegirlo, sin bloquear nada", async () => {
      anaOwns(1);
      const ui = userEvent.setup();
      render(dialog());
      await overviewLoaded();

      await pick(ui, ANA);

      const notice = await screen.findByRole("status");
      expect(notice).toHaveTextContent(
        "Este dueño ya tiene 1 establecimiento y su rol es Administrador, que solo puede tener uno. Primero cámbialo a Multiadministrador desde Usuarios y vuelve a crear este."
      );
      expect(notice.closest("div.space-y-2")).toContainElement(screen.getByRole("combobox"));
      // Nothing is disabled: the backend stays the source of truth
      expect(screen.getByRole("button", { name: "Crear" })).toBeEnabled();
      expect(screen.getByRole("combobox")).toBeEnabled();
    });

    it("con varios establecimientos usa el plural", async () => {
      anaOwns(2);
      const ui = userEvent.setup();
      render(dialog());
      await overviewLoaded();

      await pick(ui, ANA);

      expect(await screen.findByRole("status")).toHaveTextContent(/^Este dueño ya tiene 2 establecimientos y/);
    });

    it("sin pedir nada más que lo que ya pide la página: una sola vez el resumen, sin volver a pedir al elegir", async () => {
      anaOwns(1);
      const ui = userEvent.setup();
      render(dialog());
      await overviewLoaded();

      await pick(ui, ANA);
      await screen.findByRole("status");

      expect(overviewService.getEstablishmentsOverviewService).toHaveBeenCalledTimes(1);
      expect(users.getUserByIdService).not.toHaveBeenCalled();
    });

    it("un Multiadministrador con establecimientos no muestra nada", async () => {
      overviewService.getEstablishmentsOverviewService.mockResolvedValue([
        makeOverview({ id: 1, owner: makeOverviewOwner({ id: "owner-3" }) }),
        makeOverview({ id: 2, name: "Otro", owner: makeOverviewOwner({ id: "owner-3" }) }),
      ]);
      users.getUsersPageService.mockResolvedValue(usersPage([owner, otherOwner, multiOwner]));
      const ui = userEvent.setup();
      render(dialog());
      await overviewLoaded();

      await pick(ui, CARLA);

      expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });

    it("un Administrador que todavía no tiene establecimientos no muestra nada", async () => {
      anaOwns(0);
      const ui = userEvent.setup();
      render(dialog());
      await overviewLoaded();

      await pick(ui, ANA);

      expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
    });

    it("el establecimiento de otro propietario no cuenta", async () => {
      overviewService.getEstablishmentsOverviewService.mockResolvedValue([
        makeOverview({ id: 1, owner: makeOverviewOwner({ id: "owner-2" }) }),
        makeOverview({ id: 2, name: "Sin dueño", owner: null }),
      ]);
      const ui = userEvent.setup();
      render(dialog());
      await overviewLoaded();

      await pick(ui, ANA);

      expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
    });

    it("se quita al cambiar a otro propietario y vuelve al elegir de nuevo el primero", async () => {
      anaOwns(1);
      const ui = userEvent.setup();
      render(dialog());
      await overviewLoaded();
      await pick(ui, ANA);
      await screen.findByRole("status");

      await pick(ui, BETO);
      expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();

      await pick(ui, ANA);
      expect(await screen.findByRole("status")).toBeInTheDocument();
    });

    it("si el resumen falla no muestra nada (el 409 del backend sigue siendo la red de seguridad)", async () => {
      overviewService.getEstablishmentsOverviewService.mockRejectedValue(new Error("Request failed"));
      const ui = userEvent.setup();
      render(dialog());
      await waitFor(() => expect(client.getQueryState(ESTABLISHMENTS_OVERVIEW_QUERY_KEY)?.status).toBe("error"));

      await pick(ui, ANA);

      expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Crear" })).toBeEnabled();
    });

    it("mientras el resumen carga no muestra nada, y lo muestra cuando llega", async () => {
      let resolve: (rows: unknown[]) => void = () => undefined;
      overviewService.getEstablishmentsOverviewService.mockImplementation(
        () => new Promise((resolvePromise) => (resolve = resolvePromise))
      );
      const ui = userEvent.setup();
      render(dialog());
      await pick(ui, ANA);
      expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();

      resolve([makeOverview({ id: 1, owner: makeOverviewOwner({ id: "owner-1" }) })]);

      expect(await screen.findByRole("status")).toHaveTextContent("ya tiene 1 establecimiento");
    });

    it("el rechazo del backend reemplaza al aviso anticipado: nunca hay dos", async () => {
      anaOwns(1);
      onSubmit.mockRejectedValue(limitError({ ownedEstablishments: 1 }));
      const ui = userEvent.setup();
      render(dialog());
      await overviewLoaded();
      await pick(ui, ANA);
      await screen.findByRole("status");

      await fillAndSubmit(ui);

      expect(await screen.findByRole("alert")).toHaveTextContent(NOTICE);
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
      expect(screen.getAllByText(NOTICE)).toHaveLength(1);
    });

    it("no pide el resumen mientras el diálogo está cerrado ni al editar, y no muestra el aviso al editar", async () => {
      anaOwns(1);
      const { rerender } = render(dialog({ open: false }));
      expect(overviewService.getEstablishmentsOverviewService).not.toHaveBeenCalled();

      rerender(dialog({ mode: "edit", establishment }));
      expect(await screen.findByText("Ana García (ana@example.com)")).toBeInTheDocument();

      expect(overviewService.getEstablishmentsOverviewService).not.toHaveBeenCalled();
      expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
    });

    it("al reabrir el diálogo para crear otro empieza sin aviso", async () => {
      anaOwns(1);
      onSubmit.mockRejectedValue(limitError({ ownedEstablishments: 1 }));
      const ui = userEvent.setup();
      const { rerender } = render(dialog());
      await overviewLoaded();
      await pick(ui, ANA);
      await fillAndSubmit(ui);
      await screen.findByRole("alert");

      rerender(dialog({ open: false }));
      rerender(dialog());

      expect(await screen.findByRole("combobox")).toHaveTextContent("Seleccionar propietario...");
      expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
    });
  });
});
