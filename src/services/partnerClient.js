function normalizeProduct(p) {
  return {
    id: Number(p.id ?? p.Id),
    name: String(p.name ?? p.Name ?? ""),
    description: p.description ?? p.Description ?? null,
    price: Number(p.price ?? p.Price ?? 0),
    currency: String(p.currency ?? p.Currency ?? ""),
    source: String(p.source ?? p.Source ?? "Partner application"),
  };
}

function createPartnerClient({ baseUrl, timeoutMs, fetchImpl = globalThis.fetch }) {
  return {
    baseUrl,
    async getProducts() {
      if (!baseUrl) {
        return {
          available: false,
          error: "Partner API base URL is not configured (set PARTNER_API_BASE_URL).",
          products: [],
        };
      }

      try {
        const res = await fetchImpl(`${baseUrl}/api/products`, {
          headers: { Accept: "application/json" },
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!res.ok) {
          throw new Error(`Partner API responded with HTTP ${res.status}`);
        }
        const data = await res.json();
        if (!Array.isArray(data)) {
          throw new Error("Partner API returned an unexpected format (expected a JSON array).");
        }
        return { available: true, error: null, products: data.map(normalizeProduct) };
      } catch (err) {
        const message =
          err.name === "TimeoutError"
            ? `Partner API did not respond within ${timeoutMs} ms`
            : err.cause?.code
              ? `${err.message} (${err.cause.code})`
              : err.message;
        console.warn(`[partner] unavailable: ${message}`);
        return { available: false, error: message, products: [] };
      }
    },
  };
}

module.exports = { createPartnerClient };
