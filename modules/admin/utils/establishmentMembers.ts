import type { AdminUser } from "../types/user";
import type {
  EstablishmentMember,
  EstablishmentMemberPlan,
  EstablishmentOverviewOwner,
  EstablishmentOverviewWithMembers,
} from "../types/establishment";
import type { SubscriptionSummary } from "../types/subscription";
import { accountStatus, type AccountStatusKey } from "./accountStatus";
import { normalize } from "./establishmentGroups";

/** Key of the group that holds the accounts that belong to no establishment. */
export const UNASSIGNED_GROUP_KEY = "unassigned";

export const memberGroupKey = (establishmentId: number): string => `establishment-${establishmentId}`;

/** One member of an establishment, with what the table needs to know about the account across the platform. */
export interface MemberEntry {
  member: EstablishmentMember;
  /**
   * How many establishments this account owns, counted over the WHOLE overview (not only over what a filter
   * leaves): the same owner is a member of each of them. 0 for staff, who belong to a single establishment.
   */
  establishmentsCount: number;
}

export interface MemberGroup {
  /** `establishment-<id>`: stable across refetches, so it keys React rows and the open state. */
  key: string;
  establishment: Omit<EstablishmentOverviewWithMembers, "members">;
  owner: EstablishmentOverviewOwner | null;
  /** The members that pass the filters, in the order the backend sent them (the owner first, then staff by name). */
  members: MemberEntry[];
  /** The members of the establishment before any filter: "2 de 10 personas" while a filter is on. */
  totalMembers: number;
}

/**
 * The establishments that each account owns, over the whole overview. The owner of an establishment is
 * the member flagged `isOwner` (or, failing that, the `owner` the establishment names).
 */
const countOwnedEstablishments = (overview: readonly EstablishmentOverviewWithMembers[]): Map<string, number> => {
  const owned = new Map<string, number>();

  for (const establishment of overview) {
    const ownerIds = new Set<string>();
    if (establishment.owner) ownerIds.add(establishment.owner.id);
    for (const member of establishment.members) if (member.isOwner) ownerIds.add(member.id);
    ownerIds.forEach((id) => owned.set(id, (owned.get(id) ?? 0) + 1));
  }

  return owned;
};

/**
 * One group per establishment, in the order the backend sent them. An owner of several establishments
 * stays in each of them (each is a real membership), flagged with how many they own.
 */
export const buildMemberGroups = (overview: readonly EstablishmentOverviewWithMembers[]): MemberGroup[] => {
  const owned = countOwnedEstablishments(overview);

  return overview.map(({ members, ...establishment }) => ({
    key: memberGroupKey(establishment.id),
    establishment,
    owner: establishment.owner,
    members: members.map((member) => ({
      member,
      establishmentsCount: member.isOwner ? (owned.get(member.id) ?? 1) : 0,
    })),
    totalMembers: members.length,
  }));
};

export interface UserFilters {
  /** Free text over name and email; empty means no search. */
  query: string;
  /** A role name (`ROLE_WAITER`); empty means every role. */
  role: string;
  /** A state of the account; empty means every state. */
  status: AccountStatusKey | "";
}

type FilterableUser = Pick<AdminUser, "accountLocked" | "accountEnabled" | "isEmailVerified"> & {
  roles: readonly { name: string }[];
};

/** The role and the state filters, which the backend does not offer: they narrow what is already loaded. */
export const matchesRoleAndStatus = (user: FilterableUser, { role, status }: Pick<UserFilters, "role" | "status">): boolean =>
  (role === "" || user.roles.some((userRole) => userRole.name === role)) &&
  (status === "" || accountStatus(user).key === status);

const matchesQuery = (member: Pick<EstablishmentMember, "firstName" | "lastName" | "email">, needle: string): boolean =>
  [member.firstName, member.lastName, `${member.firstName} ${member.lastName}`, member.email].some((field) =>
    normalize(field).includes(needle)
  );

