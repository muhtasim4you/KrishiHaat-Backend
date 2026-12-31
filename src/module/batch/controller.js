import { ObjectId } from "mongodb";
import { getDB } from "../../config/db.js";
import { batchesCollection, batchFilter, serializeBatch, syncPaidOrders, validObjectId } from "./model.js";

const nextStatuses = {
    open: ["dispatched", "cancelled"],
    dispatched: ["delivered"],
};

function userId(req) {
    return req.user?.sub || req.user?._id?.toString();
}

function isOperatorVerified(req) {
    return req.user?.role === "operator" && req.user?.isVerified === true;
}

function numeric(value, name, options = {}) {
    const number = Number(value);
    if (!Number.isFinite(number) || number < (options.min ?? 0)) {
        throw Object.assign(new Error(options.message || `Invalid ${name}`), { status: 400 });
    }
    if (options.integer && !Number.isInteger(number)) {
        throw Object.assign(new Error(options.message || `Invalid ${name}`), { status: 400 });
    }
    return number;
}

function validateBatchBody(body) {
    const required = ["cropId", "title", "description", "image", "district", "harvestDate"];
    for (const field of required) {
        if (!body[field] || String(body[field]).trim() === "") {
            throw Object.assign(new Error(`${field} is required`), { status: 400 });
        }
    }
    const harvestDate = new Date(body.harvestDate);
    if (Number.isNaN(harvestDate.getTime())) {
        throw Object.assign(new Error("Invalid harvestDate"), { status: 400 });
    }
    const totalKg = numeric(body.totalKg, "totalKg", { min: 1 });
    const pricePerKg = numeric(body.pricePerKg, "pricePerKg", { min: 1 });
    const minOrderKg = numeric(body.minOrderKg, "minOrderKg", { min: 1 });
    const deliveryCharge = numeric(body.deliveryCharge, "deliveryCharge", { min: 0 });
    if (minOrderKg > totalKg) {
        throw Object.assign(new Error("Minimum order cannot exceed total kg"), { status: 400 });
    }
    return { harvestDate, totalKg, pricePerKg, minOrderKg, deliveryCharge };
}

export async function listBatches(req, res) {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 9)));
    const filter = { status: { $ne: "cancelled" } };

    if (req.query.category) {
        const crops = await getDB().collection("crops").find({ category: String(req.query.category) }).toArray();
        filter.cropId = { $in: crops.map((crop) => crop.id || crop._id.toString()) };
    }
    if (req.query.district) filter.district = req.query.district;
    if (req.query.availableOnly === "true") filter.availableKg = { $gt: 0 };
    if (req.query.search) {
        const search = String(req.query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        filter.$or = [
            { title: { $regex: search, $options: "i" } },
            { cropName: { $regex: search, $options: "i" } },
            { description: { $regex: search, $options: "i" } },
        ];
    }

    let sort = { harvestDate: 1 };
    if (req.query.sort === "price-asc") sort = { pricePerKg: 1 };
    if (req.query.sort === "price-desc") sort = { pricePerKg: -1 };
    if (req.query.sort === "soonest") sort = { harvestDate: 1 };

    const collection = batchesCollection();
    const [batches, total] = await Promise.all([
        collection.find(filter).sort(sort).skip((page - 1) * limit).limit(limit).toArray(),
        collection.countDocuments(filter),
    ]);
    res.json({
        batches: batches.map(serializeBatch),
        total,
        page,
        totalPages: Math.max(1, Math.ceil(total / limit)),
    });
}

export async function getBatch(req, res) {
    const batch = await batchesCollection().findOne(batchFilter(req.params.id));
    if (!batch) return res.status(404).json({ message: "Batch not found" });
    res.json({ batch: serializeBatch(batch) });
}

export async function createBatch(req, res) {
    if (req.user?.role !== "operator") return res.status(403).json({ message: "Operator access is required" });
    if (!isOperatorVerified(req)) return res.status(403).json({ message: "Operator account is not verified" });

    try {
        const values = validateBatchBody(req.body);
        if (values.harvestDate <= new Date()) return res.status(400).json({ message: "Harvest date must be in the future" });

        const cropId = String(req.body.cropId);
        const crop = await getDB().collection("crops").findOne({
            $or: [{ id: cropId }, ...(validObjectId(cropId) ? [{ _id: new ObjectId(cropId) }] : [])],
        });
        if (!crop) return res.status(400).json({ message: "Invalid crop" });
        if (crop.isActive === false) return res.status(400).json({ message: "Selected crop is inactive" });

        const now = new Date();
        const batch = {
            cropId,
            cropName: crop.name,
            category: crop.category,
            title: req.body.title.trim(),
            description: req.body.description.trim(),
            image: req.body.image.trim(),
            district: req.body.district,
            harvestDate: values.harvestDate,
            totalKg: values.totalKg,
            availableKg: values.totalKg,
            pricePerKg: values.pricePerKg,
            minOrderKg: values.minOrderKg,
            deliveryCharge: values.deliveryCharge,
            status: "open",
            operatorId: userId(req),
            operatorEmail: req.user.email,
            operatorName: req.user.name,
            farmName: req.user.farmName || req.user.name || "Verified farm",
            createdAt: now,
            updatedAt: now,
        };
        const result = await batchesCollection().insertOne(batch);
        res.status(201).json({ success: true, batch: serializeBatch({ ...batch, _id: result.insertedId }) });
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || "Failed to create batch" });
    }
}

