// Keep the API preview credential server-side. App authentication is still
// enforced by Express. Never forward browser cookies or arbitrary headers.
async function relay(request: Request) {
  const secret = process.env.STAGING_API_ACCESS;
  if (process.env.VERCEL_ENV !== "preview" || !secret) {
    return new Response(null, { status: 404 });
  }
  const source = new URL(request.url);
  if (!/^\/api\/v1\/[a-zA-Z0-9_/-]+$/.test(source.pathname)) {
    return new Response(null, { status: 400 });
  }
  const target = new URL("https://ricozz-api-staging-sanskar-wadkar.vercel.app");
  target.pathname = source.pathname;
  target.search = source.search;
  const headers = new Headers({ "x-vercel-protection-bypass": secret });
  for (const name of ["authorization", "content-type", "accept"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const response = await fetch(target, {
    headers, method: request.method, redirect: "error", cache: "no-store",
    body: ["GET", "HEAD"].includes(request.method) ? undefined : await request.arrayBuffer(),
  });
  const outgoing = new Headers({ "cache-control": "private, no-store", "x-content-type-options": "nosniff" });
  for (const name of ["content-type", "content-disposition", "retry-after"]) {
    const value = response.headers.get(name);
    if (value) outgoing.set(name, value);
  }
  return new Response(response.body, { status: response.status, headers: outgoing });
}

export { relay as GET, relay as POST, relay as PUT, relay as PATCH, relay as DELETE };
