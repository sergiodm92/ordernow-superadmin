import type {
  EstablishmentCounts,
  EstablishmentMember,
  EstablishmentMemberPlan,
  EstablishmentMemberRole,
  EstablishmentOverview,
  EstablishmentOverviewOwner,
  EstablishmentOverviewWithMembers,
} from "@/modules/admin/types/establishment";

/** An owner as GET /establishments/overview returns it. */
export const makeOverviewOwner = (overrides: Partial<EstablishmentOverviewOwner> = {}): EstablishmentOverviewOwner => ({
  id: "3f2b8c1e-6d4a-4f7b-9a0e-1c2d3e4f5a6b",
  firstName: "Juan",
  lastName: "Pérez",
  email: "juan@laparrilla.com",
  ...overrides,
});

export const makeCounts = (overrides: Partial<EstablishmentCounts> = {}): EstablishmentCounts => ({
  users: 4,
  tables: 12,
  products: 38,
  menus: 3,
  categories: 6,
  ...overrides,
});

/** One row of GET /establishments/overview (PlatformEstablishmentOverviewDto). `counts` merges over the defaults. */
export const makeOverview = (
  overrides: Partial<Omit<EstablishmentOverview, "counts">> & { counts?: Partial<EstablishmentCounts> } = {}
): EstablishmentOverview => {
  const { counts, ...rest } = overrides;
  return {
    id: 12,
    name: "La Parrilla de Juan",
    address: "Calle 7 1234",
    city: "La Plata",
    phone: "+54-221-4567890",
    email: "contacto@laparrilla.com",
    owner: makeOverviewOwner(),
    counts: makeCounts(counts),
    ...rest,
  };
};

/** The plan that comes with an owner row of GET /establishments/overview?includeMembers=true. */
export const makeMemberPlan = (overrides: Partial<EstablishmentMemberPlan> = {}): EstablishmentMemberPlan => ({
  planType: "PRO",
  displayName: "Pro",
  status: "ACTIVE",
  paymentProvider: null,
  ...overrides,
});

export const memberRole = (name: string, level = 7): EstablishmentMemberRole => ({
  id: `role-${name}`,
  name,
  level,
  isDefault: false,
});

/** A staff member as `includeMembers=true` returns it (a waiter with a verified account, and no plan). */
export const makeMember = (overrides: Partial<EstablishmentMember> = {}): EstablishmentMember => ({
  id: "m-ana",
  firstName: "Ana",
  lastName: "García",
  email: "ana@example.com",
  phoneNumber: null,
  isEmailVerified: true,
  accountLocked: false,
  accountEnabled: true,
  isOwner: false,
  roles: [memberRole("ROLE_WAITER")],
  plan: null,
  ...overrides,
});

/** The owner of an establishment as a member: `isOwner`, a ROLE_ADMIN and the plan of the account. */
export const makeOwnerMember = (overrides: Partial<EstablishmentMember> = {}): EstablishmentMember =>
  makeMember({
    id: "m-juan",
    firstName: "Juan",
    lastName: "Pérez",
    email: "juan@laparrilla.com",
    isOwner: true,
    roles: [memberRole("ROLE_ADMIN", 3)],
    plan: makeMemberPlan(),
    ...overrides,
  });

/** One item of GET /establishments/overview?includeMembers=true: an overview row plus its members. */
export const makeOverviewWithMembers = (
  overrides: Partial<Omit<EstablishmentOverviewWithMembers, "counts">> & { counts?: Partial<EstablishmentCounts> } = {}
): EstablishmentOverviewWithMembers => {
  const { members = [makeOwnerMember()], ...rest } = overrides;
  return { ...makeOverview(rest), members };
};
