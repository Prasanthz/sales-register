import express from "express";
import mongoose from "mongoose";
import path from "path";
import { fileURLToPath } from "url";
import Sale, { URI } from "./model.js";

await mongoose.connect(URI);
const app = express();

// Share concurrent reads only. Never retain completed results.
const pending = new Map();
function shared(key, read) {
  if (!key) return read();
  if (!pending.has(key)) {
    const promise = Promise.resolve().then(read).finally(() => {
      if (pending.get(key) === promise) pending.delete(key);
    });
    pending.set(key, promise);
  }
  return pending.get(key);
}
async function respond(res, key, read) {
  const start = performance.now();
  try {
    const data = await shared(key, read);
    res.set("Server-Timing", "sales;dur=" + (performance.now() - start).toFixed(1));
    res.json(data);
  } catch (error) {
    console.error("Sales read failed", error.name);
    res.status(500).json({ error: "Could not load sales data" });
  }
}

app.use(express.json({ limit: "20mb" }));

app.post("/api/upload", async (req, res) => {
  if (process.env.DISABLE_UPLOAD === "true") return res.status(403).json({ error: "Upload is turned off on this site" });
  try {
    if (!Array.isArray(req.body) || !req.body.length) throw new Error("The file has no rows");
    const docs = req.body.map((r, i) => {
      const quantity = Number(r.quantity), rate = Number(r.rate), costPrice = Number(r.costPrice);
      const d = String(r.purchaseDate);
      const purchaseDate = new Date(d);
      if (!r.productName || !r.customerName || !/^\d{4}-\d{2}-\d{2}$/.test(d) || isNaN(purchaseDate)
        || ![r.quantity, r.rate, r.costPrice].every(v => String(v ?? "").trim() && Number.isFinite(Number(v))))
        throw new Error(`Check line ${i + 2}: missing value, bad number, or date not YYYY-MM-DD`);
      return { productName: r.productName, customerName: r.customerName, customerPhone: r.customerPhone,
        vendor: r.vendor, purchaseDate, quantity, rate, costPrice,
        total: rate * quantity, profit: (rate - costPrice) * quantity };
    });
    pending.clear();
    try {
      await Sale.deleteMany({});
      await Sale.insertMany(docs);
    } finally { pending.clear(); }
    res.json({ inserted: docs.length });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.get("/api/products", (req, res) => respond(res, "products", () => Sale.distinct("productName").exec()));

app.get("/api/sales", async (req, res) => {
  const { product, date } = req.query;
  const page = Math.max(1, Number(req.query.page) || 1);
  const match = {};
  if (product) match.productName = String(product);
  if (date) {
    const start = new Date(String(date));
    if (isNaN(start)) return res.status(400).json({ error: "Invalid date" });
    match.purchaseDate = { $gte: start, $lt: new Date(+start + 86400000) };
  }
  const key = !product && !date && page === 1 ? "first-page" : null;
  return respond(res, key, async () => {
    const [rows, summary] = await Promise.all([
      Sale.find(match).sort({ purchaseDate: -1, _id: 1 }).skip((page - 1) * 50).limit(50).lean().exec(),
      shared(!product && !date ? "all-totals" : null, () =>
        Sale.aggregate([{ $match: match }, { $group: { _id: null, count: { $sum: 1 },
          total: { $sum: "$total" }, profit: { $sum: "$profit" } } }]).exec())
    ]);
    return { rows, ...(summary[0] || { count: 0, total: 0, profit: 0 }) };
  });
});

const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), "../client/dist");
app.use(express.static(dist));

const port = process.env.PORT || 5000;
app.listen(port, () => console.log("Running on port " + port));

