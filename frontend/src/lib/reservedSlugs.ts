export const RESERVED_SLUGS = new Set([
  "admin", "api", "auth", "login", "logout", "signup", "register",
  "dashboard", "settings", "profile", "account", "billing",
  "www", "app", "static", "assets", "public", "media", "cdn",
  "support", "help", "docs", "about", "contact", "pricing",
  "blog", "careers", "terms", "privacy", "legal",
  "sign", "estimate", "portfolio", "testimonials",
]);

export function isReservedSlug(slug: string): boolean {
  return RESERVED_SLUGS.has(slug.toLowerCase());
}

export function validateTenantSlug(slug: string): { valid: boolean; error?: string; reason?: string } {
  if (!slug) return { valid: false, error: "Slug is required", reason: "Slug is required" };
  if (slug.length < 3) return { valid: false, error: "Slug must be at least 3 characters", reason: "Slug must be at least 3 characters" };
  if (slug.length > 60) return { valid: false, error: "Slug must be at most 60 characters", reason: "Slug must be at most 60 characters" };
  if (!/^[a-z0-9-]+$/.test(slug)) return { valid: false, error: "Slug may only contain lowercase letters, numbers, and hyphens", reason: "Slug may only contain lowercase letters, numbers, and hyphens" };
  if (isReservedSlug(slug)) return { valid: false, error: "This name is reserved", reason: "This name is reserved" };
  return { valid: true };
}
