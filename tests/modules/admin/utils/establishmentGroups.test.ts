import { describe, expect, it } from "vitest";
import {
  COUNT_KEYS,
  NO_OWNER_KEY,
  filterEstablishmentsOverview,
  groupEstablishmentsByOwner,
} from "@/modules/admin/utils/establishmentGroups";
import { makeOverview, makeOverviewOwner } from "../../../helpers/establishments";

const juan = makeOverviewOwner();
const maria = makeOverviewOwner({ id: "owner-maria", firstName: "María", lastName: "Gómez", email: "maria@cafecentral.com" });
const sinNombre = makeOverviewOwner({ id: "owner-sin-nombre", firstName: null, lastName: null, email: "dueno@sinnombre.com" });

describe("groupEstablishmentsByOwner", () => {
  it("un propietario con un solo establecimiento no es un grupo expandible", () => {
    const [group] = groupEstablishmentsByOwner([makeOverview({ id: 1, owner: maria })]);

    expect(group.expandable).toBe(false);
    expect(group.establishmentCount).toBe(1);
    expect(group.owner).toEqual(maria);
    expect(group.key).toBe("owner-maria");
  });

  it("agrupa por propietario con varios establecimientos, suma cada conteo y cuenta los establecimientos", () => {
    const groups = groupEstablishmentsByOwner([
      makeOverview({ id: 1, name: "Palermo", owner: juan, counts: { users: 2, tables: 10, products: 100, menus: 1, categories: 5 } }),
      makeOverview({ id: 2, name: "Recoleta", owner: juan, counts: { users: 3, tables: 0, products: 250, menus: 2, categories: 7 } }),
      makeOverview({ id: 3, name: "Belgrano", owner: juan, counts: { users: 0, tables: 4, products: 0, menus: 1, categories: 1 } }),
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({
      key: juan.id,
      expandable: true,
      establishmentCount: 3,
      totals: { users: 5, tables: 14, products: 350, menus: 4, categories: 13 },
    });
    expect(groups[0].establishments.map((establishment) => establishment.name)).toEqual(["Palermo", "Recoleta", "Belgrano"]);
  });

  it("los totales del grupo son la suma de cada columna de COUNT_KEYS", () => {
    const rows = [
      makeOverview({ id: 1, owner: juan, counts: { users: 1, tables: 2, products: 3, menus: 4, categories: 5 } }),
      makeOverview({ id: 2, owner: juan, counts: { users: 10, tables: 20, products: 30, menus: 40, categories: 50 } }),
    ];

    const [group] = groupEstablishmentsByOwner(rows);

    for (const key of COUNT_KEYS) {
      expect(group.totals[key]).toBe(rows[0].counts[key] + rows[1].counts[key]);
    }
  });

  it("conserva el orden del servidor: los grupos salen en el orden en que aparece cada propietario", () => {
    const groups = groupEstablishmentsByOwner([
      makeOverview({ id: 1, owner: maria }),
      makeOverview({ id: 2, owner: juan }),
      makeOverview({ id: 3, owner: juan }),
      makeOverview({ id: 4, owner: sinNombre }),
    ]);

    expect(groups.map((group) => group.key)).toEqual(["owner-maria", juan.id, "owner-sin-nombre"]);
    expect(groups[1].establishments.map((establishment) => establishment.id)).toEqual([2, 3]);
  });

  it("agrupa las filas de un mismo propietario aunque no vengan seguidas", () => {
    const groups = groupEstablishmentsByOwner([
      makeOverview({ id: 1, owner: juan }),
      makeOverview({ id: 2, owner: maria }),
      makeOverview({ id: 3, owner: juan }),
    ]);

    expect(groups.map((group) => group.key)).toEqual([juan.id, "owner-maria"]);
    expect(groups[0].establishments.map((establishment) => establishment.id)).toEqual([1, 3]);
  });

  it("los establecimientos sin propietario van a un grupo 'sin propietario', expandable aunque tenga uno solo", () => {
    const groups = groupEstablishmentsByOwner([
      makeOverview({ id: 1, owner: juan }),
      makeOverview({ id: 2, owner: null, counts: { users: 1, tables: 1, products: 1, menus: 1, categories: 1 } }),
    ]);

    expect(groups).toHaveLength(2);
    expect(groups[1]).toMatchObject({
      key: NO_OWNER_KEY,
      owner: null,
      expandable: true,
      establishmentCount: 1,
      totals: { users: 1, tables: 1, products: 1, menus: 1, categories: 1 },
    });
  });

  it("sin establecimientos no hay grupos", () => {
    expect(groupEstablishmentsByOwner([])).toEqual([]);
  });
});

describe("filterEstablishmentsOverview", () => {
  const parrilla = makeOverview({
    id: 1,
    name: "La Parrilla del Sur",
    city: "Córdoba",
    address: "Av. Siempreviva 100",
    email: "contacto@parrilla.com",
    phone: "+54 351 4000-111",
    owner: juan,
  });
  const cafe = makeOverview({
    id: 2,
    name: "Café Central",
    city: "Rosario",
    address: "San Martín 45",
    email: "hola@cafecentral.com",
    phone: "+54 341 4222-333",
    owner: maria,
  });
  const huerfano = makeOverview({ id: 3, name: "Local huérfano", owner: null });
  const all = [parrilla, cafe, huerfano];

  it("sin texto devuelve todo, y un texto de solo espacios también", () => {
    expect(filterEstablishmentsOverview(all, "")).toBe(all);
    expect(filterEstablishmentsOverview(all, "   ")).toBe(all);
  });

  it.each([
    ["nombre del establecimiento", "parrilla del sur", [1]],
    ["ciudad", "rosario", [2]],
    ["dirección", "siempreviva", [1]],
    ["email del establecimiento", "hola@cafe", [2]],
    ["teléfono", "351 4000", [1]],
    ["nombre del propietario", "maría", [2]],
    ["nombre completo del propietario", "juan pérez", [1]],
    ["apellido del propietario", "gómez", [2]],
    ["email del propietario", "maria@cafecentral", [2]],
  ])("busca por %s", (_label, query, ids) => {
    expect(filterEstablishmentsOverview(all, query).map((establishment) => establishment.id)).toEqual(ids);
  });

  it("no distingue mayúsculas ni tildes", () => {
    expect(filterEstablishmentsOverview(all, "CORDOBA").map((establishment) => establishment.id)).toEqual([1]);
    expect(filterEstablishmentsOverview(all, "cafe central").map((establishment) => establishment.id)).toEqual([2]);
    expect(filterEstablishmentsOverview(all, "MARIA GOMEZ").map((establishment) => establishment.id)).toEqual([2]);
  });

  it("al coincidir con el propietario conserva todos sus establecimientos", () => {
    const sucursal = makeOverview({ id: 4, name: "Sucursal Norte", owner: juan });

    const result = filterEstablishmentsOverview([parrilla, cafe, sucursal], "juan");

    expect(result.map((establishment) => establishment.id)).toEqual([1, 4]);
  });

  it("un establecimiento sin propietario sigue siendo buscable por sus propios datos", () => {
    expect(filterEstablishmentsOverview(all, "huérfano").map((establishment) => establishment.id)).toEqual([3]);
  });

  it("sin coincidencias devuelve una lista vacía", () => {
    expect(filterEstablishmentsOverview(all, "zzz")).toEqual([]);
  });

  it("filtrar antes de agrupar hace que los totales sumen solo lo que se ve", () => {
    const palermo = makeOverview({ id: 5, name: "Palermo", owner: juan, counts: { tables: 10 } });
    const recoleta = makeOverview({ id: 6, name: "Recoleta", owner: juan, counts: { tables: 20 } });

    const [group] = groupEstablishmentsByOwner(filterEstablishmentsOverview([palermo, recoleta], "recoleta"));

    expect(group.establishmentCount).toBe(1);
    expect(group.expandable).toBe(false);
    expect(group.totals.tables).toBe(20);
  });
});
