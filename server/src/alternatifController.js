import { randomUUID } from "node:crypto";
import express from "express";
import mongoose from "mongoose";
import { Criterion } from "./kriteriaModel.js";
import { alternatifModel } from "./alternatifModel.js";
import { nextAvailableAlternativeId } from "./alternativeIds.js";

export async function alternativeInput(body, decisionModelId, { InputError, requiredText }) {
  if (!Array.isArray(body.evaluations)) throw new InputError("Nilai evaluasi alternatif wajib diisi.");
  if (body.evaluations.some((item) => !item || typeof item !== "object")) {
    throw new InputError("Format nilai evaluasi alternatif tidak valid.");
  }
  const criteria = await Criterion.find({ decisionModel: decisionModelId }, "_id inputType options").lean();
  const criterionIds = new Set(criteria.map((criterion) => criterion._id.toString()));
  const evaluationIds = body.evaluations.map((item) => item.criterion?.toString());
  if (!criterionIds.size || evaluationIds.length !== criterionIds.size
    || new Set(evaluationIds).size !== evaluationIds.length
    || evaluationIds.some((id) => !mongoose.isValidObjectId(id) || !criterionIds.has(id))) {
    throw new InputError("Isi satu nilai evaluasi yang valid untuk setiap kriteria aktif.");
  }
  const criteriaById = new Map(criteria.map((criterion) => [criterion._id.toString(), criterion]));
  const evaluations = body.evaluations.map((item) => {
    const criterion = criteriaById.get(item.criterion.toString());
    if (criterion.inputType === "enum") {
      const option = criterion.options.find((entry) => entry.id === item.optionId);
      if (!option) throw new InputError(`Pilih salah satu opsi yang tersedia untuk kriteria ${criterion.name}.`);
      return { criterion: item.criterion, value: option.score, optionId: option.id, optionLabel: option.label };
    }
    const value = Number(item.value);
    if (!Number.isFinite(value) || value <= 0) {
      throw new InputError(`Nilai kriteria ${criterion.name} harus berupa angka positif.`);
    }
    return { criterion: item.criterion, value, optionId: null, optionLabel: null };
  });
  const name = requiredText(body.name, "Nama alternatif");
  const description = typeof body.description === "string" ? body.description.trim() : "";
  if (name.length > 100) throw new InputError("Nama alternatif maksimal 100 karakter.");
  if (description.length > 1000) throw new InputError("Deskripsi alternatif maksimal 1000 karakter.");
  return {
    alternativeFields: { nama_supplier: name, alamat: description, decisionModel: decisionModelId },
    evaluations
  };
}

export async function saveAlternativeEvaluations(alternativeId, evaluations) {
  const alternative = await alternatifModel.findById(alternativeId);
  if (!alternative) throw new Error(`Alternatif ${alternativeId} tidak ditemukan saat menyimpan evaluasi.`);
  alternative.evaluations = evaluations.map((item) => ({
    criterion: new mongoose.Types.ObjectId(item.criterion),
    value: item.value,
    optionId: item.optionId ?? null,
    optionLabel: item.optionLabel ?? null
  }));
  await alternative.save();
  return alternative;
}

export async function alternativesWithEvaluations(alternatives, { populate = true } = {}) {
  const populatedAlternatives = populate
    ? await alternatifModel.populate(alternatives, { path: "evaluations.criterion", select: "id_kriteria name unit type" })
    : alternatives;
  return populatedAlternatives.map((document) => {
    const alternative = typeof document.toObject === "function" ? document.toObject() : document;
    return {
      _id: alternative._id,
      id_alternatives: alternative.displayId || alternative.id_suppliers,
      name: alternative.nama_supplier,
      description: alternative.alamat || "",
      decisionModel: alternative.decisionModel?.toString() || null,
      evaluations: (alternative.evaluations || []).map((evaluation) => ({
        criterion: evaluation.criterion,
        value: evaluation.value,
        optionId: evaluation.optionId ?? null,
        optionLabel: evaluation.optionLabel ?? null
      }))
    };
  });
}

