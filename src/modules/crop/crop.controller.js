import * as cropService from "./crop.service.js";

export async function listCrops(req, res) {
    res.json({ crops: await cropService.findCrops() });
}

export async function createCrop(req, res) {
    const crop = await cropService.createCrop(req.body);
    res.status(201).json({ success: true, crop });
}

export async function updateCrop(req, res) {
    const crop = await cropService.updateCrop(req.params.id, req.body);
    res.json({ success: true, crop });
}

export async function deleteCrop(req, res) {
    await cropService.deleteCrop(req.params.id);
    res.json({ success: true, message: "Crop deleted successfully" });
}
