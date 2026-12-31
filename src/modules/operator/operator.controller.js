import * as operatorService from "./operator.service.js";

export async function getOperatorStats(req, res) {
    res.json(await operatorService.getOperatorStats(req.user.email));
}
