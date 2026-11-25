import mongoose from "mongoose";

const usersSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  username: { type: String, required: true, unique: true, trim: true, lowercase: true, maxlength: 100 },
  nama_lengkap: { type: String, required: true, trim: true, maxlength: 255 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 100 },
  no_hp: { type: mongoose.Schema.Types.BigInt, default: null },
  password: { type: String, required: true, select: false, maxlength: 255 },
  role: { type: String, enum: ["Admin", "Manajer Pengadaan", "Staf Pengadaan"], required: true }
}, { versionKey: false });
usersSchema.virtual("id_users")
  .get(function getUserId() { return this._id; })
  .set(function setUserId(value) { this._id = value; });

export const usersModel = mongoose.model("User", usersSchema, "users");
