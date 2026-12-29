import "dotenv/config";
import { randomUUID } from "node:crypto";
import express from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { CriterionWeight, DecisionModel } from "./supportingModels.js";
import { Criterion, kriteriaModel } from "./kriteriaModel.js";
import { alternatifModel as Supplier } from "./alternatifModel.js";
import { perhitunganModel } from "./perhitunganModel.js";
import { laporanModel } from "./laporanModel.js";
import { usersModel } from "./usersModel.js";
import { createUsersController } from "./usersController.js";
import { createAuthController } from "./authController.js";
import { createKriteriaController } from "./kriteriaController.js";
import { createPerhitunganController, fingerprintCriteria, fingerprintInputs } from "./perhitunganController.js";
import { createLaporanController } from "./laporanController.js";
import {
  alternativeInput,
  alternativesWithEvaluations,
  createAlternatifController,
  saveAlternativeEvaluations
} from "./alternatifController.js";
import { calculateFuzzyAHPWeights, calculateFuzzyAHPDetails, calculateRanking } from "./decision.js";
import { roleAllowed } from "./permissions.js";
import { nextAvailableAlternativeId } from "./alternativeIds.js";
import { syncThesisData } from "./seedSkripsi.js";

const app = express();
const port = Number(process.env.PORT || 4000);
const jwtSecret = process.env.JWT_SECRET;
mongoose.set("autoIndex", false);

const roleNames = { admin: "Admin", staff: "Staf Pengadaan", manager: "Manajer Pengadaan" };
const roleKeys = Object.fromEntries(Object.entries(roleNames).map(([key, value]) => [value, key]));

if (!jwtSecret || jwtSecret.length < 24) {
  throw new Error("JWT_SECRET wajib diisi dengan minimal 24 karakter.");
}

