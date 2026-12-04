import { NextRequest, NextResponse } from "next/server";
import { requireUserId } from "@/lib/auth/session";
import { apiError } from "@/lib/api/errors";
import { readJsonBody } from "@/lib/api/body";
import { createTripGeneration, listUserTrips } from "@/lib/trips/service";

export async function GET(_request: NextRequest) {
  try {
    const userId = await requireUserId();
    return NextResponse.json(await listUserTrips(userId));
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await requireUserId();
    const body = await readJsonBody(request);
    const result = await createTripGeneration(body, userId);
    return NextResponse.json(result, { status: result.reusedTripId ? 200 : 201 });
  } catch (error) {
    return apiError(error);
  }
}
