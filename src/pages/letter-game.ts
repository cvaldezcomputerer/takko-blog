import type { APIRoute } from "astro";

// The old letter game was removed. 410 tells search engines it is gone for
// good. Rendered on the Worker: a static page could only send 200.
export const prerender = false;

export const GET: APIRoute = () =>
  new Response("Gone", {
    status: 410,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