const allowedOrigins = new Set([
  process.env.CLIENT_ORIGIN || "http://localhost:5173",
  ...(process.env.NODE_ENV === "production" ? [] : ["http://localhost:5173", "http://127.0.0.1:5173"])
]);
function isDevelopmentOrigin(origin) {
  if (process.env.NODE_ENV === "production") return false;
  let url;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  const port = Number(url.port);
  if (url.protocol !== "http:" || port < 5173 || port > 5199) return false;
  if (["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) return true;
  if (!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(url.hostname)) return false;
  const octets = url.hostname.split(".").map(Number);
  if (octets.some((octet) => octet > 255)) return false;
  const [first, second] = octets;
  return first === 10
    || (first === 172 && second >= 16 && second <= 31)
    || (first === 192 && second === 168);
}
function isAllowedOrigin(origin) {
  if (!origin) return true;
  if (allowedOrigins.has(origin)) return true;
  if (isDevelopmentOrigin(origin)) return true;
  try {
    return process.env.NODE_ENV === "production"
      && new URL(origin).hostname.endsWith(".vercel.app");
  } catch {
    return false;
  }
}
app.use(cors({
  origin(origin, callback) {
    callback(null, isAllowedOrigin(origin));
  }
}));
app.use(express.json({ limit: "1mb" }));

const asyncRoute = (handler) => (request, response, next) =>
  Promise.resolve(handler(request, response, next)).catch(next);

class InputError extends Error {}

function modelIdFrom(value) {
  if (typeof value !== "string" || !mongoose.isValidObjectId(value)) {
    throw new InputError("Pilih penilaian yang valid.");
  }
  return new mongoose.Types.ObjectId(value);
}

async function requireDecisionModel(value) {
  const decisionModel = await DecisionModel.findById(modelIdFrom(value));
  if (!decisionModel) throw new InputError("Penilaian tidak ditemukan.");
  return decisionModel;
}

const MAX_SIGNED_BIGINT = 9223372036854775807n;

function phoneNumber(value, field = "Nomor handphone") {
  const digits = requiredText(value, field);
  if (!/^\d{1,20}$/.test(digits)) {
    throw new InputError(`${field} harus berisi 1 sampai 20 digit.`);
  }
  const number = BigInt(digits);
  if (number > MAX_SIGNED_BIGINT) {
    throw new InputError(`${field} melebihi batas BIGINT.`);
  }
  return number;
}

function migratePhoneNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const digits = String(value).replace(/\D/g, "");
  if (!/^\d{1,20}$/.test(digits)) {
    throw new Error("Migrasi users dihentikan: nilai no_hp lama bukan angka 1 sampai 20 digit.");
  }
  const number = BigInt(digits);
  if (number > MAX_SIGNED_BIGINT) {
    throw new Error("Migrasi users dihentikan: nilai no_hp lama melebihi batas BIGINT.");
  }
  return number;
}

async function requireAuth(request, response, next) {
  const token = request.headers.authorization?.replace(/^Bearer\s+/i, "");
  if (!token) return response.status(401).json({ message: "Silakan masuk terlebih dahulu." });
  let payload;
  try {
    payload = jwt.verify(token, jwtSecret);
  } catch {
    return response.status(401).json({ message: "Sesi tidak valid atau telah berakhir. Silakan masuk kembali." });
  }
  try {
    const user = await usersModel.findById(payload.id);
    if (!user) return response.status(401).json({ message: "Akun tidak ditemukan. Silakan hubungi administrator." });
    request.auth = { id: user._id, role: roleKeys[user.role], name: user.nama_lengkap };
    return next();
  } catch (error) {
    return next(error);
  }
}

const allowRoles = (...roles) => (request, response, next) =>
  roleAllowed(request.auth.role, roles)
    ? next()
    : response.status(403).json({ message: "Anda tidak memiliki akses untuk tindakan ini." });

function requiredText(value, field) {
  if (typeof value !== "string" || !value.trim()) throw new InputError(`${field} wajib diisi.`);
  return value.trim();
}

function publicUser(user) {
  return {
    id_users: user._id,
    username: user.username,
    nama_lengkap: user.nama_lengkap,
    email: user.email,
    no_hp: user.no_hp === null || user.no_hp === undefined ? "" : user.no_hp.toString(),
    role: user.role
  };
}

function pageNumber(value) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

app.get("/api/health", (_request, response) => response.json({ status: "ok" }));

app.use("/api/auth", createAuthController({ usersModel, asyncRoute, publicUser, jwtSecret, roleKeys, requireAuth }));
app.use("/api", requireAuth);

const usersController = createUsersController({
  usersModel,
  asyncRoute,
  allowRoles,
  roleKeys,
  escapeRegex,
  pageNumber,
  publicUser,
  requiredText,
  phoneNumber
});
app.use("/api/users", usersController);
app.use("/api/criteria", createKriteriaController({
  kriteriaModel,
  CriterionWeight,
  asyncRoute,
  allowRoles,
  requireDecisionModel,
  requiredText,
  InputError,
  calculateFuzzyAHPWeights,
  calculateFuzzyAHPDetails,
  fingerprintCriteria
}));
app.use("/api/alternatives", createAlternatifController({
  asyncRoute,
  allowRoles,
  requireDecisionModel,
  pageNumber,
  escapeRegex,
  requiredText,
  InputError
}));
app.use("/api", createPerhitunganController({
  perhitunganModel,
  laporanModel,
  Criterion,
  Supplier,
  CriterionWeight,
  asyncRoute,
  allowRoles,
  requireDecisionModel,
  alternativesWithEvaluations,
  calculateRanking,
  fingerprintCriteria,
  fingerprintInputs
}));
app.use("/api", createLaporanController({
  laporanModel,
  perhitunganModel,
  asyncRoute,
  allowRoles,
  requireDecisionModel
}));

app.get("/api/decision-models", allowRoles("staff", "manager"), asyncRoute(async (_request, response) => {
  const decisionModels = await DecisionModel.find().sort({ createdAt: 1, _id: 1 }).lean();
  const criterionCounts = await Criterion.aggregate([
    { $group: { _id: "$decisionModel", count: { $sum: 1 } } }
  ]);
  const alternativeCounts = await Supplier.aggregate([
    { $group: { _id: "$decisionModel", count: { $sum: 1 } } }
  ]);
  const criteriaByModel = new Map(criterionCounts.map((entry) => [entry._id.toString(), entry.count]));
  const alternativesByModel = new Map(alternativeCounts.map((entry) => [entry._id.toString(), entry.count]));
  return response.json(decisionModels.map((model) => ({
    ...model,
    criterionCount: criteriaByModel.get(model._id.toString()) || 0,
    alternativeCount: alternativesByModel.get(model._id.toString()) || 0
  })));
}));

app.post("/api/decision-models", allowRoles("manager"), asyncRoute(async (request, response) => {
  const name = requiredText(request.body.name, "Nama penilaian");
  const objectName = requiredText(request.body.objectName, "Nama objek yang dinilai");
  if (name.length > 100 || objectName.length > 60) {
    throw new InputError("Nama paket maksimal 100 karakter dan nama objek maksimal 60 karakter.");
  }
  const decisionModel = await DecisionModel.create({ name, objectName, createdBy: request.auth.id });
  return response.status(201).json(decisionModel);
}));

app.patch("/api/decision-models/:id", allowRoles("manager"), asyncRoute(async (request, response) => {
  const decisionModel = await DecisionModel.findById(request.params.id);
  if (!decisionModel) return response.status(404).json({ message: "Penilaian tidak ditemukan." });
  const name = request.body.name === undefined ? decisionModel.name : requiredText(request.body.name, "Nama penilaian");
  const objectName = request.body.objectName === undefined ? decisionModel.objectName : requiredText(request.body.objectName, "Nama objek yang dinilai");
  if (name.length > 100 || objectName.length > 60) {
    throw new InputError("Nama penilaian maksimal 100 karakter dan nama objek maksimal 60 karakter.");
  }
  decisionModel.name = name;
  decisionModel.objectName = objectName;
  await decisionModel.save();
  return response.json(decisionModel);
}));

app.delete("/api/decision-models/:id", allowRoles("manager"), asyncRoute(async (request, response) => {
  const decisionModel = await DecisionModel.findById(request.params.id);
  if (!decisionModel) return response.status(404).json({ message: "Penilaian tidak ditemukan." });
  const criteria = await Criterion.find({ decisionModel: decisionModel._id }, "_id").lean();
  const criterionIds = criteria.map((criterion) => criterion._id);
  const removals = [
    Supplier.deleteMany({ decisionModel: decisionModel._id }),
    Criterion.deleteMany({ decisionModel: decisionModel._id }),
    Criterion.updateMany({}, { $pull: { pairwise: { criterion: { $in: criterionIds } } } }),
    CriterionWeight.deleteOne({ _id: decisionModel._id.toString() }),
    perhitunganModel.deleteMany({ decisionModel: decisionModel._id }),
    laporanModel.deleteMany({ decisionModel: decisionModel._id }),
    decisionModel.deleteOne()
  ];
  const legacyCollectionNames = new Set(
    (await mongoose.connection.db.listCollections({}, { nameOnly: true }).toArray())
      .map((collection) => collection.name)
  );
  for (const collectionName of ["calculations", "perhitungan", "laporan"]) {
    if (legacyCollectionNames.has(collectionName)) {
      removals.push(mongoose.connection.collection(collectionName).deleteMany({
        decisionModel: decisionModel._id
      }));
    }
  }
  await Promise.all(removals);
  return response.status(204).end();
}));

app.use((error, _request, response, _next) => {
  if (error.code === 11000) return response.status(409).json({ message: "Data dengan nilai unik tersebut sudah digunakan." });
  if (error.name === "ValidationError" || error.name === "CastError") return response.status(400).json({ message: error.message });
  if (error instanceof InputError) return response.status(400).json({ message: error.message });
  console.error(error);
  return response.status(error.status || 500).json({ message: "Terjadi kesalahan pada server." });
});

async function seedDemoData() {
  if (await usersModel.countDocuments()) return;
  if (process.env.NODE_ENV === "production") {
    const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
    const username = process.env.BOOTSTRAP_ADMIN_USERNAME?.trim() || email?.split("@")[0];
    const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !username || !password || password.length < 16) {
      throw new Error("Database produksi kosong: isi BOOTSTRAP_ADMIN_USERNAME, BOOTSTRAP_ADMIN_EMAIL, dan BOOTSTRAP_ADMIN_PASSWORD (minimal 16 karakter) untuk membuat admin pertama.");
    }
    const id_users = "U01";
    await usersModel.create({
      _id: id_users,
      username,
      nama_lengkap: "Administrator",
      email,
      no_hp: "",
      password: await bcrypt.hash(password, 12),
      role: "Admin"
    });
    return;
  }
  await usersModel.create([
    { _id: "U01", username: "admin", nama_lengkap: "Administrator", email: "admin@spk.local", no_hp: "", password: await bcrypt.hash("Admin123!", 12), role: "Admin" },
    { _id: "U02", username: "staff", nama_lengkap: "Staf Pengadaan", email: "staff@spk.local", no_hp: "", password: await bcrypt.hash("Staff123!", 12), role: "Staf Pengadaan" },
    { _id: "U03", username: "manager", nama_lengkap: "Manajer Pengadaan", email: "manager@spk.local", no_hp: "", password: await bcrypt.hash("Manager123!", 12), role: "Manajer Pengadaan" }
  ]);
  await syncThesisData();
}

