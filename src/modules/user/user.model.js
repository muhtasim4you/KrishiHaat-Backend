import mongoose from "mongoose";
import { schemaOptions } from "../../utils/schemaOptions.js";

// Better Auth creates these documents in its own "user" collection.
const userSchema = new mongoose.Schema({
    name: String,
    email: String,
    image: String,
    role: { type: String, enum: ["user", "operator", "admin"], default: "user" },
    phone: String,
    district: String,
    address: String,
    farmName: String,
    isVerified: { type: Boolean, default: false },
}, { ...schemaOptions, collection: "user" });

export const User = mongoose.model("User", userSchema);
