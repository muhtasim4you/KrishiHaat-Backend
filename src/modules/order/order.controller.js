import * as orderService from "./order.service.js";

export async function createOrder(req, res) {
    const serverUrl = `${req.protocol}://${req.get("host")}`;
    const checkoutUrl = await orderService.createOrder(req.body, req.user, serverUrl);
    res.status(201).json({ checkoutUrl });
}

export async function listMyOrders(req, res) {
    res.json({ orders: await orderService.findBuyerOrders(req.user.email, req.query.status) });
}
