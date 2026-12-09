import type {
  EstablishmentCounts,
  EstablishmentMember,
  EstablishmentPlatformDetail,
  PlatformDetailActivity,
  PlatformDetailCounts,
  PlatformDetailEstablishment,
  PlatformDetailOwner,
  PlatformDetailPayments,
  PlatformDetailPlan,
  PlatformDetailSettings,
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
  assignedPlanCoveredUntil: null,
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

// ---- GET /establishments/{id}/platform-detail (PlatformEstablishmentDetailDto) ----

export const makeDetailEstablishment = (overrides: Partial<PlatformDetailEstablishment> = {}): PlatformDetailEstablishment => ({
  id: 12,
  name: "La Parrilla de Juan",
  country: "Argentina",
  state: "Buenos Aires",
  city: "La Plata",
  address: "Calle 7 1234",
  phone: "+54 221 456-7890",
  email: "contacto@laparrilla.com",
  userOwnerId: "owner-juan",
  checkoutMode: "POST_PAID",
  description: "Parrilla de campo.\nCortes madurados.",
  website: "https://laparrilla.example.com",
  cuisineType: "Parrilla argentina",
  capacity: 80,
  openingHours: "Lun a Vie 12:00-23:00\nSáb 12:00-01:00",
  deliveryRadius: 5,
  acceptsReservations: true,
  hasWifi: true,
  hasParking: false,
  acceptsCards: true,
  profileImageUrl: null,
  menuBannerUrl: null,
  theme: null,
  notifyNewOrders: true,
  notifyCancelledOrders: true,
  notifyReservations: false,
  notifyLowStock: false,
  notifyDailyReports: true,
  floorPlans: [
    { floor: 1, label: "Salón principal", imageURL: "" },
    { floor: 2, label: "Terraza", imageURL: "" },
  ],
  createdAt: "2026-03-10T15:00:00.000Z",
  ...overrides,
});

export const makeDetailOwner = (overrides: Partial<PlatformDetailOwner> = {}): PlatformDetailOwner => ({
  id: "owner-juan",
  firstName: "Juan",
  lastName: "Pérez",
  email: "juan@laparrilla.com",
  phoneNumber: "+54 9 221 555-0001",
  roles: [{ name: "ROLE_ADMIN", level: 3 }],
  ...overrides,
});

export const makeDetailCounts = (overrides: Partial<PlatformDetailCounts> = {}): PlatformDetailCounts => ({
  users: 4,
  tables: 12,
  products: 38,
  menus: 3,
  categories: 6,
  optionGroups: 5,
  promotions: 2,
  diners: 140,
  ...overrides,
});

/** A PRO plan in good standing: usage under every limit, one limit unlimited. */
export const makeDetailPlan = (overrides: Partial<PlatformDetailPlan> = {}): PlatformDetailPlan => ({
  planType: "PRO",
  displayName: "Profesional",
  status: "ACTIVE",
  paymentProvider: "MERCADO_PAGO",
  assignedPlanCoveredUntil: null,
  effectivePlanType: "PRO",
  deliveryEnabled: true,
  usage: { menuItems: 12, tables: 40, employees: 4, categories: 6, optionGroups: 5, promotions: 2 },
  limits: { menuItems: 100, tables: 50, employees: 30, categories: -1, optionGroups: 20, promotions: 10 },
  ...overrides,
});

export const makeDetailSettings = (overrides: Partial<PlatformDetailSettings> = {}): PlatformDetailSettings => ({
  timezone: "America/Argentina/Buenos_Aires",
  currency: "ARS",
  language: "es",
  ingredientMode: "BASIC",
  requireOpenRegister: true,
  allowSeparateServing: false,
  deliveryOrdersEnabled: true,
  deliveryFee: 1500,
  deliveryPausedUntil: null,
  brandName: "La Parrilla",
  hasTransferData: true,
  ...overrides,
});

export const makeDetailPayments = (overrides: Partial<PlatformDetailPayments> = {}): PlatformDetailPayments => ({
  mercadoPago: { connected: true, liveMode: true, connectedAt: "2026-04-01T12:00:00.000Z", needsReconnect: false },
  modo: { connected: false, liveMode: null, connectedAt: null, needsReconnect: false },
  ...overrides,
});

export const makeDetailActivity = (overrides: Partial<PlatformDetailActivity> = {}): PlatformDetailActivity => ({
  lastOrderAt: "2026-11-30T20:15:00.000Z",
  orders24h: 18,
  orders30d: 540,
  sales24h: 245300.5,
  sales30d: 6120450,
  currency: "ARS",
  ...overrides,
});

/** A complete detail (every block loaded, an owner and one staff member); each block can be overridden, `null` included. */
export const makePlatformDetail = (overrides: Partial<EstablishmentPlatformDetail> = {}): EstablishmentPlatformDetail => ({
  establishment: makeDetailEstablishment(),
  owner: makeDetailOwner(),
  counts: makeDetailCounts(),
  members: [makeOwnerMember(), makeMember({ id: "m-ana", phoneNumber: "+54 9 221 555-0002" })],
  plan: makeDetailPlan(),
  settings: makeDetailSettings(),
  payments: makeDetailPayments(),
  activity: makeDetailActivity(),
  warnings: [],
  ...overrides,
});
