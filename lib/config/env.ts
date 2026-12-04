export function isProductionRuntime(): boolean {
  return process.env.NODE_ENV === "production" && process.env.NEXT_PHASE !== "phase-production-build";
}

export function getDatabaseUrl(): string {
  const value = process.env.DATABASE_URL;
  if (!value) {
    if (isProductionRuntime()) throw new Error("DATABASE_URL is required in production");
    return "postgres://travel_test:travel_test@127.0.0.1:55432/travel_test";
  }
  return value;
}
