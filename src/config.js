function list(value, fallback) {
  if (!value) return fallback;
  return value
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

const config = {
  port: Number(process.env.PORT) || 3000,

  appName: process.env.APP_NAME || "Application B",

  dbDriver: (process.env.DB_DRIVER || "sqlite").toLowerCase(),
  sqlitePath: process.env.SQLITE_PATH || "./data/marketplace-b.db",
  firestore: {
    serviceAccountPath: process.env.FIREBASE_SERVICE_ACCOUNT_PATH || "",
    serviceAccountBase64: process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 || "",
    collection: process.env.FIRESTORE_COLLECTION || "products",
  },

  partnerApiBaseUrl: (process.env.PARTNER_API_BASE_URL || "").replace(/\/+$/, ""),
  partnerTimeoutMs: Number(process.env.PARTNER_TIMEOUT_MS) || 5000,

  corsOrigins: list(process.env.CORS_ORIGINS, ["*"]),

  seed: process.env.SEED_DATA !== "false",
};

module.exports = config;