async function migrateDecisionModels() {
  let defaultModel = await DecisionModel.findOne().sort({ createdAt: 1, _id: 1 });
  if (!defaultModel) {
    const manager = await usersModel.findOne({ role: "Manajer Pengadaan" }).sort({ _id: 1 });
    const creator = manager || await usersModel.findOne().sort({ _id: 1 });
    if (!creator) throw new Error("Tidak dapat menyiapkan penilaian tanpa akun pengguna.");
    defaultModel = await DecisionModel.create({
      name: "Seleksi Supplier",
      objectName: "Supplier",
      createdBy: creator._id
    });
  }

  const collectionNames = new Set(
    (await mongoose.connection.db.listCollections({}, { nameOnly: true }).toArray())
      .map((collection) => collection.name)
  );
  const decisionModelMigrations = [
    Criterion.updateMany(
      { $or: [{ decisionModel: { $exists: false } }, { decisionModel: null }] },
      { $set: { decisionModel: defaultModel._id } }
    ),
    Supplier.updateMany(
      { $or: [{ decisionModel: { $exists: false } }, { decisionModel: null }] },
      { $set: { decisionModel: defaultModel._id } }
    ),
    perhitunganModel.updateMany(
      { $or: [{ decisionModel: { $exists: false } }, { decisionModel: null }] },
      { $set: { decisionModel: defaultModel._id } }
    )
  ];
  if (collectionNames.has("calculations")) {
    decisionModelMigrations.push(
      mongoose.connection.collection("calculations").updateMany(
        { $or: [{ decisionModel: { $exists: false } }, { decisionModel: null }] },
        { $set: { decisionModel: defaultModel._id } }
      )
    );
  }
  await Promise.all(decisionModelMigrations);

  const weightsCollection = mongoose.connection.collection("criterionweights");
  const legacyWeights = await weightsCollection.findOne({ _id: "active" });
  if (legacyWeights) {
    await weightsCollection.updateOne(
      { _id: defaultModel._id.toString() },
      { $setOnInsert: { ...legacyWeights, _id: defaultModel._id.toString(), decisionModel: defaultModel._id } },
      { upsert: true }
    );
    await weightsCollection.deleteOne({ _id: "active" });
  }

  const calculationsCollection = mongoose.connection.collection("calculations");
  const oldCalculations = await calculationsCollection.find({ decisionModel: defaultModel._id }).toArray();
  for (const calculation of oldCalculations) {
    if (!calculation.rankings?.some((ranking) => ranking.supplierId || ranking.supplier)) continue;
    const rankings = calculation.rankings.map((ranking) => ({
      alternative: ranking.alternative || ranking.supplier,
      alternativeId: ranking.alternativeId || ranking.supplierId,
      score: ranking.score,
      rank: ranking.rank
    }));
    await calculationsCollection.updateOne({ _id: calculation._id }, { $set: { rankings } });
  }

  await DecisionModel.createIndexes();
}

