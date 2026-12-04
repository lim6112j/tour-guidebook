import { upsertUser } from "@/lib/db/queries";

export async function provisionAuthUser(profile: {
  id?: string | null;
  email?: string | null;
  name?: string | null;
  image?: string | null;
}): Promise<void> {
  if (!profile.id || !profile.email) throw new Error("Google profile is missing an id or email");
  await upsertUser({
    id: profile.id,
    email: profile.email,
    name: profile.name,
    image: profile.image,
  });
}
