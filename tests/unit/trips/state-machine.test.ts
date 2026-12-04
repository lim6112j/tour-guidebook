import { describe, expect, it } from "vitest";
import { assertTransition } from "@/lib/trips/state-machine";

describe("assertTransition", () => {
  it("allows forward generation transitions", () => {
    expect(() => assertTransition("researching", "composing")).not.toThrow();
    expect(() => assertTransition("generating_images", "ready_with_warnings")).not.toThrow();
  });

  it("rejects transitions out of terminal or failed states", () => {
    expect(() => assertTransition("ready", "researching")).toThrow();
    expect(() => assertTransition("failed", "ready")).toThrow();
    expect(() => assertTransition("ready_with_warnings", "researching")).toThrow();
  });
});
