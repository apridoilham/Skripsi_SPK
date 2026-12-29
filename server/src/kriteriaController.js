import { randomUUID } from "node:crypto";
import express from "express";
import mongoose from "mongoose";
import { alternatifModel } from "./alternatifModel.js";

export function createKriteriaController({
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
}) {
  const kriteriaController = express.Router();

  function criterionOptions(inputType, rawOptions) {
    if (inputType === "numeric") {
      if (rawOptions !== undefined && (!Array.isArray(rawOptions) || rawOptions.length)) {
        throw new InputError("Kriteria numerik tidak menggunakan daftar opsi.");
      }
      return [];
    }
    if (inputType !== "enum" || !Array.isArray(rawOptions) || rawOptions.length < 2) {
      throw new InputError("Kriteria pilihan harus memiliki minimal dua opsi.");
    }
    const options = rawOptions.map((option) => {
      if (!option || typeof option !== "object") throw new InputError("Format opsi kriteria tidak valid.");
      const label = requiredText(option.label, "Label opsi");
      const score = Number(option.score);
      if ((option.id !== undefined && (typeof option.id !== "string" || option.id.length > 50))
        || label.length > 100 || !Number.isFinite(score) || score <= 0) {
        throw new InputError("Setiap opsi harus memiliki label maksimal 100 karakter dan skor positif.");
      }
      return {
        id: typeof option.id === "string" && option.id ? option.id : randomUUID(),
        label,
        score
      };
    });
    if (new Set(options.map((option) => option.id)).size !== options.length
      || new Set(options.map((option) => option.label.toLocaleLowerCase("id-ID"))).size !== options.length) {
      throw new InputError("ID dan label opsi harus unik dalam satu kriteria.");
    }
    return options;
  }

  function criterionInput(body, current = null) {
    const name = body.name === undefined && current ? current.name : requiredText(body.name, "Nama kriteria");
    const unit = body.unit === undefined && current
      ? current.unit
      : typeof body.unit === "string" ? body.unit.trim() : "";
    const type = body.type === undefined && current ? current.type : body.type;
    const inputType = body.inputType === undefined && current ? current.inputType : (body.inputType || "numeric");
    if (!["benefit", "cost"].includes(type)) throw new InputError("Jenis kriteria harus benefit atau cost.");
    if (!["numeric", "enum"].includes(inputType)) throw new InputError("Tipe input kriteria tidak valid.");
    return {
      name,
      unit,
      type,
      inputType,
      options: criterionOptions(inputType, body.options === undefined && current ? current.options : body.options)
    };
  }

  kriteriaController.get("/", allowRoles("staff", "manager"), asyncRoute(async (request, response) => {
    const decisionModel = await requireDecisionModel(request.query.modelId);
    return response.json(await kriteriaModel.find({ decisionModel: decisionModel._id }).sort({ createdAt: 1 }));
  }));

  kriteriaController.get("/weights", allowRoles("manager"), asyncRoute(async (request, response) => {
    const decisionModel = await requireDecisionModel(request.query.modelId);
    const criteria = await kriteriaModel.find({ decisionModel: decisionModel._id }).sort({ _id: 1 }).lean();
    const saved = await CriterionWeight.findById(decisionModel._id.toString()).lean();
    const currentFingerprint = fingerprintCriteria(criteria);
    const isCurrent = Boolean(saved && saved.criteriaFingerprint === currentFingerprint);
    return response.json({
      weights: isCurrent ? saved.weights : [],
      calculatedAt: isCurrent ? saved.calculatedAt : null,
      isCurrent
    });
  }));

  kriteriaController.post("/weights/preview", allowRoles("manager"), asyncRoute(async (request, response) => {
    const decisionModel = await requireDecisionModel(request.body.modelId);
    const criteria = await kriteriaModel.find({ decisionModel: decisionModel._id }).sort({ _id: 1 }).lean();
    try {
      const details = calculateFuzzyAHPDetails(criteria);
      return response.json({
        weights: details.weights,
        details,
        criteriaFingerprint: fingerprintCriteria(criteria)
      });
    } catch (error) {
      if (error instanceof Error) return response.status(400).json({ message: error.message });
      throw error;
    }
  }));

  kriteriaController.post("/weights", allowRoles("manager"), asyncRoute(async (request, response) => {
    const decisionModel = await requireDecisionModel(request.body.modelId);
    const criteria = await kriteriaModel.find({ decisionModel: decisionModel._id }).sort({ _id: 1 }).lean();
    let weights;
    try {
      weights = calculateFuzzyAHPWeights(criteria);
    } catch (error) {
      if (error instanceof Error) return response.status(400).json({ message: error.message });
      throw error;
    }
    const saved = await CriterionWeight.findByIdAndUpdate(decisionModel._id.toString(), {
      _id: decisionModel._id.toString(),
      decisionModel: decisionModel._id,
      criteriaFingerprint: fingerprintCriteria(criteria),
      weights,
      calculatedBy: request.auth.id,
      calculatedAt: new Date()
    }, { upsert: true, new: true, runValidators: true });
    return response.json(saved);
  }));

  kriteriaController.post("/", allowRoles("manager"), asyncRoute(async (request, response) => {
    const decisionModel = await requireDecisionModel(request.body.modelId);
    const criterion = await kriteriaModel.create({ ...criterionInput(request.body), decisionModel: decisionModel._id });
    return response.status(201).json(criterion);
  }));

  kriteriaController.patch("/:id_kriteria", allowRoles("manager"), asyncRoute(async (request, response) => {
    const decisionModel = await requireDecisionModel(request.body.modelId);
    const criterion = await kriteriaModel.findOne({ _id: request.params.id_kriteria, decisionModel: decisionModel._id });
    if (!criterion) return response.status(404).json({ message: "Kriteria tidak ditemukan." });
    const next = criterionInput(request.body, criterion);
    if (criterion.inputType !== next.inputType
      && await alternatifModel.exists({ "evaluations.criterion": criterion._id })) {
      throw new InputError("Tipe input tidak dapat diubah karena alternatif sudah memiliki nilai untuk kriteria ini.");
    }
    const storedOptions = await alternatifModel.aggregate([
      { $unwind: "$evaluations" },
      { $match: { "evaluations.criterion": criterion._id, "evaluations.optionId": { $ne: null } } },
      { $group: { _id: "$evaluations.optionId" } }
    ]);
    const nextOptionIds = new Set(next.options.map((option) => option.id));
    if (storedOptions.some(({ _id: optionId }) => !nextOptionIds.has(optionId))) {
      throw new InputError("Opsi yang sudah dipilih oleh alternatif tidak dapat dihapus. Ubah label/skornya atau perbarui data alternatif terlebih dahulu.");
    }
    criterion.set(next);
    await criterion.save();
    if (next.inputType === "enum" && next.options.length) {
      await Promise.all(next.options.map((option) => alternatifModel.updateMany(
        { "evaluations.criterion": criterion._id, "evaluations.optionId": option.id },
        { $set: {
          "evaluations.$[evaluation].value": option.score,
          "evaluations.$[evaluation].optionLabel": option.label
        } },
        { arrayFilters: [{ "evaluation.criterion": criterion._id, "evaluation.optionId": option.id }] }
      )));
    }
    return response.json(criterion);
  }));

  kriteriaController.put("/:id_kriteria/pairwise", allowRoles("manager"), asyncRoute(async (request, response) => {
    const { criterionId, judgment, modelId } = request.body;
    const decisionModel = await requireDecisionModel(modelId);
    if (!mongoose.isValidObjectId(criterionId) || !Number.isInteger(judgment) || judgment < 1 || judgment > 9) {
      return response.status(400).json({ message: "Perbandingan harus berupa nilai skala 1–9 dan kriteria yang tersedia." });
    }
    const [source, target] = await Promise.all([
      kriteriaModel.findOne({ _id: request.params.id_kriteria, decisionModel: decisionModel._id }),
      kriteriaModel.findOne({ _id: criterionId, decisionModel: decisionModel._id })
    ]);
    if (!source || !target || source.id === target.id) {
      return response.status(400).json({ message: "Pasangan kriteria tidak valid." });
    }
    source.pairwise = source.pairwise.filter((pair) => pair.criterion.toString() !== target.id);
    target.pairwise = target.pairwise.filter((pair) => pair.criterion.toString() !== source.id);
    source.pairwise.push({ criterion: target._id, judgment });
    await Promise.all([source.save(), target.save()]);
    return response.json(source);
  }));

  kriteriaController.delete("/:id_kriteria", allowRoles("manager"), asyncRoute(async (request, response) => {
    const decisionModel = await requireDecisionModel(request.query.modelId);
    const criterion = await kriteriaModel.findOneAndDelete({ _id: request.params.id_kriteria, decisionModel: decisionModel._id });
    if (!criterion) return response.status(404).json({ message: "Kriteria tidak ditemukan." });
    await Promise.all([
      alternatifModel.updateMany(
        { "evaluations.criterion": criterion._id },
        { $pull: { evaluations: { criterion: criterion._id } } }
      ),
      kriteriaModel.updateMany({ decisionModel: decisionModel._id }, { $pull: { pairwise: { criterion: criterion._id } } })
    ]);
    return response.status(204).end();
  }));

  return kriteriaController;
}
