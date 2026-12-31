import { httpError } from "../../utils/httpError.js";
import { User } from "./user.model.js";

export function findUsers(role) {
    return User.find(role ? { role: String(role) } : {}).sort({ createdAt: -1 });
}

export async function setVerification(id, isVerified) {
    if (typeof isVerified !== "boolean") throw httpError(400, "isVerified must be a boolean");
    const user = await User.findById(id);
    if (!user) throw httpError(404, "User not found");
    if (user.role !== "operator") throw httpError(400, "Only operator accounts can be verified");
    user.isVerified = isVerified;
    await user.save();
    return user;
}
