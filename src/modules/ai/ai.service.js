import { httpError } from "../../utils/httpError.js";
import { Batch } from "../batch/batch.model.js";
import { Crop } from "../crop/crop.model.js";
import { SYSTEM_INSTRUCTION } from "./ai.prompt.js";

const BUSY_MESSAGE = "The assistant is busy right now. Please try again in a moment.";

function cleanMessages(messages) {
    const history = (Array.isArray(messages) ? messages : [])
        .filter((item) => ["user", "assistant"].includes(item?.role) && typeof item.content === "string" && item.content.trim())
        .slice(-12)
        .map((item) => ({
            role: item.role === "assistant" ? "model" : "user",
            parts: [{ text: item.content.trim().slice(0, 2000) }],
        }));
    // Gemini expects a conversation to start and end with the user.
    while (history[0]?.role === "model") history.shift();
    if (history.at(-1)?.role !== "user") throw httpError(400, "Message is required");
    return history;
}

async function buildMarketData() {
    const [batches, crops] = await Promise.all([
        Batch.find({ status: "open", availableKg: { $gt: 0 }, harvestDate: { $gt: new Date() } })
            .sort({ harvestDate: 1 })
            .limit(40),
        Crop.find({ isActive: true }).sort({ name: 1 }),
    ]);
    const batchLines = batches.map((batch) => [
        batch.title, batch.cropName, batch.category, batch.district,
        `${batch.availableKg} kg available`, `BDT ${batch.pricePerKg}/kg`, `minimum ${batch.minOrderKg} kg`,
        `delivery BDT ${batch.deliveryCharge}`, `harvest ${batch.harvestDate.toISOString().slice(0, 10)}`, batch.farmName,
    ].join(" | "));
    const cropLines = crops.map((crop) => `${crop.name} (${crop.category}, ${crop.season})`);
    return `Today: ${new Date().toISOString().slice(0, 10)}

Open batches:
${batchLines.join("\n") || "None right now"}

Crop list:
${cropLines.join("\n") || "None"}`;
}

export async function chat(messages) {
    const contents = cleanMessages(messages);
    if (!process.env.GEMINI_API_KEY) throw httpError(503, "The assistant is not configured yet.");

    const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
    let response;
    try {
        response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
            body: JSON.stringify({
                systemInstruction: { parts: [{ text: `${SYSTEM_INSTRUCTION}\n${await buildMarketData()}` }] },
                contents,
            }),
            signal: AbortSignal.timeout(30000),
        });
    } catch (error) {
        console.error("Gemini request failed:", error.message);
        throw httpError(502, BUSY_MESSAGE);
    }

    if (!response.ok) {
        console.error("Gemini API failed:", response.status, await response.text());
        if (response.status === 429) {
            throw httpError(429, "The assistant has reached its free usage limit. Please try again later.");
        }
        throw httpError(502, BUSY_MESSAGE);
    }

    const data = await response.json();
    const reply = data.candidates?.[0]?.content?.parts?.map((part) => part.text).filter(Boolean).join("\n");
    if (!reply) throw httpError(502, BUSY_MESSAGE);
    return reply;
}
