/**
 * Recounts the dates a page marked `data-live-*` (src/platform/kernel/live.ts says which) for the
 * day of the request, and the meadow's still for its minute, streaming the HTML through unchanged
 * otherwise. The arithmetic is the kernel's own, so the Worker and the build count the same way.
 */
import {
  liveShowAttributes,
  liveShown,
  liveStill,
  liveText,
  liveTextAttributes,
} from "../src/platform/kernel/live";

/** An HTML response with its live dates recounted; any other response untouched */
export function recounted(response: Response, today: Date = new Date()): Response {
  if (!(response.headers.get("content-type") ?? "").includes("text/html")) return response;
  const rewriter = new HTMLRewriter();
  for (const name of liveTextAttributes) {
    rewriter.on(`[${name}]`, {
      element(el) {
        el.setInnerContent(liveText(name, el.getAttribute(name) ?? "", today));
      },
    });
  }
  for (const name of liveShowAttributes) {
    rewriter.on(`[${name}]`, {
      element(el) {
        const shown = liveShown(name, el.getAttribute(name) ?? "", today);
        if (name === "data-live-until") {
          if (!shown) el.remove();
        } else if (shown) {
          el.removeAttribute("hidden");
        } else {
          el.setAttribute("hidden", "");
        }
      },
    });
  }
  rewriter.on("[data-live-still]", {
    element(el) {
      el.setAttribute("src", liveStill(el.getAttribute("data-live-still") ?? "", today));
    },
  });
  const drawn = rewriter.transform(response);
  // An answer with no body (a HEAD, a 304) comes back as it went in, and its headers may not be
  // changed: so they are copied first
  const page = new Response(drawn.body, drawn);
  // The built file's tag would tell a returning browser that nothing has changed, and it would
  // show the dates and the light of its last visit
  page.headers.delete("etag");
  return page;
}