async function migratePerhitunganCollection() {
  const db = mongoose.connection.db;
  const collectionNames = new Set(
    (await db.listCollections({}, { nameOnly: true }).toArray())
      .map((collection) => collection.name)
  );
  if (!collectionNames.has("calculations")) return;

  const source = db.collection("calculations");
  const target = db.collection("perhitungan");
  const validDecisionModelIds = new Set(
    (await DecisionModel.find({}, "_id").lean()).map((model) => model._id.toString())
  );
  const cursor = source.find({});
  let batch = [];
  let copied = 0;

  async function copyBatch(documents) {
    if (!documents.length) return;
    await target.bulkWrite(documents.map((document) => ({
      updateOne: {
        filter: { _id: document._id },
        update: { $setOnInsert: document },
        upsert: true
      }
    })), { ordered: false });
    const ids = documents.map((document) => document._id);
    const migratedCount = await target.countDocuments({ _id: { $in: ids } });
    if (migratedCount !== ids.length) {
      throw new Error("Migrasi perhitungan dihentikan: tidak semua rekaman lama berhasil disalin.");
    }
    copied += documents.length;
  }

  for await (const document of cursor) {
    if (!document.decisionModel || !validDecisionModelIds.has(document.decisionModel.toString())) continue;
    batch.push(document);
    if (batch.length === 500) {
      await copyBatch(batch);
      batch = [];
    }
  }
  await copyBatch(batch);
  if (copied) console.log(`Migrasi perhitungan selesai: ${copied} rekaman diperiksa.`);
}

async function migrateLaporanCollection() {
  const db = mongoose.connection.db;
  const collectionNames = new Set(
    (await db.listCollections({}, { nameOnly: true }).toArray())
      .map((collection) => collection.name)
  );
  if (!collectionNames.has("laporan")) await db.createCollection("laporan");
  if (!collectionNames.has("perhitungan")) return;

  const source = db.collection("perhitungan");
  const target = db.collection("laporan");
  const validDecisionModelIds = new Set(
    (await DecisionModel.find({}, "_id").lean()).map((model) => model._id.toString())
  );
  const cursor = source.find({});
  let batch = [];
  let copied = 0;

  async function copyBatch(documents) {
    if (!documents.length) return;
    await target.bulkWrite(documents.map((document) => ({
      updateOne: {
        filter: { _id: document._id },
        update: { $setOnInsert: document },
        upsert: true
      }
    })), { ordered: false });
    const ids = documents.map((document) => document._id);
    const migratedCount = await target.countDocuments({ _id: { $in: ids } });
    if (migratedCount !== ids.length) {
      throw new Error("Migrasi laporan dihentikan: tidak semua snapshot berhasil disalin.");
    }
    copied += documents.length;
  }

  for await (const document of cursor) {
    if (!document.decisionModel || !validDecisionModelIds.has(document.decisionModel.toString())) continue;
    batch.push(document);
    if (batch.length === 500) {
      await copyBatch(batch);
      batch = [];
    }
  }
  await copyBatch(batch);
  await laporanModel.createIndexes();
  if (copied) console.log(`Migrasi laporan selesai: ${copied} snapshot diperiksa.`);
}

