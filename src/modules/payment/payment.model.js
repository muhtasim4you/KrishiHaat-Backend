import mongoose from "mongoose";
import { schemaOptions } from "../../utils/schemaOptions.js";

const paymentSchema = new mongoose.Schema({
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true, index: true },
    batchId: { type: mongoose.Schema.Types.ObjectId, ref: "Batch", required: true },
    tranId: { type: String, required: true, index: true },
    valId: String, // Stripe payment ID, valid payments only
    amount: { type: Number, required: true },
    currency: { type: String, default: "BDT" },
    status: { type: String, enum: ["VALID", "FAILED", "CANCELLED"], required: true },
    cardType: String,
    batchTitle: String,
    cropName: String,
    buyerEmail: { type: String, index: true },
    operatorEmail: { type: String, index: true },
}, schemaOptions);

export const Payment = mongoose.model("Payment", paymentSchema);
