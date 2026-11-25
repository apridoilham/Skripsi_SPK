import express from "express";
import bcrypt from "bcryptjs";
import { nextAvailableUserId } from "./userIds.js";

export function createUsersController({
  usersModel,
  asyncRoute,
  allowRoles,
  roleKeys,
  escapeRegex,
  pageNumber,
  publicUser,
  requiredText,
  phoneNumber
}) {
  const usersController = express.Router();

  usersController.get("/", allowRoles("admin"), asyncRoute(async (request, response) => {
    const page = pageNumber(request.query.page);
    const limit = 10;
    const search = escapeRegex(typeof request.query.search === "string" ? request.query.search.trim() : "");
    const filter = search ? {
      $or: [
        { username: { $regex: search, $options: "i" } },
        { nama_lengkap: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } }
      ]
    } : {};
    const [users, total] = await Promise.all([
      usersModel.find(filter)
        .sort({ _id: 1 })
        .skip((page - 1) * limit)
        .limit(limit),
      usersModel.countDocuments(filter)
    ]);
    response.json({ items: users.map(publicUser), page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) });
  }));

  usersController.post("/", allowRoles("admin"), asyncRoute(async (request, response) => {
    const username = requiredText(request.body.username, "Username");
    const nama_lengkap = requiredText(request.body.nama_lengkap, "Nama lengkap");
    const email = requiredText(request.body.email, "Email").toLowerCase();
    const no_hp = phoneNumber(request.body.no_hp);
    const password = requiredText(request.body.password, "Kata sandi");
    const role = request.body.role;
    if (username.length > 100) return response.status(400).json({ message: "Username maksimal 100 karakter." });
    if (nama_lengkap.length > 255) return response.status(400).json({ message: "Nama lengkap maksimal 255 karakter." });
    if (email.length > 100) return response.status(400).json({ message: "Email maksimal 100 karakter." });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return response.status(400).json({ message: "Format email tidak valid." });
    if (password.length < 8 || password.length > 255) return response.status(400).json({ message: "Kata sandi harus berisi 8 sampai 255 karakter." });
    if (!Object.hasOwn(roleKeys, role)) return response.status(400).json({ message: "Peran pengguna tidak valid." });
    const passwordHash = await bcrypt.hash(password, 12);
    for (;;) {
      const existingIds = await usersModel.find({}, { _id: 1 }).lean();
      const id_users = nextAvailableUserId(existingIds.map((existingUser) => existingUser._id));
      try {
        const user = await usersModel.create({
          _id: id_users, username, nama_lengkap, email, no_hp,
          password: passwordHash, role
        });
        return response.status(201).json(publicUser(user));
      } catch (error) {
        if (error.code !== 11000 || !error.keyPattern?._id) throw error;
      }
    }
  }));

  usersController.patch("/:id_users", allowRoles("admin"), asyncRoute(async (request, response) => {
    const user = await usersModel.findById(request.params.id_users);
    if (!user) return response.status(404).json({ message: "Pengguna tidak ditemukan." });
    if (user._id === request.auth.id && request.body.role !== undefined && request.body.role !== user.role) {
      return response.status(400).json({ message: "Anda tidak dapat mengubah peran akun sendiri." });
    }
    if (request.body.username !== undefined) {
      user.username = requiredText(request.body.username, "Username").toLowerCase();
      if (user.username.length > 100) return response.status(400).json({ message: "Username maksimal 100 karakter." });
    }
    if (request.body.nama_lengkap !== undefined) {
      user.nama_lengkap = requiredText(request.body.nama_lengkap, "Nama lengkap");
      if (user.nama_lengkap.length > 255) return response.status(400).json({ message: "Nama lengkap maksimal 255 karakter." });
    }
    if (request.body.email !== undefined) {
      user.email = requiredText(request.body.email, "Email").toLowerCase();
      if (user.email.length > 100) return response.status(400).json({ message: "Email maksimal 100 karakter." });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email)) return response.status(400).json({ message: "Format email tidak valid." });
    }
    if (request.body.no_hp !== undefined) {
      user.no_hp = phoneNumber(request.body.no_hp);
    }
    if (request.body.role !== undefined) {
      if (!Object.hasOwn(roleKeys, request.body.role)) return response.status(400).json({ message: "Peran pengguna tidak valid." });
      user.role = request.body.role;
    }
    if (request.body.password) {
      if (typeof request.body.password !== "string" || request.body.password.length < 8 || request.body.password.length > 255) {
        return response.status(400).json({ message: "Kata sandi harus berisi 8 sampai 255 karakter." });
      }
      user.password = await bcrypt.hash(request.body.password, 12);
    }
    await user.save();
    return response.json(publicUser(user));
  }));

  usersController.delete("/:id_users", allowRoles("admin"), asyncRoute(async (request, response) => {
    const user = await usersModel.findById(request.params.id_users);
    if (!user) return response.status(404).json({ message: "Pengguna tidak ditemukan." });
    if (user._id === request.auth.id) return response.status(400).json({ message: "Anda tidak dapat menghapus akun sendiri." });
    await user.deleteOne();
    return response.status(204).end();
  }));

  return usersController;
}