/**
 * Narrows the members of every group by the search text (case and accent insensitive, over name and email),
 * the role and the state, and drops the groups that end up empty. A group keeps its `totalMembers`.
 */
export const filterMemberGroups = (groups: readonly MemberGroup[], filters: UserFilters): MemberGroup[] => {
  const needle = normalize(filters.query.trim());
  if (needle === "" && filters.role === "" && filters.status === "") return [...groups];

  return groups
    .map((group) => ({
      ...group,
      members: group.members.filter(
        ({ member }) => (needle === "" || matchesQuery(member, needle)) && matchesRoleAndStatus(member, filters)
      ),
    }))
    .filter((group) => group.members.length > 0);
};

/** Which groups are open: the ones opened by hand, and (while searching) the ones collapsed by hand. */
export interface OpenGroups {
  expanded: ReadonlySet<string>;
  collapsedWhileSearching: ReadonlySet<string>;
}

export const NO_OPEN_GROUPS: OpenGroups = { expanded: new Set(), collapsedWhileSearching: new Set() };

/**
 * While a search is active every group that has a match is open on its own (that is the point of searching),
 * and the admin can still close one; otherwise only the groups opened by hand are open.
 */
export const isGroupOpen = (key: string, open: OpenGroups, searching: boolean): boolean =>
  searching ? !open.collapsedWhileSearching.has(key) : open.expanded.has(key);

const flip = (keys: ReadonlySet<string>, key: string): Set<string> => {
  const next = new Set(keys);
  if (!next.delete(key)) next.add(key);
  return next;
};

export const toggleGroup = (open: OpenGroups, key: string, searching: boolean): OpenGroups =>
  searching
    ? { ...open, collapsedWhileSearching: flip(open.collapsedWhileSearching, key) }
    : { ...open, expanded: flip(open.expanded, key) };

/**
 * Opens every group of `keys`. It sets both kinds of state, so it works the same while a search is active
 * (nothing is collapsed any more) and when it is not (they all are in `expanded`).
 */
export const expandGroups = (open: OpenGroups, keys: readonly string[]): OpenGroups => ({
  expanded: new Set(Array.from(open.expanded).concat(keys)),
  collapsedWhileSearching: new Set(),
});

/** Closes every group of `keys`, with or without a search active. */
export const collapseGroups = (open: OpenGroups, keys: readonly string[]): OpenGroups => ({
  expanded: new Set(Array.from(open.expanded).filter((key) => !keys.includes(key))),
  collapsedWhileSearching: new Set(keys),
});

/** The plan an owner row shows and the plan dialog starts from; undefined for staff (their limits come from the owner's plan). */
export const memberPlanToSubscription = (plan: EstablishmentMemberPlan | null): SubscriptionSummary | undefined =>
  plan
    ? {
        plan: { planType: plan.planType, displayName: plan.displayName },
        status: plan.status,
        paymentProvider: plan.paymentProvider,
        assignedPlanCoveredUntil: plan.assignedPlanCoveredUntil,
      }
    : undefined;

/**
 * A member as the dialogs of the users page expect an account (edit, delete, change role): the same
 * `AdminUser` the flat list gives them. What a member does not carry (login times, two-factor flag, role
 * permissions...) is filled with an empty value: no dialog reads it.
 */
export const memberToAdminUser = (member: EstablishmentMember): AdminUser => ({
  id: member.id,
  email: member.email,
  firstName: member.firstName,
  lastName: member.lastName,
  phoneNumber: member.phoneNumber,
  isEmailVerified: member.isEmailVerified,
  accountLocked: member.accountLocked,
  accountEnabled: member.accountEnabled,
  imageUrl: null,
  lastLogin: null,
  is2faEnabled: false,
  sessionTimeoutMinutes: null,
  lastPasswordChangeAt: null,
  createdAt: null,
  updatedAt: null,
  roles: member.roles.map((role) => ({
    id: role.id,
    name: role.name,
    level: role.level,
    isDefault: role.isDefault,
    description: "",
    permissions: [],
    createdAt: null,
    updatedAt: null,
  })),
});
