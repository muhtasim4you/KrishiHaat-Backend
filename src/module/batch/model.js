import { ObjectId } from "mongodb";
import { getDB } from "../../config/db.js";

export function batchesCollection() {
    return getDB().collection("batches");
}

export function validObjectId(id) {
    return /^[0-9a-fA-F]{24}$/.test(id);
}

export function batchFilter(id) {
    return validObjectId(id) ? { _id: new ObjectId(id) } : { id };
}

export function serializeBatch(batch) {
    if (!batch) return null;
    return {
        ...batch,
        id: batch.id || batch._id?.toString(),
        _id: batch._id?.toString(),
        harvestDate: batch.harvestDate instanceof Date ? batch.harvestDate.toISOString() : batch.harvestDate,
        createdAt: batch.createdAt instanceof Date ? batch.createdAt.toISOString() : batch.createdAt,
        updatedAt: batch.updatedAt instanceof Date ? batch.updatedAt.toISOString() : batch.updatedAt,
    };
}

// Paid orders follow the status of their batch.
export async function syncPaidOrders(batchId, batchStatus, orderId) {
    const db = getDB();
    const updatedAt = new Date();
    const orders = { batchId, paymentStatus: "paid", ...(orderId && { _id: orderId }) };

    if (batchStatus === "cancelled") {
        await db.collection("orders").updateMany(orders, { $set: { status: "cancelled", paymentStatus: "refund_pending", updatedAt } });
        await db.collection("payments").updateMany(
            { batchId, status: "VALID", ...(orderId && { orderId: orderId.toString() }) },
            { $set: { status: "REFUND_PENDING", updatedAt } },
        );
    } else if (batchStatus === "dispatched" || batchStatus === "delivered") {
        await db.collection("orders").updateMany(orders, { $set: { status: batchStatus, updatedAt } });
    }
}
