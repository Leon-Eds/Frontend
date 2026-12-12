import type { Metadata } from "next";
import { notFound } from "next/navigation";
import LoginScreen from "@/components/auth/LoginScreen";
import { getPublicSchool } from "@/lib/public-school";

type Props = { params: Promise<{ slug: string }> };

// A school's own sign-in page, e.g. /s/kings-college: its crest, name, motto and colour
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const school = await getPublicSchool((await params).slug);
  if (!school) return { title: "LeonEd" };
  const title = `${school.name} · Sign in`;
  const description = school.motto || `Sign in to ${school.name} on LeonEd.`;
  return {
    title,
    description,
    icons: school.logoUrl ? { icon: school.logoUrl, apple: school.logoUrl } : undefined,
    // Link previews when the school shares its link on WhatsApp and the like
    openGraph: { title, description, images: school.logoUrl ? [{ url: school.logoUrl }] : undefined },
  };
}

export default async function SchoolLoginPage({ params }: Props) {
  const school = await getPublicSchool((await params).slug);
  if (!school) notFound();
  return <LoginScreen school={school} />;
}
