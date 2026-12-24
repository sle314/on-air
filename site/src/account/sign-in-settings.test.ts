import { describe, expect, it } from "vitest";
import { signInSettings } from "@/account/sign-in-settings";

const ALL = {
  BETTER_AUTH_SECRET: "secret",
  GOOGLE_CLIENT_ID: "id",
  GOOGLE_CLIENT_SECRET: "google-secret",
  PERSON_ID_SECRET: "person-key",
};

describe("signInSettings", () => {
  it("is on only when every key is set", () => {
    expect(signInSettings({ ...ALL, SITE_URL: "https://example.test" })).toEqual({
      secret: "secret",
      googleId: "id",
      googleSecret: "google-secret",
      personKey: "person-key",
      baseURL: "https://example.test",
    });
    for (const key of Object.keys(ALL)) {
      expect(signInSettings({ ...ALL, [key]: "" })).toBeNull();
    }
  });
});
