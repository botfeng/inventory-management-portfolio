import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/security";

describe("password hashing", () => {
  it("uses a salted hash and verifies only the correct password", () => {
    const first = hashPassword("Inventory@2026");
    const second = hashPassword("Inventory@2026");
    expect(first).not.toBe(second);
    expect(verifyPassword("Inventory@2026", first)).toBe(true);
    expect(verifyPassword("wrong-password", first)).toBe(false);
  });
});
