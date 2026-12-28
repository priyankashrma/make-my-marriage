import { describe, expect, it } from "vitest";

import { emailInputSchema, localDateSchema } from "@/lib/validation/primitives";

describe("foundation validation", () => {
  it("accepts normalized email inputs", () => {
    expect(emailInputSchema.parse("  planner@example.com ")).toBe(
      "planner@example.com",
    );
  });

  it("accepts valid local dates", () => {
    expect(localDateSchema.parse("2027-02-12")).toBe("2027-02-12");
  });

  it("rejects invalid local dates", () => {
    expect(() => localDateSchema.parse("2027-02-30")).toThrow();
  });
});
