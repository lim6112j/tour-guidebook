import { NextResponse } from "next/server";
import { ZodError } from "zod";
import {
  ConflictError,
  NotFoundError,
  PayloadTooLargeError,
  QuotaExceededError,
  UnauthorizedError,
  ValidationError,
} from "@/lib/trips/errors";

export function apiError(error: unknown): NextResponse {
  if (error instanceof ValidationError || error instanceof ZodError) {
    return NextResponse.json({ error: "입력값이 올바르지 않습니다." }, { status: 400 });
  }
  if (error instanceof UnauthorizedError) {
    return NextResponse.json({ error: error.message }, { status: 401 });
  }
  if (error instanceof NotFoundError) {
    return NextResponse.json({ error: error.message }, { status: 404 });
  }
  if (error instanceof PayloadTooLargeError) {
    return NextResponse.json({ error: error.message }, { status: 413 });
  }
  if (error instanceof ConflictError) {
    return NextResponse.json({ error: error.message }, { status: 409 });
  }
  if (error instanceof QuotaExceededError) {
    return NextResponse.json({ error: error.message }, { status: 429 });
  }
  console.error("Unhandled API error", error instanceof Error ? error.name : "unknown");
  return NextResponse.json({ error: "요청을 처리하지 못했습니다." }, { status: 500 });
}
