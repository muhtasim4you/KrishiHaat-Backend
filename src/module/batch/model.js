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
