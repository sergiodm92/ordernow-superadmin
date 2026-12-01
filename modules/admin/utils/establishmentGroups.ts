import type {
  EstablishmentCounts,
  EstablishmentOverview,
  EstablishmentOverviewOwner,
} from "../types/establishment";

/** The usage counts the establishments table shows, in column order. */
export const COUNT_KEYS = ["users", "tables", "products", "menus", "categories"] as const;
export type CountKey = (typeof COUNT_KEYS)[number];

/** Key of the group of establishments whose owner could not be resolved (`owner === null`). */
export const NO_OWNER_KEY = "no-owner";

export interface OwnerGroup {
  /** The owner's id (or `NO_OWNER_KEY`): stable across refetches, so it keys React rows and the expanded state. */
  key: string;
  owner: EstablishmentOverviewOwner | null;
  /** In the order the backend sent them (by name within the owner). */
  establishments: EstablishmentOverview[];
  establishmentCount: number;
  /** Each count summed over the establishments of the group. */
  totals: EstablishmentCounts;
  /**
   * Whether the table draws it as a toggle row with its establishments nested: an owner with several
   * establishments, or the group of establishments without an owner. An owner with exactly one is a flat row.
   */
  expandable: boolean;
}

const emptyCounts = (): EstablishmentCounts => ({ users: 0, tables: 0, products: 0, menus: 0, categories: 0 });

const addCounts = (total: EstablishmentCounts, counts: EstablishmentCounts): EstablishmentCounts => ({
  users: total.users + counts.users,
  tables: total.tables + counts.tables,
  products: total.products + counts.products,
  menus: total.menus + counts.menus,
  categories: total.categories + counts.categories,
});

/**
 * Groups the overview by owner. The backend already sorts by owner, so a group's establishments are
 * contiguous; groups come out in the order their owner first appears, which keeps the server's order.
 */
export const groupEstablishmentsByOwner = (establishments: EstablishmentOverview[]): OwnerGroup[] => {
  const groups = new Map<string, OwnerGroup>();

  for (const establishment of establishments) {
    const key = establishment.owner?.id ?? NO_OWNER_KEY;
    const group = groups.get(key) ?? {
      key,
      owner: establishment.owner,
      establishments: [],
      establishmentCount: 0,
      totals: emptyCounts(),
      expandable: false,
    };
    group.establishments.push(establishment);
    group.establishmentCount = group.establishments.length;
    group.totals = addCounts(group.totals, establishment.counts);
    group.expandable = group.owner === null || group.establishmentCount > 1;
    groups.set(key, group);
  }

  return Array.from(groups.values());
};

/** Lowercase and without accents, so "cordoba" finds "Córdoba". */
export const normalize = (value: string): string => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Keeps the establishments that match `query` (case and accent insensitive) in the owner's name or
 * email, or in their own name, city, address, email or phone. An owner match keeps all of that owner's
 * establishments. Apply it BEFORE grouping, so the totals of a group only add up what is shown.
 */
export const filterEstablishmentsOverview = (
  establishments: EstablishmentOverview[],
  query: string
): EstablishmentOverview[] => {
  const needle = normalize(query.trim());
  if (!needle) return establishments;

  return establishments.filter((establishment) => {
    const fields = [
      establishment.name,
      establishment.city,
      establishment.address,
      establishment.email,
      establishment.phone,
      establishment.owner?.email,
      establishment.owner?.firstName,
      establishment.owner?.lastName,
      // "juan perez" must find an owner whose first and last name are stored apart
      establishment.owner ? `${establishment.owner.firstName ?? ""} ${establishment.owner.lastName ?? ""}` : null,
    ];
    return fields.some((field) => field != null && normalize(field).includes(needle));
  });
};