export function createAlternatifController({
  asyncRoute,
  allowRoles,
  requireDecisionModel,
  pageNumber,
  escapeRegex,
  requiredText,
  InputError
}) {
  const alternatifController = express.Router();

  alternatifController.get("/", allowRoles("staff"), asyncRoute(async (request, response) => {
    const decisionModel = await requireDecisionModel(request.query.modelId);
    const page = pageNumber(request.query.page);
    const limit = 10;
    const search = escapeRegex(typeof request.query.search === "string" ? request.query.search.trim() : "");
    const filter = search ? {
      $or: [
        { nama_supplier: { $regex: search, $options: "i" } },
        { alamat: { $regex: search, $options: "i" } },
        { id_suppliers: { $regex: search, $options: "i" } },
        { displayId: { $regex: search, $options: "i" } }
      ]
    } : {};
    filter.decisionModel = decisionModel._id;
    const [documents, total] = await Promise.all([
      alternatifModel.aggregate([
        { $match: filter },
        {
          $addFields: {
            _alternativeSequence: {
              $convert: {
                input: { $substrBytes: ["$displayId", 1, 100] },
                to: "long",
                onError: Number.MAX_SAFE_INTEGER,
                onNull: Number.MAX_SAFE_INTEGER
              }
            }
          }
        },
        { $sort: { _alternativeSequence: 1, _id: 1 } },
        { $skip: (page - 1) * limit },
        { $limit: limit },
        { $project: { _alternativeSequence: 0 } }
      ]),
      alternatifModel.countDocuments(filter)
    ]);
    const items = await alternativesWithEvaluations(documents);
    return response.json({ items, page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) });
  }));

  alternatifController.post("/", allowRoles("staff"), asyncRoute(async (request, response) => {
    const decisionModel = await requireDecisionModel(request.body.modelId);
    const { alternativeFields, evaluations } = await alternativeInput(request.body, decisionModel._id, { InputError, requiredText });
    const id_suppliers = randomUUID();
    let alternative;
    for (;;) {
      const currentAlternatives = await alternatifModel.find(
        { decisionModel: decisionModel._id },
        { displayId: 1 }
      ).lean();
      const displayId = nextAvailableAlternativeId(currentAlternatives.map((item) => item.displayId).filter(Boolean));
      try {
        alternative = await alternatifModel.create({ _id: id_suppliers, id_suppliers, displayId, ...alternativeFields });
        break;
      } catch (error) {
        if (error.code !== 11000 || !error.keyPattern?.displayId) throw error;
      }
    }
    const savedAlternative = await saveAlternativeEvaluations(alternative._id, evaluations);
    const [result] = await alternativesWithEvaluations([savedAlternative]);
    return response.status(201).json(result);
  }));

  alternatifController.put("/:id", allowRoles("staff"), asyncRoute(async (request, response) => {
    const decisionModel = await requireDecisionModel(request.body.modelId);
    const alternative = await alternatifModel.findOne({ _id: request.params.id, decisionModel: decisionModel._id });
    if (!alternative) return response.status(404).json({ message: "Alternatif tidak ditemukan." });
    const { alternativeFields, evaluations } = await alternativeInput(request.body, decisionModel._id, { InputError, requiredText });
    Object.assign(alternative, alternativeFields);
    await alternative.save();
    const savedAlternative = await saveAlternativeEvaluations(alternative._id, evaluations);
    const [result] = await alternativesWithEvaluations([savedAlternative]);
    return response.json(result);
  }));

  alternatifController.delete("/:id", allowRoles("staff"), asyncRoute(async (request, response) => {
    const decisionModel = await requireDecisionModel(request.query.modelId);
    const alternative = await alternatifModel.findOneAndDelete({ _id: request.params.id, decisionModel: decisionModel._id });
    if (!alternative) return response.status(404).json({ message: "Alternatif tidak ditemukan." });
    return response.status(204).end();
  }));

  return alternatifController;
}
