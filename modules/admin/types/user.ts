import { Schemas } from "@/types/api";

// What GET /users/all, GET /users/search and GET /users/{id} return (it is not the composite
// auth/types/user.ts IUser, which is a hand-mapped shape built only from the login response).
export type AdminUser = Schemas["UserResponseDto"];
