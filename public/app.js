// Web interface for Application B. Talks only to OUR backend:
//   /api/products          -> our own products (CRUD)
//   /api/partner-products  -> partner products, fetched by our backend

const $ = (sel) => document.querySelector(sel);

const form = $("#product-form");
const submitBtn = $("#submit-btn");
const cancelBtn = $("#cancel-btn");
const formError = $("#form-error");
const localList = $("#local-list");
const externalList = $("#external-list");
const partnerStatus = $("#partner-status");

let localProducts = [];

// ---------- helpers ----------
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]);
}

function formatPrice(price, currency) {
  const n = Number(price);
  return `${Number.isFinite(n) ? n.toFixed(2) : "–"} ${escapeHtml(currency)}`;
}

function toast(message) {
  const el = $("#toast");
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (el.hidden = true), 2500);
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    ...options,
  });
  if (res.status === 204) return null;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const details = body.details ? Object.values(body.details).join(" ") : "";
    throw new Error(details || body.error || `Request failed (HTTP ${res.status})`);
  }
  return body;
}

// ---------- rendering ----------
function renderTable(products, { kind, editable }) {
  if (!products.length) {
    return `<p class="empty">${kind === "local" ? "No products yet. Add one above." : "No external products to show."}</p>`;
  }
  const badge = kind === "local"
    ? '<span class="badge badge-local">Local</span>'
    : '<span class="badge badge-external">External</span>';

  const rows = products.map((p) => `
    <tr>
      <td><strong>${escapeHtml(p.name)}</strong></td>
      <td class="desc">${escapeHtml(p.description || "")}</td>
      <td class="price">${formatPrice(p.price, p.currency)}</td>
      <td>${badge}<span class="source-name">${escapeHtml(p.source)}</span></td>
      ${editable ? `
      <td class="actions">
        <button class="btn btn-ghost btn-sm" data-action="edit" data-id="${p.id}">Edit</button>
        <button class="btn btn-danger btn-sm" data-action="delete" data-id="${p.id}">Delete</button>
      </td>` : ""}
    </tr>`).join("");

  return `
    <table>
      <thead><tr>
        <th>Name</th><th>Description</th><th>Price</th><th>Source</th>${editable ? "<th></th>" : ""}
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
}

// ---------- loading ----------
async function loadLocal() {
  try {
    localProducts = await api("/api/products");
    localList.innerHTML = renderTable(localProducts, { kind: "local", editable: true });
  } catch (err) {
    localList.innerHTML = `<p class="form-error">Could not load our products: ${escapeHtml(err.message)}</p>`;
  }
}

async function loadExternal() {
  partnerStatus.className = "status";
  partnerStatus.textContent = "Loading supplier products…";
  externalList.innerHTML = "";
  try {
    const result = await api("/api/partner-products");
    if (result.available) {
      partnerStatus.className = "status status-ok";
      partnerStatus.textContent = `● Partner API is online — ${result.products.length} product(s) received.`;
    } else {
      partnerStatus.className = "status status-down";
      partnerStatus.textContent =
        `The external supplier is temporarily unavailable. Our own products still work normally. Reason: ${result.error}`;
    }
    externalList.innerHTML = result.available ? renderTable(result.products, { kind: "external", editable: false }) : "";
  } catch (err) {
    partnerStatus.className = "status status-down";
    partnerStatus.textContent = `Could not load supplier products: ${err.message}`;
  }
}

async function loadInfo() {
  try {
    const info = await api("/api/info");
    $("#app-name").textContent = info.appName;
    document.title = `Marketplace – ${info.appName}`;
  } catch { /* cosmetic only */ }
}

// ---------- form (create + update) ----------
function resetForm() {
  form.reset();
  form.elements.id.value = "";
  form.elements.currency.value = "PLN";
  form.classList.remove("editing");
  submitBtn.textContent = "Add product";
  cancelBtn.hidden = true;
  formError.hidden = true;
}

function startEdit(product) {
  form.elements.id.value = product.id;
  form.elements.name.value = product.name;
  form.elements.description.value = product.description || "";
  form.elements.price.value = product.price;
  form.elements.currency.value = product.currency;
  form.classList.add("editing");
  submitBtn.textContent = "Save changes";
  cancelBtn.hidden = false;
  formError.hidden = true;
  form.elements.name.focus();
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  formError.hidden = true;
  const id = form.elements.id.value;
  const payload = {
    name: form.elements.name.value,
    description: form.elements.description.value,
    price: form.elements.price.value === "" ? null : Number(form.elements.price.value),
    currency: form.elements.currency.value,
  };
  submitBtn.disabled = true;
  try {
    if (id) {
      await api(`/api/products/${id}`, { method: "PUT", body: JSON.stringify(payload) });
      toast("Product updated");
    } else {
      await api("/api/products", { method: "POST", body: JSON.stringify(payload) });
      toast("Product added");
    }
    resetForm();
    await loadLocal();
  } catch (err) {
    formError.textContent = err.message;
    formError.hidden = false;
  } finally {
    submitBtn.disabled = false;
  }
});

cancelBtn.addEventListener("click", resetForm);

// ---------- table actions (edit / delete) ----------
localList.addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const id = Number(btn.dataset.id);
  const product = localProducts.find((p) => p.id === id);
  if (!product) return;

  if (btn.dataset.action === "edit") return startEdit(product);

  if (btn.dataset.action === "delete") {
    // Two-step confirm without a browser dialog.
    if (btn.dataset.confirm !== "1") {
      btn.dataset.confirm = "1";
      btn.textContent = "Confirm delete";
      setTimeout(() => {
        if (btn.isConnected) { btn.dataset.confirm = ""; btn.textContent = "Delete"; }
      }, 3000);
      return;
    }
    try {
      await api(`/api/products/${id}`, { method: "DELETE" });
      if (form.elements.id.value === String(id)) resetForm();
      toast("Product deleted");
      await loadLocal();
    } catch (err) {
      toast(err.message);
    }
  }
});

$("#refresh-btn").addEventListener("click", () => { loadLocal(); loadExternal(); });

// ---------- start ----------
loadInfo();
loadLocal();
loadExternal();
