/**
 * Only runs for addresses that have no file in dist/. Everything else is served
 * by Cloudflare as a static asset, without running this code.
 *
 * Without it, a missing file under /assets/ gets the one year cache time from
 * public/_headers. A browser that asks for a new file while a release is still
 * spreading would then keep the "not found" answer for a year.
 */
export default {
  fetch: () =>
    new Response("Not found", {
      status: 404,
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "text/plain; charset=utf-8",
        "X-Content-Type-Options": "nosniff"
      }
    })
};
