import * as batchService from "./batch.service.js";

export async function listBatches(req, res) {
    res.json(await batchService.findBatches(req.query));
}

export async function getBatch(req, res) {
    res.json({ batch: await batchService.getBatch(req.params.id) });
}

export async function listMyBatches(req, res) {
    res.json({ batches: await batchService.findOperatorBatches(req.user.email, req.query.status) });
}

export async function createBatch(req, res) {
    const batch = await batchService.createBatch(req.body, req.user);
    res.status(201).json({ success: true, batch });
}

export async function updateBatch(req, res) {
    const batch = await batchService.updateBatch(req.params.id, req.body, req.user);
    res.json({ success: true, batch });
}

export async function deleteBatch(req, res) {
    await batchService.deleteBatch(req.params.id, req.user);
    res.json({ success: true, message: "Batch deleted successfully" });
}

export async function changeBatchStatus(req, res) {
    const batch = await batchService.changeStatus(req.params.id, req.body?.status, req.user);
    res.json({ success: true, batch });
}

export async function getBatchOrders(req, res) {
    res.json(await batchService.getBatchOrders(req.params.id, req.user));
}
