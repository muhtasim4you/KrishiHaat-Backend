import { findAllBatches } from "../batch/batch.service.js";
import { findAllPayments } from "../payment/payment.service.js";
import { findUsers, setVerification } from "../user/user.service.js";
import * as adminService from "./admin.service.js";

export async function listUsers(req, res) {
    res.json({ users: await findUsers(req.query.role) });
}

export async function setUserVerification(req, res) {
    const user = await setVerification(req.params.id, req.body?.isVerified);
    res.json({ success: true, isVerified: user.isVerified });
}

export async function listBatches(req, res) {
    res.json({ batches: await findAllBatches(req.query.status) });
}

export async function listPayments(req, res) {
    res.json({ payments: await findAllPayments(req.query.status) });
}

export async function getStats(req, res) {
    res.json(await adminService.getAdminStats());
}
