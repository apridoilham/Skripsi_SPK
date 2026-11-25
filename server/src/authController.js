import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

export function createAuthController({ usersModel, asyncRoute, publicUser, jwtSecret, roleKeys, requireAuth }) {
  const authController = express.Router();

  authController.post("/login", asyncRoute(async (request, response) => {
    const identifier = typeof request.body.username === "string" ? request.body.username.trim().toLowerCase() : "";
    const password = typeof request.body.password === "string" ? request.body.password : "";
    const user = identifier
      ? await usersModel.findOne({ $or: [{ username: identifier }, { email: identifier }] }).select("+password")
      : null;
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return response.status(401).json({ message: "Username atau kata sandi tidak valid." });
    }
    const token = jwt.sign({ id: user._id, role: roleKeys[user.role], name: user.nama_lengkap }, jwtSecret, { expiresIn: "8h" });
    return response.json({ token, user: publicUser(user) });
  }));

  authController.get("/me", requireAuth, asyncRoute(async (request, response) => {
    const user = await usersModel.findById(request.auth.id);
    if (!user) return response.status(401).json({ message: "Akun tidak ditemukan." });
    return response.json({ user: publicUser(user) });
  }));

  return authController;
}
