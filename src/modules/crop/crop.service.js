import { httpError } from "../../utils/httpError.js";
import { Batch } from "../batch/batch.model.js";
import { Crop } from "./crop.model.js";

const editableFields = ["name", "category", "image", "season", "description", "isActive"];

function pickFields(body = {}) {
    return Object.fromEntries(editableFields.filter((key) => body[key] !== undefined).map((key) => [key, body[key]]));
}

async function ensureUniqueName(name, ignoredId) {
    if (name === undefined) return;
    const existing = await Crop.findOne({ name: String(name).trim(), _id: { $ne: ignoredId } })
        .collation({ locale: "en", strength: 2 });
    if (existing) throw httpError(409, "A crop with this name already exists");
}

export function findCrops() {
    return Crop.find().sort({ name: 1 });
}

export async function createCrop(body) {
    const fields = pickFields(body);
    await ensureUniqueName(fields.name);
    return Crop.create(fields);
}

export async function updateCrop(id, body) {
    const crop = await Crop.findById(id);
    if (!crop) throw httpError(404, "Crop not found");
    const fields = pickFields(body);
    await ensureUniqueName(fields.name, crop._id);
    crop.set(fields);
    return crop.save();
}

export async function deleteCrop(id) {
    const crop = await Crop.findById(id);
    if (!crop) throw httpError(404, "Crop not found");
    if (await Batch.exists({ cropId: crop._id })) {
        throw httpError(400, "Crop is in use by a batch. Deactivate it instead.");
    }
    await crop.deleteOne();
}
