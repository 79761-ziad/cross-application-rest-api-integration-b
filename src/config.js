// All configuration comes from environment variables (or a local .env file).
// See .env.example for the full list.

function list(value, fallback) {
  if (!value) return fallback;
  return value
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

const config = {
  port: Number(process.env.PORT) || 3000,

  // Name stamped on every product this application owns. Your partner's app
  // shows this value in its "Source" column.
  appName: process.env.APP_NAME || "Application B",

  // Database driver: "firestore" (Firebase, used when deployed) or
  // "sqlite" (local file, zero setup). Defaults to sqlite.
  dbDriver: (process.env.DB_DRIVER || "sqlite").toLowerCase(),
  sqlitePath: process.env.SQLITE_PATH || "./data/marketplace-b.db",
  firestore: {
    // Local: path to the service-account JSON key downloaded from Firebase.
    serviceAccountPath: process.env.FIREBASE_SERVICE_ACCOUNT_PATH || "",
    // Deployment: the same JSON key, base64-encoded, in one variable.
    serviceAccountBase64: process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 || "",
    collection: process.env.FIRESTORE_COLLECTION || "products",
  },

  // Partner application (Application A). Base URL only, e.g.
  // https://marketplace-a-api.example.com  (no trailing /api/products).
  partnerApiBaseUrl: (process.env.PARTNER_API_BASE_URL || "").replace(/\/+$/, ""),
  partnerTimeoutMs: Number(process.env.PARTNER_TIMEOUT_MS) || 5000,

  // Origins allowed to call this API from a browser. "*" = everyone.
  // Backend-to-backend calls (the partner's server) are not affected by CORS.
  corsOrigins: list(process.env.CORS_ORIGINS, ["*"]),

  // Insert a few example products when the database is empty.
  seed: process.env.SEED_DATA !== "false",
};

module.exports = config;
