import { API_BASE_URL } from "./api";

/** What anyone may see about a school before signing in (GET /school/public/:slug) */
export interface PublicSchool {
  name: string;
  slug: string;
  logoUrl: string;
  motto: string;
  city: string;
  state: string;
  primaryColor: string;
}

/** Look a school up by its link name; null when there is no active school with that name */
export async function getPublicSchool(slug: string): Promise<PublicSchool | null> {
  if (!/^[a-z0-9-]{1,200}$/i.test(slug)) return null;
  try {
    const res = await fetch(`${API_BASE_URL}/school/public/${encodeURIComponent(slug.toLowerCase())}`, {
      next: { revalidate: 300 },
    });
    if (!res.ok) return null;
    const body = await res.json();
    return (body?.data as PublicSchool) || null;
  } catch {
    return null;
  }
}
