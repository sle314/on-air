import { describe, expect, it } from "vitest";
import { setPassword } from "../../scripts/lib/reader";

function server(refusal?: Error) {
  const sent: string[] = [];
  return {
    sent,
    escapeLiteral: (text: string) => `'${text}'`,
    query: async (text: string) => {
      sent.push(text);
      if (refusal && text.includes("SCRAM-SHA-256")) throw refusal;
    },
  };
}

describe("setting the site login's password", () => {
  it("sends only the verifier where the server takes one", async () => {
    const client = server();
    await setPassword(client, (password) => `alter role r password ${password}`, "secret");
    expect(client.sent).toHaveLength(1);
    expect(client.sent[0]).toMatch(/^alter role r password 'SCRAM-SHA-256\$/);
    expect(client.sent[0]).not.toContain("secret");
  });

  it("sends the password itself where the server takes only that", async () => {
    const neon = server(new Error("Neon only supports being given plaintext passwords"));
    await setPassword(neon, (password) => `alter role r password ${password}`, "secret");
    expect(neon.sent.at(-1)).toBe("alter role r password 'secret'");
  });

  it("passes on any other refusal", async () => {
    const client = server(new Error("permission denied"));
    await expect(
      setPassword(client, (password) => `alter role r password ${password}`, "secret"),
    ).rejects.toThrow("permission denied");
    expect(client.sent).toHaveLength(1);
  });
});
