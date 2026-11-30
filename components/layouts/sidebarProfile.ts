import type { IUser } from "@/modules/auth/types/user";

type ProfileUser = Pick<IUser, "firstName" | "lastName" | "email"> | null | undefined;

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
