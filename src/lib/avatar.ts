export type AvatarProvider = "dicebear" | "ui-avatars" | "robohash" | "pravatar";

export const DEFAULT_AVATAR_PROVIDER: AvatarProvider = "dicebear";

export interface AvatarSeedInput {
  uid?: string | null;
  email?: string | null;
  name?: string | null;
  provider?: AvatarProvider;
}

/**
 * Computes 1–2 uppercase initials from a display name for offline/loading fallbacks.
 */
export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "T";
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}

/**
 * Generates a deterministic avatar URL from a stable user seed (uid, email, or name)
 * so the exact same image stays synchronized across the entire app without storing files.
 */
export function getUserAvatarUrl({
  uid,
  email,
  name,
  provider = DEFAULT_AVATAR_PROVIDER,
}: AvatarSeedInput): string {
  const rawSeed =
    uid?.trim() || email?.trim().toLowerCase() || name?.trim() || "teacher";
  const encodedSeed = encodeURIComponent(rawSeed);

  switch (provider) {
    case "ui-avatars": {
      const displayLabel = encodeURIComponent(name?.trim() || rawSeed);
      return `https://ui-avatars.com/api/?name=${displayLabel}&background=4F46E5&color=FFFFFF&rounded=true&format=png`;
    }
    case "robohash":
      return `https://robohash.org/${encodedSeed}.png?set=set1`;
    case "pravatar":
      return `https://i.pravatar.cc/300?u=${encodedSeed}`;
    case "dicebear":
    default:
      return `https://api.dicebear.com/9.x/adventurer/png?seed=${encodedSeed}&backgroundColor=eef2ff`;
  }
}
