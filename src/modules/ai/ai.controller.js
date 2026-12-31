import * as aiService from "./ai.service.js";

export async function chat(req, res) {
    res.json({ reply: await aiService.chat(req.body?.messages) });
}
