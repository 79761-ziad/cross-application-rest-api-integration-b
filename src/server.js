const config = require("./config");
const { createRepository } = require("./db");
const { createPartnerClient } = require("./services/partnerClient");
const { createApp } = require("./app");

async function main() {
  const repo = await createRepository(config);
  const partnerClient = createPartnerClient({
    baseUrl: config.partnerApiBaseUrl,
    timeoutMs: config.partnerTimeoutMs,
  });
  const app = createApp({ repo, partnerClient, appName: config.appName, corsOrigins: config.corsOrigins });

  app.listen(config.port, () => {
    console.log(`${config.appName} running on http://localhost:${config.port}`);
    console.log(`  database: ${repo.driver}`);
    console.log(`  partner API: ${config.partnerApiBaseUrl || "(not configured)"}`);
  });
}

main().catch((err) => {
  console.error("Failed to start:", err.message);
  process.exit(1);
});
