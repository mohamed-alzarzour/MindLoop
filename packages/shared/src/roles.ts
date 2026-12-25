export type UserRoleKey = "PLAYER" | "ADMIN" | "SUPER_ADMIN";

export type Permission =
  | "game:create"
  | "game:play"
  | "report:create"
  | "report:view"
  | "report:resolve"
  | "users:read"
  | "users:manage"
  | "question:read_admin"
  | "question:create"
  | "question:edit"
  | "question:approve"
  | "question:ai_generate"
  | "category:manage"
  | "wallet:transfer_credits"
  | "payment:review"
  | "package:manage"
  | "staff:create_admin"
  | "staff:manage_admin"
  | "staff:list"
  | "settings:manage"
  | "audit:read";

export const ROLE_PERMISSIONS: Record<UserRoleKey, readonly Permission[]> = {
  PLAYER: ["game:create", "game:play", "report:create"],
  ADMIN: [
    "game:create",
    "game:play",
    "report:create",
    "report:view",
    "report:resolve",
    "users:read",
    "users:manage",
    "question:read_admin",
    "question:create",
    "question:edit",
    "question:approve",
    "question:ai_generate",
    "category:manage",
    "wallet:transfer_credits",
    "payment:review",
    "package:manage",
    "settings:manage",
  ],
  SUPER_ADMIN: [
    "game:create",
    "game:play",
    "report:create",
    "report:view",
    "report:resolve",
    "users:read",
    "users:manage",
    "question:read_admin",
    "question:create",
    "question:edit",
    "question:approve",
    "question:ai_generate",
    "category:manage",
    "wallet:transfer_credits",
    "payment:review",
    "package:manage",
    "staff:create_admin",
    "staff:manage_admin",
    "staff:list",
    "settings:manage",
    "audit:read",
  ],
};

export function hasPermission(role: UserRoleKey, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function isStaffRole(role: UserRoleKey): boolean {
  return role === "ADMIN" || role === "SUPER_ADMIN";
}
