/** Anything with a name and an email: the logged-in user, or an owner whose names may be missing (null). */
type ProfileUser = { firstName?: string | null; lastName?: string | null; email?: string | null } | null | undefined;

export const getUserInitials = (user: ProfileUser): string => {
  if (user?.firstName) {
    return (user.firstName.charAt(0) + (user.lastName?.charAt(0) || "")).toUpperCase();
  }
  return user?.email?.charAt(0).toUpperCase() || "U";
};

export const getUserDisplayName = (user: ProfileUser): string => {
  if (user?.firstName) {
    return `${user.firstName}${user.lastName ? ` ${user.lastName}` : ""}`;
  }
  return user?.email || "Usuario";
};

/** Everyone inside the panel is a superadmin (useRequireAuth guarantees it), so the role is fixed. */
export const USER_ROLE_LABEL = "Superadmin";
