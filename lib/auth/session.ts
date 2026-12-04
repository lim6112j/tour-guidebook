import { randomUUID } from "node:crypto";
import { getServerSession } from "next-auth";
import { cookies } from "next/headers";
import { authOptions } from "./config";
import { upsertUser } from "@/lib/db/queries";

export const GUEST_COOKIE_NAME = "travel_guest_id";
const GUEST_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

async function authenticatedUserId(): Promise<string | null> {
  const session = await getServerSession(authOptions);
  return session?.user?.id ?? null;
}

export async function getCurrentUserId(): Promise<string | null> {
  const authenticated = await authenticatedUserId();
  if (authenticated) return authenticated;
  const cookieStore = await cookies();
  return cookieStore.get(GUEST_COOKIE_NAME)?.value ?? null;
}

export async function getOrCreateGuestUserId(): Promise<string> {
  const authenticated = await authenticatedUserId();
  if (authenticated) return authenticated;

  const cookieStore = await cookies();
  const existing = cookieStore.get(GUEST_COOKIE_NAME)?.value;
  if (existing) {
    await upsertUser({
      id: existing,
      email: `guest-${existing}@guest.local`,
      name: "게스트",
      image: null,
    });
    return existing;
  }

  const id = `guest-${randomUUID()}`;
  await upsertUser({
    id,
    email: `guest-${id}@guest.local`,
    name: "게스트",
    image: null,
  });
  cookieStore.set(GUEST_COOKIE_NAME, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NEXTAUTH_URL?.startsWith("https://") ?? false,
    path: "/",
    maxAge: GUEST_COOKIE_MAX_AGE,
  });
  return id;
}

export async function requireUserId(): Promise<string> {
  return getOrCreateGuestUserId();
}
