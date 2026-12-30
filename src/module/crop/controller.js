import { ObjectId } from "mongodb";
import { getDB } from "../../config/db.js";
import { validObjectId } from "../batch/model.js";

const seedCrops = [
    { id: "mango", name: "Mango", category: "Fruit", season: "Summer", image: "https://images.unsplash.com/photo-1553279768-865429fa0078", description: "Fresh seasonal mango", isActive: true },
    { id: "rice", name: "Rice", category: "Rice & Grain", season: "Boro / Aman", image: "https://images.unsplash.com/photo-1586201375761-83865001e31c", description: "Local aromatic rice", isActive: true },
    { id: "vegetable", name: "Vegetables", category: "Vegetable", season: "Winter", image: "https://images.unsplash.com/photo-1540420773420-3366772f4999", description: "Farm fresh vegetables", isActive: true },
];

function cropFilter(id) {
    return validObjectId(id) ? { $or: [{ id }, { _id: new ObjectId(id) }] } : { id };
}

function serialize(crop) {
    return { ...crop, id: crop.id || crop._id?.toString(), _id: crop._id?.toString(), createdAt: crop.createdAt?.toISOString?.() };
}

async function ensureSeedCrops() {
    const collection = getDB().collection("crops");
    const count = await collection.countDocuments();
    if (count === 0) {
        const now = new Date();
        await collection.insertMany(seedCrops.map((crop) => ({ ...crop, createdAt: now, updatedAt: now })));
    }
}

export async function listCrops(req, res) {
    await ensureSeedCrops();
    const crops = await getDB().collection("crops").find().sort({ name: 1 }).toArray();
    res.json({ crops: crops.map(serialize) });
}

export async function createCrop(req, res) {
    const { name, category, image, season, description } = req.body;
    if (!name || !category || !image || !season) return res.status(400).json({ message: "Name, category, image, and season are required" });
    const now = new Date();
    const crop = { name: name.trim(), category, image, season: season.trim(), description: description?.trim() || "", isActive: true, createdAt: now, updatedAt: now };
    const result = await getDB().collection("crops").insertOne(crop);
    res.status(201).json({ success: true, crop: serialize({ ...crop, _id: result.insertedId }) });
}

export async function updateCrop(req, res) {
    const collection = getDB().collection("crops");
    const crop = await collection.findOne(cropFilter(req.params.id));
    if (!crop) return res.status(404).json({ message: "Crop not found" });
    const allowed = ["name", "category", "image", "season", "description", "isActive"];
    const update = {};
    for (const field of allowed) {
        if (req.body[field] !== undefined) update[field] = req.body[field];
    }
    if (update.name !== undefined) update.name = String(update.name).trim();
    if (update.season !== undefined) update.season = String(update.season).trim();
    update.updatedAt = new Date();
    await collection.updateOne({ _id: crop._id }, { $set: update });
    res.json({ success: true, message: "Crop updated successfully" });
}

export async function deleteCrop(req, res) {
    const collection = getDB().collection("crops");
    const crop = await collection.findOne(cropFilter(req.params.id));
    if (!crop) return res.status(404).json({ message: "Crop not found" });
    const cropId = crop.id || crop._id.toString();
    const used = await getDB().collection("batches").countDocuments({
        $or: [{ cropId }, ...(validObjectId(cropId) ? [{ cropId: new ObjectId(cropId).toString() }] : [])],
    });
    if (used > 0) return res.status(400).json({ message: "Crop is in use by a batch. Deactivate it instead." });
    await collection.deleteOne({ _id: crop._id });
    res.json({ success: true, message: "Crop deleted successfully" });
}
