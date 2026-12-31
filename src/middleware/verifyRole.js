import { User } from "../modules/user/user.model.js";

// Runs after verifyToken. The role is read from the database, so changes apply immediately.
function requireRole(role, message) {
    return async (req, res, next) => {
        const user = await User.findOne({ email: req.user.email });
        if (user?.role !== role) return res.status(403).json({ message });
        req.user = user;
        next();
    };
}

export const verifyUser = requireRole("user", "Buyer account access is required");
export const verifyOperator = requireRole("operator", "Operator access is required");
export const verifyAdmin = requireRole("admin", "Admin access is required");

// Runs after verifyOperator, on every route that changes a batch.
export function requireVerifiedOperator(req, res, next) {
    if (!req.user.isVerified) return res.status(403).json({ message: "Operator account is not verified" });
    next();
}
