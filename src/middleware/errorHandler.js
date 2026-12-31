export function errorHandler(error, req, res, _next) {
    if (error.name === "ValidationError") {
        const [first] = Object.values(error.errors);
        return res.status(400).json({ message: first?.message || "Invalid data" });
    }
    if (error.name === "CastError") {
        return res.status(400).json({ message: `Invalid ${error.path}` });
    }
    if (error.code === 11000) {
        return res.status(409).json({ message: "A record with this value already exists" });
    }

    const status = error.status || 500;
    if (status >= 500) console.error(error);
    // Unexpected errors can contain internal details, so only known messages are sent.
    const message = error.status ? error.message : "Internal server error";
    res.status(status).json({ message });
}
