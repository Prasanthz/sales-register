import mongoose from "mongoose";
export const URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/salesdb";
const schema = new mongoose.Schema({
  productName: { type: String, index: true },
  customerName: String, customerPhone: String, vendor: String,
  purchaseDate: { type: Date, index: true },
  quantity: Number, rate: Number, costPrice: Number, total: Number, profit: Number
});
schema.index({ productName: 1, purchaseDate: -1 });
export default mongoose.model("Sale", schema);
