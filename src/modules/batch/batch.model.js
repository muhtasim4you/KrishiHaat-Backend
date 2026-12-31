import mongoose from "mongoose";
import { schemaOptions } from "../../utils/schemaOptions.js";

function text(label) {
    return { type: String, trim: true, required: [true, `${label} is required`] };
}

function amount(label, min) {
    return {
        type: Number,
        required: [true, `${label} is required`],
        min: [min, `${label} must be at least ${min}`],
    };
}

function wholeKg(label, min) {
    return {
        ...amount(label, min),
        validate: { validator: Number.isInteger, message: `${label} must be a whole number` },
    };
}

const batchSchema = new mongoose.Schema({
    cropId: { type: mongoose.Schema.Types.ObjectId, ref: "Crop", required: true, index: true },
    cropName: String,
    category: String,
    title: text("Title"),
    description: text("Description"),
    image: text("Image"),
    district: text("District"),
    harvestDate: { type: Date, required: [true, "Harvest date is required"] },
    totalKg: wholeKg("Total kg", 1),
    availableKg: wholeKg("Available kg", 0),
    pricePerKg: amount("Price per kg", 1),
    minOrderKg: wholeKg("Minimum order", 1),
    deliveryCharge: amount("Delivery charge", 0),
    status: { type: String, enum: ["open", "dispatched", "delivered", "cancelled"], default: "open", index: true },
    operatorName: String,
    operatorEmail: { type: String, required: true, index: true },
    farmName: String,
}, schemaOptions);

export const Batch = mongoose.model("Batch", batchSchema);
