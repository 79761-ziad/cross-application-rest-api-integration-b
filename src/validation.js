// Validates the body of POST/PUT /api/products.
// Only name, description, price and currency are accepted from the client.
// id and source are always set by the server.

function validateProductInput(body) {
  const errors = {};
  const input = body && typeof body === "object" ? body : {};

  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (!name) errors.name = "Name is required.";
  else if (name.length > 200) errors.name = "Name must be at most 200 characters.";

  let description = input.description ?? null;
  if (description !== null && typeof description !== "string") {
    errors.description = "Description must be text.";
  } else if (description !== null) {
    description = description.trim() || null;
    if (description && description.length > 2000) errors.description = "Description must be at most 2000 characters.";
  }

  const price = typeof input.price === "string" && input.price.trim() !== "" ? Number(input.price) : input.price;
  if (typeof price !== "number" || !Number.isFinite(price)) errors.price = "Price must be a number.";
  else if (price < 0) errors.price = "Price cannot be negative.";

  const currency = typeof input.currency === "string" ? input.currency.trim().toUpperCase() : "";
  if (!currency) errors.currency = "Currency is required.";
  else if (currency.length > 10) errors.currency = "Currency must be at most 10 characters.";

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: { name, description, price: Math.round(price * 100) / 100, currency },
  };
}

module.exports = { validateProductInput };
