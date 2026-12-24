import { describe, expect, it } from "vitest";
import { personOf } from "@/account/person";

describe("personOf", () => {
  it("is the same for one Google id and key, and shows neither", () => {
    const person = personOf("1234567890", "key");
    expect(person).toBe(personOf("1234567890", "key"));
    expect(person).toMatch(/^[0-9a-f]{64}$/);
    expect(person).not.toBe(personOf("1234567890", "another key"));
    expect(person).not.toBe(personOf("1234567891", "key"));
  });
});
