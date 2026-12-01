import type {
  EstablishmentCounts,
  EstablishmentOverview,
  EstablishmentOverviewOwner,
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
