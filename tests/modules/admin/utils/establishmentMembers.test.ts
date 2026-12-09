import { describe, expect, it } from "vitest";
import {
  NO_OPEN_GROUPS,
  UNASSIGNED_GROUP_KEY,
  buildMemberGroups,
  collapseGroups,
  expandGroups,
  filterMemberGroups,
  isGroupOpen,
  matchesRoleAndStatus,
  memberGroupKey,
  memberPlanToSubscription,
  memberToAdminUser,
  toggleGroup,
  type UserFilters,
} from "@/modules/admin/utils/establishmentMembers";
import {
  makeMember,
  makeMemberPlan,
  makeOverviewOwner,
  makeOverviewWithMembers,
  makeOwnerMember,
  memberRole,
} from "../../../helpers/establishments";

const NO_FILTERS: UserFilters = { query: "", role: "", status: "" };

const juan = makeOwnerMember();
const marta = makeOwnerMember({
  id: "m-marta",
  firstName: "Marta",
  lastName: "Multi",
  email: "marta@example.com",
  roles: [memberRole("ROLE_MULTI_ADMIN", 2)],
});
const ownerOf = (member: typeof juan) => makeOverviewOwner({ id: member.id, firstName: member.firstName, lastName: member.lastName, email: member.email });

// Marta owns three establishments (she is a member of each); Juan owns one and has two staff
const parrilla = makeOverviewWithMembers({
  id: 1,
  name: "La Parrilla",
  owner: ownerOf(juan),
  members: [juan, makeMember({ id: "m-ana", firstName: "Ana", lastName: "García", email: "ana@example.com" }), makeMember({ id: "m-beto", firstName: "Beto", lastName: "Pérez", email: "beto@example.com", roles: [memberRole("ROLE_CASHIER")] })],
});
const sucursal = (id: number) =>
  makeOverviewWithMembers({
    id,
    name: `Sucursal ${id}`,
    owner: ownerOf(marta),
    members: [marta, makeMember({ id: `m-staff-${id}`, firstName: "Lola", lastName: `Cocina ${id}`, email: `lola${id}@example.com`, roles: [memberRole("ROLE_TICKET_HANDLER")] })],
  });
const overview = [parrilla, sucursal(2), sucursal(3), sucursal(4)];

describe("buildMemberGroups", () => {
  it("arma un grupo por establecimiento, en el orden del servidor, con su dueño", () => {
    const groups = buildMemberGroups(overview);

    expect(groups.map((group) => group.key)).toEqual(["establishment-1", "establishment-2", "establishment-3", "establishment-4"]);
    expect(groups[0].key).toBe(memberGroupKey(1));
    expect(groups[0].establishment).toMatchObject({ id: 1, name: "La Parrilla", city: "La Plata" });
    expect(groups[0].establishment).not.toHaveProperty("members");
    expect(groups[0].owner).toEqual(ownerOf(juan));
    expect(groups[0].totalMembers).toBe(3);
  });

  it("conserva el orden de los miembros: primero el dueño, después el personal", () => {
    const [group] = buildMemberGroups([parrilla]);

    expect(group.members.map(({ member }) => member.id)).toEqual(["m-juan", "m-ana", "m-beto"]);
    expect(group.members[0].member.isOwner).toBe(true);
  });

  it("el dueño de varios establecimientos aparece en cada uno, con la cuenta total de los que tiene", () => {
    const groups = buildMemberGroups(overview);

    const martaRows = groups.flatMap((group) => group.members).filter(({ member }) => member.id === "m-marta");
    expect(martaRows).toHaveLength(3);
    expect(martaRows.every(({ establishmentsCount }) => establishmentsCount === 3)).toBe(true);
    // Juan tiene uno solo
    expect(groups[0].members[0].establishmentsCount).toBe(1);
  });

  it("el personal no es dueño de nada: su cuenta es 0", () => {
    const [group] = buildMemberGroups([parrilla]);

    expect(group.members.slice(1).map(({ establishmentsCount }) => establishmentsCount)).toEqual([0, 0]);
  });

  it("la cuenta de establecimientos sale de TODO el overview, no de lo que deja un filtro", () => {
    const groups = filterMemberGroups(buildMemberGroups(overview), { ...NO_FILTERS, query: "Cocina 2" });

    expect(groups.map((group) => group.key)).toEqual(["establishment-2"]);
    // Del establecimiento 2 solo queda Lola: Marta no coincide con la búsqueda
    expect(groups[0].members.map(({ member }) => member.id)).toEqual(["m-staff-2"]);

    const withOwner = filterMemberGroups(buildMemberGroups(overview), { ...NO_FILTERS, query: "marta" });
    expect(withOwner.flatMap((group) => group.members).every(({ establishmentsCount }) => establishmentsCount === 3)).toBe(true);
  });

  it("si el establecimiento nombra a su dueño pero la lista no lo trae como miembro, igual cuenta ese dueño", () => {
    // Dos establecimientos nombran a Juan: es su cuenta, aunque en el primero no figure como miembro
    const groups = buildMemberGroups([
      makeOverviewWithMembers({ id: 9, owner: ownerOf(juan), members: [makeMember({ id: "m-x" })] }),
      makeOverviewWithMembers({ id: 10, owner: ownerOf(juan), members: [juan] }),
    ]);

    expect(groups[1].members[0].establishmentsCount).toBe(2);
  });

  it("un establecimiento sin dueño resuelto (owner null) no rompe nada", () => {
    const groups = buildMemberGroups([makeOverviewWithMembers({ id: 5, owner: null, members: [makeMember()] })]);

    expect(groups[0].owner).toBeNull();
    expect(groups[0].members).toHaveLength(1);
  });

  it("sin establecimientos no hay grupos", () => {
    expect(buildMemberGroups([])).toEqual([]);
  });
});

