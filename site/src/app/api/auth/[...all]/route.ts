import { siteAuth } from "@/account/auth";
import { answer } from "@/account/create-auth";

function handle(request: Request): Promise<Response> | Response {
  const auth = siteAuth();
  if (!auth) return new Response(null, { status: 404 });
  return answer(auth, request);
}

export { handle as GET, handle as POST };
