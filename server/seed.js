import mongoose from "mongoose";
import Sale, { URI } from "./model.js";

const products = { Laptop: 52000, Mobile: 18000, Headphones: 1500, Keyboard: 900, Mouse: 500,
  Monitor: 11000, Printer: 9500, Tablet: 22000, Smartwatch: 4000, Speaker: 2500 };
const vendors = ["Sri Traders", "Galaxy Distributors", "Metro Supplies", "TechHub", "National Agencies"];
const first = ["Arun", "Priya", "Karthik", "Divya", "Rahul", "Sneha", "Vijay", "Anjali", "Suresh", "Meena"];
const last = ["Kumar", "Sharma", "Raj", "Iyer", "Reddy", "Nair", "Das", "Patel"];
const rand = n => Math.floor(Math.random() * n);
const pick = a => a[rand(a.length)];

await mongoose.connect(URI);
await Sale.deleteMany({});
const rows = Array.from({ length: 20000 }, () => {
  const productName = pick(Object.keys(products));
  const costPrice = products[productName];
  const rate = Math.round(costPrice * (1.08 + Math.random() * 0.22));
  const quantity = 1 + rand(5);
  return { productName, costPrice, rate, quantity,
    customerName: `${pick(first)} ${pick(last)}`,
    customerPhone: "9" + String(rand(1e9)).padStart(9, "0"),
    vendor: pick(vendors),
    purchaseDate: new Date(Date.UTC(2025, 0, 1 + rand(365))),
    total: rate * quantity, profit: (rate - costPrice) * quantity };
});
await Sale.insertMany(rows);
console.log("Inserted", rows.length, "records");
await mongoose.disconnect();
