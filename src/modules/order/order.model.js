import mongoose from "mongoose";
import { schemaOptions } from "../../utils/schemaOptions.js";

const requiredText = (label) => ({ type: String, trim: true, required: [true, `${label} is required`] });

const orderSchema = new mongoose.Schema({
    batchId: { type: mongoose.Schema.Types.ObjectId, ref: "Batch", required: true, index: true },
    batchTitle: String,
    cropName: String,
    image: String,
    harvestDate: Date,
    operatorEmail: { type: String, index: true },
    farmName: String,
    buyerName: String,
    buyerEmail: { type: String, required: true, index: true },
    buyerPhone: requiredText("Phone"),
    deliveryDistrict: requiredText("Delivery district"),
    deliveryAddress: requiredText("Delivery address"),
    quantityKg: { type: Number, required: true },
    pricePerKg: { type: Number, required: true },
    deliveryCharge: { type: Number, required: true },
    totalAmount: { type: Number, required: true },
    status: {
        type: String,
        enum: ["pending", "confirmed", "dispatched", "delivered", "failed", "cancelled"],
        default: "pending",
    },
    paymentStatus: { type: String, enum: ["unpaid", "paid", "refund_pending"], default: "unpaid" },
    tranId: { type: String, required: true, unique: true },
    stripeSessionId: { type: String, index: true },
}, schemaOptions);

export const Order = mongoose.model("Order", orderSchema);