describe("filterMemberGroups", () => {
  const groups = buildMemberGroups(overview);

  it("sin filtros devuelve todos los grupos con todos sus miembros", () => {
    const result = filterMemberGroups(groups, NO_FILTERS);

    expect(result).toHaveLength(4);
    expect(result[0].members).toHaveLength(3);
  });

  it("busca por nombre, ignorando mayúsculas y tildes", () => {
    const result = filterMemberGroups(groups, { ...NO_FILTERS, query: "garcia" });

    expect(result).toHaveLength(1);
    expect(result[0].members.map(({ member }) => member.id)).toEqual(["m-ana"]);
  });

  it("busca por nombre y apellido juntos", () => {
    const result = filterMemberGroups(groups, { ...NO_FILTERS, query: "ana garcía" });

    expect(result.flatMap((group) => group.members).map(({ member }) => member.id)).toEqual(["m-ana"]);
  });

  it("busca por email", () => {
    const result = filterMemberGroups(groups, { ...NO_FILTERS, query: "LOLA3@" });

    expect(result.map((group) => group.key)).toEqual(["establishment-3"]);
  });

  it("no busca en el nombre del establecimiento", () => {
    expect(filterMemberGroups(groups, { ...NO_FILTERS, query: "sucursal" })).toEqual([]);
  });

  it("descarta los grupos que quedan vacíos y mantiene el total sin filtrar de los que quedan", () => {
    const result = filterMemberGroups(groups, { ...NO_FILTERS, query: "beto" });

    expect(result.map((group) => group.key)).toEqual(["establishment-1"]);
    expect(result[0].members).toHaveLength(1);
    expect(result[0].totalMembers).toBe(3);
  });

  it("el dueño de varios establecimientos sale en todos los grupos donde cumple el filtro", () => {
    const result = filterMemberGroups(groups, { ...NO_FILTERS, query: "marta" });

    expect(result.map((group) => group.key)).toEqual(["establishment-2", "establishment-3", "establishment-4"]);
    expect(result.every((group) => group.members.length === 1 && group.members[0].member.id === "m-marta")).toBe(true);
  });

  it("filtra por rol", () => {
    const result = filterMemberGroups(groups, { ...NO_FILTERS, role: "ROLE_CASHIER" });

    expect(result.flatMap((group) => group.members).map(({ member }) => member.id)).toEqual(["m-beto"]);
  });

  it("filtra por estado de la cuenta", () => {
    const withIssues = buildMemberGroups([
      makeOverviewWithMembers({
        id: 1,
        members: [
          juan,
          makeMember({ id: "m-lock", firstName: "Lock", accountLocked: true }),
          makeMember({ id: "m-off", firstName: "Off", accountEnabled: false }),
          makeMember({ id: "m-new", firstName: "New", isEmailVerified: false }),
        ],
      }),
    ]);

    const idsFor = (status: UserFilters["status"]) =>
      filterMemberGroups(withIssues, { ...NO_FILTERS, status })
        .flatMap((group) => group.members)
        .map(({ member }) => member.id);

    expect(idsFor("locked")).toEqual(["m-lock"]);
    expect(idsFor("disabled")).toEqual(["m-off"]);
    expect(idsFor("unverified")).toEqual(["m-new"]);
    expect(idsFor("verified")).toEqual(["m-juan"]);
  });

  it("combina búsqueda, rol y estado: tienen que cumplirse los tres", () => {
    const result = filterMemberGroups(groups, { query: "pérez", role: "ROLE_CASHIER", status: "verified" });

    expect(result.flatMap((group) => group.members).map(({ member }) => member.id)).toEqual(["m-beto"]);
    expect(filterMemberGroups(groups, { query: "pérez", role: "ROLE_WAITER", status: "verified" })).toEqual([]);
  });

  it("no modifica los grupos que recibe", () => {
    filterMemberGroups(groups, { ...NO_FILTERS, query: "beto" });

    expect(groups[0].members).toHaveLength(3);
  });
});