async function migrateAlternativeDisplayIds() {
  const decisionModels = await DecisionModel.find({}, "_id").lean();
  for (const decisionModel of decisionModels) {
    const alternatives = await Supplier.find({ decisionModel: decisionModel._id })
      .sort({ _id: 1 })
      .lean();
    const usedIds = alternatives.map((alternative) => alternative.displayId).filter(Boolean);
    for (const alternative of alternatives) {
      if (alternative.displayId) continue;
      const displayId = nextAvailableAlternativeId(usedIds);
      await Supplier.updateOne({ _id: alternative._id }, { $set: { displayId } });
      usedIds.push(displayId);
    }
  }
}

async function migrateKriteriaCollection() {
  const db = mongoose.connection.db;
  const collectionNames = new Set(
    (await db.listCollections({}, { nameOnly: true }).toArray())
      .map((collection) => collection.name)
  );
  const knownNames = ["criteria", "criterions", "kriteria"];
  const existingNames = knownNames.filter((name) => collectionNames.has(name));
  const populatedNames = [];
  for (const name of existingNames) {
    if (await db.collection(name).countDocuments()) populatedNames.push(name);
  }
  if (populatedNames.length > 1) {
    throw new Error(
      `Migrasi kriteria dihentikan: beberapa koleksi masih berisi data (${populatedNames.join(", ")}). Satukan/cadangkan data terlebih dahulu.`
    );
  }

  const sourceName = populatedNames[0];
  if (sourceName && sourceName !== "kriteria") {
    if (collectionNames.has("kriteria")) await db.dropCollection("kriteria");
    await db.collection(sourceName).rename("kriteria");
    collectionNames.delete(sourceName);
    collectionNames.add("kriteria");
    console.log(`Koleksi MongoDB "${sourceName}" berhasil dimigrasikan ke "kriteria".`);
  }

  if (!collectionNames.has("kriteria")) await db.createCollection("kriteria");
  for (const name of ["criteria", "criterions"]) {
    if (collectionNames.has(name)) {
      await db.dropCollection(name);
      console.log(`Koleksi MongoDB "${name}" kosong dihapus setelah migrasi.`);
    }
  }
}

async function migrateKriteriaIdentifiers() {
  await mongoose.connection.collection("kriteria").updateMany(
    {
      $or: [
        { id_kriteria: { $exists: false } },
        { $expr: { $ne: ["$id_kriteria", "$_id"] } }
      ]
    },
    [{ $set: { id_kriteria: "$_id" } }]
  );
  await kriteriaModel.createIndexes();
}

