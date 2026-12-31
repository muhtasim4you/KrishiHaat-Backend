import mongoose from "mongoose";
import { schemaOptions } from "../../utils/schemaOptions.js";

export const cropCategories = ["Fruit", "Vegetable", "Rice & Grain", "Fish", "Honey & Dairy", "Spice"];

const cropSchema = new mongoose.Schema({
    name: { type: String, required: [true, "Name is required"], trim: true, unique: true },
    category: {
        type: String,
        required: [true, "Category is required"],
        enum: { values: cropCategories, message: "Invalid crop category" },
    },
    image: { type: String, required: [true, "Image is required"], trim: true },
    season: { type: String, required: [true, "Season is required"], trim: true },
    description: { type: String, trim: true, default: "" },
    isActive: { type: Boolean, default: true },
}, schemaOptions);

export const Crop = mongoose.model("Crop", cropSchema);
