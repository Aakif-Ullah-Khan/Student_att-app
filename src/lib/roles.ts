export type UserRole = "teacher" | "admin";

// Default role for the app is "teacher"; "admin" is assigned via Firestore or custom claims.
export const DEFAULT_ROLE: UserRole = "teacher";

export function formatRoleLabel(role: UserRole): string {
  return role === "admin" ? "Admin" : "Teacher";
}
