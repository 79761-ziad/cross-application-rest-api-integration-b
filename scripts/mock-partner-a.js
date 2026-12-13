// A tiny stand-in for the partner's Application A, for local testing only.
// It serves GET /api/products in exactly the same JSON format as the real
// ASP.NET Core Application A.
//
//   node scripts/mock-partner-a.js            -> http://localhost:5106
//   PARTNER_API_BASE_URL=http://localhost:5106 npm start
//
// Stop it (Ctrl+C) to see how Application B behaves when the partner is down.

const http = require("node:http");
const port = Number(process.env.PORT) || 5106;

const products = [
  { id: 1, name: "Moroccan Leather Bag", description: "Handmade leather bag", price: 120.0, currency: "PLN", source: "Application A" },
  { id: 2, name: "Brass Lantern", description: "Hand-punched brass lantern", price: 210.0, currency: "PLN", source: "Application A" },
];

http
  .createServer((req, res) => {
    if (req.method === "GET" && req.url === "/api/products") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify(products));
    }
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Not found" }));
  })
  .listen(port, () => console.log(`Mock Application A on http://localhost:${port}/api/products`));