describe("matchesRoleAndStatus", () => {
  const user = { roles: [{ name: "ROLE_USER" }], accountLocked: false, accountEnabled: true, isEmailVerified: true };

  it("sin filtros deja pasar a cualquiera", () => {
    expect(matchesRoleAndStatus(user, { role: "", status: "" })).toBe(true);
  });

  it("usa lo mismo que la tabla para el estado (el peor gana)", () => {
    expect(matchesRoleAndStatus({ ...user, accountLocked: true, accountEnabled: false }, { role: "", status: "locked" })).toBe(true);
    expect(matchesRoleAndStatus({ ...user, accountLocked: true, accountEnabled: false }, { role: "", status: "disabled" })).toBe(false);
  });

  it("un rol que la cuenta no tiene no pasa", () => {
    expect(matchesRoleAndStatus(user, { role: "ROLE_ADMIN", status: "" })).toBe(false);
  });
});

describe("grupos abiertos", () => {
  it("sin búsqueda están abiertos solo los que se abrieron a mano", () => {
    const open = toggleGroup(NO_OPEN_GROUPS, "establishment-1", false);

    expect(isGroupOpen("establishment-1", open, false)).toBe(true);
    expect(isGroupOpen("establishment-2", open, false)).toBe(false);
    expect(isGroupOpen("establishment-1", toggleGroup(open, "establishment-1", false), false)).toBe(false);
  });

  it("con una búsqueda activa se abren solos todos los que tienen coincidencias", () => {
    expect(isGroupOpen("establishment-1", NO_OPEN_GROUPS, true)).toBe(true);
    expect(isGroupOpen(UNASSIGNED_GROUP_KEY, NO_OPEN_GROUPS, true)).toBe(true);
  });

  it("con una búsqueda activa se puede cerrar uno, y no toca lo abierto a mano antes de buscar", () => {
    const manual = toggleGroup(NO_OPEN_GROUPS, "establishment-2", false);
    const closed = toggleGroup(manual, "establishment-1", true);

    expect(isGroupOpen("establishment-1", closed, true)).toBe(false);
    expect(isGroupOpen("establishment-3", closed, true)).toBe(true);
    // Al borrar la búsqueda vuelve lo que estaba abierto a mano
    expect(isGroupOpen("establishment-2", closed, false)).toBe(true);
    expect(isGroupOpen("establishment-1", closed, false)).toBe(false);
  });

  it("expandir y contraer todo abren y cierran las claves dadas, con o sin búsqueda", () => {
    const keys = ["establishment-1", "establishment-2", UNASSIGNED_GROUP_KEY];
    const opened = expandGroups(NO_OPEN_GROUPS, keys);
    for (const searching of [false, true]) {
      expect(keys.every((key) => isGroupOpen(key, opened, searching))).toBe(true);
    }

    const closed = collapseGroups(opened, keys);
    for (const searching of [false, true]) {
      expect(keys.some((key) => isGroupOpen(key, closed, searching))).toBe(false);
    }
  });

  it("contraer todo no cierra los grupos que no estaban en la lista (los que un filtro oculta)", () => {
    const opened = expandGroups(NO_OPEN_GROUPS, ["establishment-1", "establishment-2"]);
    const closed = collapseGroups(opened, ["establishment-1"]);

    expect(isGroupOpen("establishment-1", closed, false)).toBe(false);
    expect(isGroupOpen("establishment-2", closed, false)).toBe(true);
  });
});

describe("memberPlanToSubscription", () => {
  it("lleva el plan del dueño a lo que lee el diálogo de plan", () => {
    const plan = makeMemberPlan({ planType: "BASIC", displayName: "Básico", status: "PAST_DUE", paymentProvider: "STRIPE" });

    expect(memberPlanToSubscription(plan)).toEqual({
      plan: { planType: "BASIC", displayName: "Básico" },
      status: "PAST_DUE",
      paymentProvider: "STRIPE",
      assignedPlanCoveredUntil: null,
    });
  });

  it("lleva hasta cuándo cubre un plan asignado al dueño, tal como lo manda el backend", () => {
    const plan = makeMemberPlan({ assignedPlanCoveredUntil: "2026-12-20T12:00:00.000Z" });

    expect(memberPlanToSubscription(plan)?.assignedPlanCoveredUntil).toBe("2026-12-20T12:00:00.000Z");
  });

  it("el personal no tiene plan", () => {
    expect(memberPlanToSubscription(null)).toBeUndefined();
  });
});

describe("memberToAdminUser", () => {
  it("devuelve la misma cuenta que daría la lista: id, datos, estado y roles", () => {
    const member = makeMember({ id: "m-1", phoneNumber: "+54 11 5555", isEmailVerified: false, accountLocked: true, accountEnabled: false });

    const user = memberToAdminUser(member);

    expect(user).toMatchObject({
      id: "m-1",
      email: "ana@example.com",
      firstName: "Ana",
      lastName: "García",
      phoneNumber: "+54 11 5555",
      isEmailVerified: false,
      accountLocked: true,
      accountEnabled: false,
    });
    expect(user.roles).toEqual([expect.objectContaining({ id: "role-ROLE_WAITER", name: "ROLE_WAITER", level: 7, isDefault: false, permissions: [] })]);
  });
});