async function migrateUsersCollection() {
  const usersCollection = mongoose.connection.collection("users");
  const users = await usersCollection.find({}).toArray();
  if (users.length && users.every((user) =>
    typeof user._id === "string"
    && /^U\d{2,}$/.test(user._id)
    && user.id_users === undefined
    && user.username
    && user.nama_lengkap
    && roleKeys[user.role]
  )) {
    await usersModel.createIndexes();
    return;
  }
  await usersCollection.updateMany(
    { jabatan: { $exists: true } },
    { $unset: { jabatan: "" } }
  );
  const legacyUsers = users.filter((user) =>
    typeof user._id !== "string"
    || !user.id_users
    || !user.username
    || !user.nama_lengkap
    || !roleKeys[user.role]
  );

  if (legacyUsers.length) {
    const indexes = await usersCollection.indexes();
    const emailIndex = indexes.find((index) => index.key?.email === 1 && index.unique);
    if (emailIndex) await usersCollection.dropIndex(emailIndex.name);

    const legacyIds = new Set(legacyUsers.map((user) => user._id.toString()));
    const usedUsernames = new Set(users
      .filter((user) => !legacyIds.has(user._id.toString()) && !legacyIds.has(user.id_users))
      .map((user) => user.username)
      .filter(Boolean));
    const migratedUsers = legacyUsers.map((user) => {
      const id_users = typeof user.id_users === "string" && user.id_users
        ? user.id_users
        : user._id.toString();
      const existingMigration = users.find((candidate) => candidate.id_users === id_users);
      let username = existingMigration?.username
        || user.username
        || (typeof user.email === "string" ? user.email.split("@")[0] : "");
      username = username.toLowerCase();
      if (!username) username = `user-${id_users.slice(-8)}`;
      if (usedUsernames.has(username)) {
        const base = username.slice(0, 88);
        username = `${base}-${id_users.slice(-8)}`;
      }
      usedUsernames.add(username);
      const oldRole = roleKeys[user.role] ? user.role : roleNames[user.role] || "Staf Pengadaan";
      return {
        _id: id_users,
        id_users,
        username,
        nama_lengkap: user.nama_lengkap || user.name || username,
        role: oldRole,
        email: user.email,
        no_hp: (() => {
          const number = migratePhoneNumber(user.no_hp);
          return number === null ? null : mongoose.mongo.Long.fromBigInt(number);
        })(),
        password: user.password
      };
    });

    for (const user of migratedUsers) {
      await usersCollection.replaceOne({ _id: user._id }, user, { upsert: true });
    }

    const oldObjectIds = legacyUsers.filter((user) => typeof user._id !== "string").map((user) => user._id);
    if (oldObjectIds.length) await usersCollection.deleteMany({ _id: { $in: oldObjectIds } });
  }

  const legacyPhoneNumbers = await usersCollection.find({ no_hp: { $type: "string" } }).toArray();
  for (const user of legacyPhoneNumbers) {
    const number = migratePhoneNumber(user.no_hp);
    await usersCollection.updateOne(
      { _id: user._id },
      { $set: { no_hp: number === null ? null : mongoose.mongo.Long.fromBigInt(number) } }
    );
  }

  await usersCollection.updateMany({}, {
    $unset: { name: "", active: "", createdAt: "", updatedAt: "", __v: "" }
  });

  const normalizedUsers = await usersCollection
    .find({ _id: { $type: "string" }, id_users: { $type: "string" } })
    .project({ id_users: 1 })
    .toArray();
  const collectionNames = new Set(
    (await mongoose.connection.db.listCollections({}, { nameOnly: true }).toArray())
      .map((collection) => collection.name)
  );
  for (const user of normalizedUsers) {
    if (!mongoose.isValidObjectId(user.id_users)) continue;
    const oldId = new mongoose.Types.ObjectId(user.id_users);
    const migrations = [];
    for (const collection of ["calculations", "perhitungan"]) {
      if (collectionNames.has(collection)) migrations.push(
        mongoose.connection.collection(collection).updateMany(
          { calculatedBy: oldId },
          { $set: { calculatedBy: user.id_users } }
        )
      );
    }
    if (collectionNames.has("determinations")) migrations.push(
      mongoose.connection.collection("determinations").updateMany(
        { decidedBy: oldId },
        { $set: { decidedBy: user.id_users } }
      )
    );
    await Promise.all(migrations);
  }

  const stableUsers = await usersCollection.find({ _id: { $type: "string" } }).sort({ username: 1, _id: 1 }).toArray();
  const references = [
    ["decisionmodels", "createdBy"],
    ["criterionweights", "calculatedBy"],
    ["calculations", "calculatedBy"],
    ["perhitungan", "calculatedBy"],
    ["determinations", "decidedBy"]
  ];
  for (const user of stableUsers) {
    if (user.id_users === user._id) continue;
    await Promise.all(references
      .filter(([collection]) => collectionNames.has(collection))
      .map(([collection, field]) => mongoose.connection.collection(collection).updateMany(
        { [field]: user.id_users },
        { $set: { [field]: user._id } }
      )));
  }

  const needsUserIdReset = stableUsers.some((user) => !/^U\d{2,}$/.test(user.id_users));
  if (needsUserIdReset) {
    for (const user of stableUsers) {
      await usersCollection.updateOne(
        { _id: user._id },
        { $set: { id_users: `MIG-${randomUUID()}` } }
      );
    }
    for (const [index, user] of stableUsers.entries()) {
      await usersCollection.updateOne(
        { _id: user._id },
        { $set: { id_users: `U${String(index + 1).padStart(2, "0")}` } }
      );
    }
  }

  const finalizedUsers = await usersCollection.find({ _id: { $type: "string" } }).toArray();
  const referenceMappings = finalizedUsers
    .filter((user) => user._id !== user.id_users)
    .map((user) => [user._id, user.id_users]);
  if (referenceMappings.length) {
    for (const [collection, field] of references) {
      if (!collectionNames.has(collection)) continue;
      await mongoose.connection.collection(collection).updateMany(
        { [field]: { $in: referenceMappings.map(([oldId]) => oldId) } },
        [{
          $set: {
            [field]: {
              $switch: {
                branches: referenceMappings.map(([oldId, newId]) => ({
                  case: { $eq: [`$${field}`, oldId] },
                  then: newId
                })),
                default: `$${field}`
              }
            }
          }
        }]
      );
    }
  }

  const temporaryName = "users_id_migration";
  const existingCollections = new Set(
    (await mongoose.connection.db.listCollections({}, { nameOnly: true }).toArray())
      .map((collection) => collection.name)
  );
  if (existingCollections.has(temporaryName)) {
    await mongoose.connection.dropCollection(temporaryName);
  }
  const temporaryUsers = mongoose.connection.db.collection(temporaryName);
  const consolidatedUsers = finalizedUsers.map((user) => {
    const { id_users, ...fields } = user;
    return { ...fields, _id: id_users };
  });
  if (consolidatedUsers.length) await temporaryUsers.insertMany(consolidatedUsers);
  if (await temporaryUsers.countDocuments() !== finalizedUsers.length) {
    throw new Error("Migrasi users dihentikan: jumlah user tidak cocok setelah konsolidasi id_users.");
  }
  await temporaryUsers.rename("users", { dropTarget: true });
  await usersModel.createIndexes();
}