export async function getMyBatches(req, res) {
    if (req.user?.role !== "operator") return res.status(403).json({ message: "Operator access is required" });
    const filter = { operatorId: userId(req) };
    if (req.query.status) filter.status = req.query.status;
    const batches = await batchesCollection().find(filter).sort({ createdAt: -1 }).toArray();
    res.json({ batches: batches.map(serializeBatch) });
}

export async function updateBatch(req, res) {
    if (req.user?.role !== "operator") return res.status(403).json({ message: "Operator access is required" });
    if (!isOperatorVerified(req)) return res.status(403).json({ message: "Operator account is not verified" });
    const batch = await batchesCollection().findOne(batchFilter(req.params.id));
    if (!batch) return res.status(404).json({ message: "Batch not found" });
    if (batch.operatorId !== userId(req)) return res.status(403).json({ message: "You can only edit your own batches" });
    if (batch.status !== "open") return res.status(400).json({ message: "Only open batches can be edited" });

    try {
        const values = validateBatchBody(req.body);
        const soldKg = Number(batch.totalKg) - Number(batch.availableKg);
        if (values.totalKg < soldKg) return res.status(400).json({ message: `Total kg cannot be below ${soldKg} kg already sold` });

        const cropId = String(req.body.cropId);
        const crop = await getDB().collection("crops").findOne({
            $or: [{ id: cropId }, ...(validObjectId(cropId) ? [{ _id: new ObjectId(cropId) }] : [])],
        });
        if (!crop) return res.status(400).json({ message: "Invalid crop" });

        const update = {
            cropId,
            cropName: crop.name,
            category: crop.category,
            title: req.body.title.trim(),
            description: req.body.description.trim(),
            image: req.body.image.trim(),
            district: req.body.district,
            harvestDate: values.harvestDate,
            totalKg: values.totalKg,
            availableKg: values.totalKg - soldKg,
            pricePerKg: values.pricePerKg,
            minOrderKg: values.minOrderKg,
            deliveryCharge: values.deliveryCharge,
            updatedAt: new Date(),
        };
        await batchesCollection().updateOne({ _id: batch._id }, { $set: update });
        res.json({ success: true, message: "Batch updated successfully" });
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || "Failed to update batch" });
    }
}

export async function deleteBatch(req, res) {
    if (req.user?.role !== "operator" && req.user?.role !== "admin") return res.status(403).json({ message: "Access denied" });
    if (req.user.role === "operator" && !isOperatorVerified(req)) return res.status(403).json({ message: "Operator account is not verified" });
    const batch = await batchesCollection().findOne(batchFilter(req.params.id));
    if (!batch) return res.status(404).json({ message: "Batch not found" });
    if (req.user.role !== "admin" && batch.operatorId !== userId(req)) return res.status(403).json({ message: "You can only delete your own batches" });
    const activeOrders = await getDB().collection("orders").countDocuments({
        batchId: batch._id.toString(),
        paymentStatus: { $in: ["pending", "paid", "refund_pending"] },
    });
    if (activeOrders > 0) return res.status(400).json({ message: "Batches with confirmed or in-progress orders cannot be deleted" });
    // A new order reserves stock first, so changed stock means someone just started checkout.
    const result = await batchesCollection().deleteOne({ _id: batch._id, availableKg: batch.availableKg });
    if (result.deletedCount === 0) return res.status(409).json({ message: "The batch changed. Please refresh and retry." });
    res.json({ success: true, message: "Batch deleted successfully" });
}

export async function updateBatchStatus(req, res) {
    if (req.user?.role !== "operator") return res.status(403).json({ message: "Operator access is required" });
    if (!isOperatorVerified(req)) return res.status(403).json({ message: "Operator account is not verified" });
    const batch = await batchesCollection().findOne(batchFilter(req.params.id));
    if (!batch) return res.status(404).json({ message: "Batch not found" });
    if (batch.operatorId !== userId(req)) return res.status(403).json({ message: "You can only update your own batches" });

    const { status } = req.body;
    if (!nextStatuses[batch.status]?.includes(status)) {
        return res.status(400).json({ message: `A batch that is ${batch.status} cannot be changed to ${status}` });
    }

    // Update the batch before its orders, so a payment arriving now sees the new status.
    const result = await batchesCollection().updateOne(
        { _id: batch._id, status: batch.status },
        { $set: { status, updatedAt: new Date() } },
    );
    if (result.matchedCount === 0) return res.status(409).json({ message: "The batch status changed. Please refresh and retry." });
    await syncPaidOrders(batch._id.toString(), status);
    res.json({ success: true, message: "Batch status updated" });
}

export async function getBatchOrders(req, res) {
    const batch = await batchesCollection().findOne(batchFilter(req.params.id));
    if (!batch) return res.status(404).json({ message: "Batch not found" });
    if (req.user?.role !== "admin" && batch.operatorId !== userId(req)) return res.status(403).json({ message: "You can only view your own batch orders" });

    const db = getDB();
    const orders = await db.collection("orders").find({ batchId: batch._id.toString() }).sort({ createdAt: -1 }).toArray();
    const confirmed = orders.filter((order) => order.paymentStatus === "paid");
    const totalKgSold = confirmed.reduce((sum, order) => sum + Number(order.quantityKg), 0);
    const revenue = confirmed.reduce((sum, order) => sum + Number(order.totalAmount), 0);
    res.json({
        batch: serializeBatch(batch),
        orders: orders.map((order) => ({ ...order, id: order._id.toString(), _id: order._id.toString(), createdAt: order.createdAt?.toISOString?.() })),
        summary: {
            totalOrders: confirmed.length,
            totalKgSold,
            kgLeft: Number(batch.availableKg),
            revenue,
        },
    });
}
