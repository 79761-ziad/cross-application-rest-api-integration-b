const path = require("node:path");
const express = require("express");
const { productsRouter } = require("./routes/products");

function createApp({ repo, partnerClient, appName, corsOrigins = ["*"] }) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "100kb" }));

  app.use("/api", (req, res, next) => {
    const origin = req.headers.origin;
    if (corsOrigins.includes("*")) {
      res.setHeader("Access-Control-Allow-Origin", "*");
    } else if (origin && corsOrigins.includes(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
    }
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    if (req.method === "OPTIONS") return res.status(204).end();
    next();
  });

  app.use("/api/products", productsRouter(repo));

  app.get("/api/partner-products", async (req, res) => {
    res.json(await partnerClient.getProducts());
  });

  app.get("/api/catalog", async (req, res, next) => {
    try {
      const [local, external] = await Promise.all([repo.list(), partnerClient.getProducts()]);
      res.json({ local, external });
    } catch (err) {
      next(err);
    }
  });

  app.get("/api/health", (req, res) => {
    res.json({
      status: "ok",
      app: appName,
      database: repo.driver,
      partnerConfigured: Boolean(partnerClient.baseUrl),
    });
  });

  app.get("/api/info", (req, res) => res.json({ appName }));

  app.use("/api", (req, res) => res.status(404).json({ error: "Not found" }));

  app.use(express.static(path.join(__dirname, "..", "public")));

  app.use((err, req, res, next) => {
    if (err.type === "entity.parse.failed") {
      return res.status(400).json({ error: "Request body is not valid JSON" });
    }
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  });

  return app;
}

module.exports = { createApp };
