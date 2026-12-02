(function () {
  const chunkCounts = new Map([
    ["shelf-optimized.glb", 8],
    ["shelf-lit.glb", 8],
    ["fig-01-optimized.glb", 2],
    ["fig-02-optimized.glb", 2],
    ["fig-03-optimized.glb", 2],
    ["fig-04-optimized.glb", 2]
  ]);
  const assembled = new Map();
  const nativeFetch = window.fetch.bind(window);

  window.fetch = async function (input, init) {
    const request = input instanceof Request ? input : null;
    const url = new URL(request ? request.url : input, window.location.href);
    const name = url.pathname.slice(url.pathname.lastIndexOf("/") + 1);
    const count = chunkCounts.get(name);
    const method = (init && init.method) || (request && request.method) || "GET";
    if (!count || (method !== "GET" && method !== "HEAD")) {
      return nativeFetch(input, init);
    }

    let blobPromise = assembled.get(url.pathname);
    if (!blobPromise) {
      blobPromise = Promise.all(Array.from({ length: count }, async function (_, index) {
        const partUrl = new URL(name + ".part" + index, url.href);
        const response = await nativeFetch(partUrl.href, {
          credentials: request ? request.credentials : "same-origin"
        });
        if (!response.ok) {
          throw new Error("Could not load " + partUrl.pathname + " (" + response.status + ")");
        }
        return response.arrayBuffer();
      })).then(function (parts) {
        return new Blob(parts, { type: "model/gltf-binary" });
      });
      assembled.set(url.pathname, blobPromise);
    }

    const blob = await blobPromise;
    return new Response(method === "HEAD" ? null : blob, {
      status: 200,
      headers: {
        "Content-Type": "model/gltf-binary",
        "Content-Length": String(blob.size),
        "Accept-Ranges": "none"
      }
    });
  };
})();