import mongoose from "mongoose";
import { httpError } from "../../utils/httpError.js";
import { Crop } from "../crop/crop.model.js";
import { Order } from "../order/order.model.js";
import { CHECKOUT_MINUTES } from "../order/order.service.js";
import { Batch } from "./batch.model.js";

const editableFields = [
    "title", "description", "image", "district", "harvestDate",
    "totalKg", "pricePerKg", "minOrderKg", "deliveryCharge",
];

const sortOptions = {
    latest: { createdAt: -1 },
    soonest: { harvestDate: 1 },
    "price-asc": { pricePerKg: 1 },
    "price-desc": { pricePerKg: -1 },
};

// What each status can change to, and what happens to the batch's paid orders.
const statusRules = {
    open: {
        dispatched: { from: "confirmed", set: { status: "dispatched" } },
        cancelled: { from: "confirmed", set: { status: "cancelled", paymentStatus: "refund_pending" } },
    },
    dispatched: {
        delivered: { from: "dispatched", set: { status: "delivered" } },
    },
};

function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function pickFields(body = {}) {
    return Object.fromEntries(editableFields.map((key) => [key, body[key]]));
}

async function findActiveCrop(cropId, currentCropId) {
    const crop = mongoose.isValidObjectId(cropId) ? await Crop.findById(cropId) : null;
    if (!crop) throw httpError(400, "Invalid crop");
    if (!crop.isActive && !crop._id.equals(currentCropId)) throw httpError(400, "Selected crop is inactive");
    return crop;
}

async function findOwnBatch(id, operatorEmail) {
    const batch = await getBatch(id);
    if (batch.operatorEmail !== operatorEmail) throw httpError(403, "You can only manage your own batches");
    return batch;
}

export async function findBatches(query) {
    const page = Math.max(1, Math.trunc(Number(query.page)) || 1);
    const limit = Math.min(50, Math.max(1, Math.trunc(Number(query.limit)) || 9));

    const filter = { status: "open" };
    if (query.category) filter.category = String(query.category);
    if (query.district) filter.district = String(query.district);
    if (query.availableOnly === "true") filter.availableKg = { $gt: 0 };
    if (query.search?.trim()) {
        const search = { $regex: escapeRegex(query.search.trim()), $options: "i" };
        filter.$or = [{ title: search }, { cropName: search }];
    }

    const sort = { ...(sortOptions[query.sort] || sortOptions.latest), _id: 1 };
    const [batches, total] = await Promise.all([
        Batch.find(filter).sort(sort).skip((page - 1) * limit).limit(limit),
        Batch.countDocuments(filter),
    ]);
    return { batches, total, page, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

export async function getBatch(id) {
    const batch = mongoose.isValidObjectId(id) ? await Batch.findById(id) : null;
    if (!batch) throw httpError(404, "Batch not found");
    return batch;
}

export function findOperatorBatches(operatorEmail, status) {
    return Batch.find({ operatorEmail, ...(status && { status: String(status) }) }).sort({ createdAt: -1 });
}

export function findAllBatches(status) {
    return Batch.find(status ? { status: String(status) } : {}).sort({ createdAt: -1 });
}

export async function createBatch(body, operator) {
    const crop = await findActiveCrop(body?.cropId);
    const batch = new Batch({
        ...pickFields(body),
        cropId: crop._id,
        cropName: crop.name,
        category: crop.category,
        availableKg: body.totalKg,
        operatorName: operator.name,
        operatorEmail: operator.email,
        farmName: operator.farmName || operator.name,
    });
    await batch.validate();
    if (batch.harvestDate <= new Date()) throw httpError(400, "Harvest date must be in the future");
    if (batch.minOrderKg > batch.totalKg) throw httpError(400, "Minimum order cannot exceed total kg");
    return batch.save();
}

export async function updateBatch(id, body, operator) {
    const batch = await findOwnBatch(id, operator.email);
    if (batch.status !== "open") throw httpError(400, "Only open batches can be edited");

    const crop = await findActiveCrop(body?.cropId, batch.cropId);
    const { totalKg, availableKg, harvestDate } = batch;
    const soldKg = totalKg - availableKg;

    batch.set({ ...pickFields(body), cropId: crop._id, cropName: crop.name, category: crop.category });
    await batch.validate();
    if (batch.totalKg < soldKg) throw httpError(400, `Total kg cannot be below ${soldKg} kg already sold`);
    if (batch.minOrderKg > batch.totalKg) throw httpError(400, "Minimum order cannot exceed total kg");
    if (batch.harvestDate.getTime() !== harvestDate.getTime() && batch.harvestDate <= new Date()) {
        throw httpError(400, "Harvest date must be in the future");
    }
    batch.availableKg = batch.totalKg - soldKg;

    // Only saves if no payment changed the stock while the operator was editing.
    const changes = batch.toObject();
    delete changes._id;
    delete changes.createdAt;
    delete changes.updatedAt;
    const updated = await Batch.findOneAndUpdate(
        { _id: batch._id, status: "open", totalKg, availableKg },
        { $set: changes },
        { returnDocument: "after" },
    );
    if (!updated) throw httpError(409, "The batch changed while you were editing. Please refresh and retry.");
    return updated;
}

export async function deleteBatch(id, operator) {
    const batch = await findOwnBatch(id, operator.email);
    const checkoutStart = new Date(Date.now() - CHECKOUT_MINUTES * 60 * 1000);
    const activeOrder = await Order.exists({
        batchId: batch._id,
        $or: [
            { paymentStatus: { $in: ["paid", "refund_pending"] } },
            { status: "pending", createdAt: { $gt: checkoutStart } },
        ],
    });
    if (activeOrder) throw httpError(400, "Batches with confirmed or in-progress orders cannot be deleted");

    const result = await Batch.deleteOne({ _id: batch._id, availableKg: batch.availableKg });
    if (result.deletedCount === 0) throw httpError(409, "The batch changed. Please refresh and retry.");
}

export async function changeStatus(id, status, operator) {
    const batch = await findOwnBatch(id, operator.email);

    // The transaction keeps the batch, its orders and any payment arriving now in step.
    return mongoose.connection.transaction(async (session) => {
        const current = await Batch.findById(batch._id).session(session);
        if (!current) throw httpError(404, "Batch not found");
        const rules = statusRules[current.status];
        const rule = rules && Object.hasOwn(rules, String(status)) ? rules[status] : null;
        if (!rule) throw httpError(400, `A batch that is ${current.status} cannot be changed to ${status}`);

        current.status = status;
        await current.save({ session });
        await Order.updateMany({ batchId: current._id, status: rule.from }, { $set: rule.set }, { session });
        return current;
    });
}

export async function getBatchOrders(id, operator) {
    const batch = await findOwnBatch(id, operator.email);
    const [orders, [totals]] = await Promise.all([
        Order.find({ batchId: batch._id }).sort({ createdAt: -1 }),
        Order.aggregate([
            { $match: { batchId: batch._id, paymentStatus: "paid" } },
            {
                $group: {
                    _id: null,
                    totalOrders: { $sum: 1 },
                    totalKgSold: { $sum: "$quantityKg" },
                    revenue: { $sum: "$totalAmount" },
                },
            },
        ]),
    ]);
    const { totalOrders = 0, totalKgSold = 0, revenue = 0 } = totals || {};
    return { batch, orders, summary: { totalOrders, totalKgSold, revenue, kgLeft: batch.availableKg } };
}
