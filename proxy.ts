import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
export async function proxy(request: NextRequest) {
  let res = NextResponse.next({ request });
  const url = process.env.SUPABASE_URL,
    key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (url && key) {
    const db = createServerClient(url, key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(values, headers) {
          values.forEach(({ name, value }) => request.cookies.set(name, value));
          res = NextResponse.next({ request });
          values.forEach(({ name, value, options }) =>
            res.cookies.set(name, value, { ...options, httpOnly: true }),
          );
          Object.entries(headers ?? {}).forEach(([name, value]) =>
            res.headers.set(name, value),
          );
        },
      },
    });
    await db.auth.getUser();
  }
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}
export const config = { matcher: ["/app/:path*", "/account", "/login"] };
