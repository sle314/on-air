// Loaded on the first sign-in or sign-out click, not with every page: only those use it.
export async function loadAuthClient() {
  const { createAuthClient } = await import("better-auth/client");
  return createAuthClient();
}