async function migrateAlternativesCollection() {
  const db = mongoose.connection.db;
  const collectionNames = new Set(
    (await db.listCollections({}, { nameOnly: true }).toArray())
      .map((collection) => collection.name)
  );
  const sourceSuppliers = collectionNames.has("suppliers")
    ? await db.collection("suppliers").find({}).toArray()
    : [];
  const sourceEvaluations = collectionNames.has("supplier_evaluations")
    ? await db.collection("supplier_evaluations").find({}).toArray()
    : [];
  const alternatives = new Map();
  const evaluationMaps = new Map();
  const supplierIdMap = new Map();
  const rememberEvaluation = (alternativeId, source) => {
    const criterion = source.criterion ?? source.id_kriteria;
    const criterionId = criterion?._id ?? criterion;
    if (!mongoose.isValidObjectId(criterionId)) {
      throw new Error(`Migrasi alternatif dihentikan: evaluasi alternatif ${alternativeId} memiliki kriteria yang tidak valid.`);
    }
    const value = Number(source.value);
    if (!Number.isFinite(value) || value <= 0) {
      throw new Error(`Migrasi alternatif dihentikan: nilai evaluasi alternatif ${alternativeId} bukan angka positif.`);
    }
    const key = alternativeId.toString();
    if (!evaluationMaps.has(key)) evaluationMaps.set(key, new Map());
    evaluationMaps.get(key).set(criterionId.toString(), {
      criterion: new mongoose.Types.ObjectId(criterionId),
      value,
      optionId: source.optionId ?? null,
      optionLabel: source.optionLabel ?? null
    });
  };

  if (collectionNames.has("alternatif")) {
    for (const existing of await db.collection("alternatif").find({}).toArray()) {
      const id = existing.id_suppliers || existing._id.toString();
      const normalized = { ...existing, _id: id, id_suppliers: id };
      alternatives.set(id, normalized);
      for (const evaluation of existing.evaluations || []) rememberEvaluation(id, evaluation);
    }
  }

  for (const source of sourceSuppliers) {
    const id_suppliers = typeof source.id_suppliers === "string" && source.id_suppliers
      ? source.id_suppliers
      : source._id.toString();
    if (id_suppliers.length > 50) {
      throw new Error(`Migrasi suppliers dihentikan: id supplier ${id_suppliers} melebihi 50 karakter.`);
    }
    supplierIdMap.set(source._id.toString(), id_suppliers);
    supplierIdMap.set(id_suppliers, id_suppliers);

    const phoneValue = source.no_telepon ?? source.phone;
    let no_telepon = null;
    if (phoneValue !== null && phoneValue !== undefined && phoneValue !== "") {
      const digits = String(phoneValue).replace(/\D/g, "");
      if (!/^\d{1,20}$/.test(digits) || BigInt(digits) > MAX_SIGNED_BIGINT) {
        throw new Error(`Migrasi suppliers dihentikan: nomor telepon supplier ${id_suppliers} tidak dapat dikonversi ke BIGINT.`);
      }
      no_telepon = mongoose.mongo.Long.fromBigInt(BigInt(digits));
    }
    alternatives.set(id_suppliers, {
      ...alternatives.get(id_suppliers),
      _id: id_suppliers,
      id_suppliers,
      displayId: source.displayId || alternatives.get(id_suppliers)?.displayId,
      nama_supplier: source.nama_supplier || source.companyName || alternatives.get(id_suppliers)?.nama_supplier || `Supplier ${id_suppliers.slice(-8)}`,
      alamat: source.alamat || source.address || alternatives.get(id_suppliers)?.alamat || "",
      no_telepon: phoneValue === undefined ? alternatives.get(id_suppliers)?.no_telepon ?? null : no_telepon,
      email: typeof source.email === "string"
        ? source.email.trim().toLowerCase()
        : alternatives.get(id_suppliers)?.email || "",
      ...(source.decisionModel ? { decisionModel: source.decisionModel } : {}),
      evaluations: []
    });
    for (const evaluation of source.evaluations || []) rememberEvaluation(id_suppliers, evaluation);
  }

  for (const source of sourceEvaluations) {
    const sourceId = source.id_suppliers ?? source.supplierId;
    const alternativeId = supplierIdMap.get(sourceId?.toString()) || sourceId?.toString();
    if (!alternatives.has(alternativeId)) {
      throw new Error(`Migrasi supplier_evaluations dihentikan: alternatif ${sourceId} tidak ditemukan.`);
    }
    rememberEvaluation(alternativeId, source);
  }

  for (const [alternativeId, alternative] of alternatives) {
    alternative.evaluations = [...(evaluationMaps.get(alternativeId)?.values() || [])];
    await db.collection("alternatif").replaceOne({ _id: alternativeId }, alternative, { upsert: true });
  }
  if (await db.collection("alternatif").countDocuments() !== alternatives.size) {
    throw new Error("Migrasi alternatif dihentikan: jumlah data tidak cocok setelah pemindahan.");
  }
  const expectedEvaluationCount = [...evaluationMaps.values()]
    .reduce((total, evaluations) => total + evaluations.size, 0);
  const [evaluationCount] = await db.collection("alternatif").aggregate([
    { $unwind: "$evaluations" },
    { $count: "total" }
  ]).toArray();
  if ((evaluationCount?.total || 0) !== expectedEvaluationCount) {
    throw new Error("Migrasi alternatif dihentikan: jumlah evaluasi tidak cocok setelah pemindahan.");
  }
  const missing = sourceSuppliers.find((source) => {
    const id = supplierIdMap.get(source._id.toString());
    return !alternatives.has(id);
  });
  if (missing) throw new Error(`Migrasi alternatif dihentikan: alternatif ${missing._id} belum tersalin.`);

  if (supplierIdMap.size) {
    for (const collectionName of ["calculations", "perhitungan"]) {
      if (!collectionNames.has(collectionName)) continue;
      const calculationsCollection = db.collection(collectionName);
      for (const calculation of await calculationsCollection.find({}).toArray()) {
        let changed = false;
        const rankings = (calculation.rankings || []).map((ranking) => {
          const mapped = supplierIdMap.get(ranking.supplierId?.toString());
          if (!mapped) return ranking;
          changed = true;
          return { ...ranking, supplierId: mapped };
        });
        if (changed) await calculationsCollection.updateOne({ _id: calculation._id }, { $set: { rankings } });
      }
    }
    if (collectionNames.has("determinations")) {
      const determinationsCollection = db.collection("determinations");
      for (const determination of await determinationsCollection.find({}).toArray()) {
        const mapped = supplierIdMap.get(determination.supplier?.toString());
        if (mapped) await determinationsCollection.updateOne({ _id: determination._id }, { $set: { supplier: mapped } });
      }
    }
  }

  await migrateAlternativeDisplayIds();
  await Supplier.createIndexes();
  if (collectionNames.has("supplier_evaluations")) await db.collection("supplier_evaluations").drop();
  if (collectionNames.has("suppliers")) await db.collection("suppliers").drop();
}

let initializationPromise;

export async function initializeApp() {
  if (!initializationPromise) {
    initializationPromise = (async () => {
      if (mongoose.connection.readyState === 0) {
        await mongoose.connect(process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/spk_supplier");
      }
      await migrateKriteriaCollection();
      await migrateKriteriaIdentifiers();
      await migrateUsersCollection();
      await migrateAlternativesCollection();
      await seedDemoData();
      await migrateDecisionModels();
      await migrateAlternativeDisplayIds();
      await migratePerhitunganCollection();
      await migrateLaporanCollection();
    })();
  }
  await initializationPromise;
  return app;
}

export { app };

if (!process.env.VERCEL) {
  initializeApp()
    .then(() => app.listen(port, () => console.log(`SPK Supplier API berjalan pada http://localhost:${port}`)))
    .catch((error) => {
      console.error("Gagal memulai SPK Supplier API:", error);
      process.exitCode = 1;
    });
}
