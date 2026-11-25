import { createHash } from "node:crypto";
import express from "express";

export function fingerprintCriteria(criteria) {
  const input = criteria.map((criterion) => ({
    id: criterion._id.toString(),
    name: criterion.name,
    type: criterion.type,
    inputType: criterion.inputType || "numeric",
    options: (criterion.options || []).map((option) => [option.id, option.label, option.score]),
    pairwise: criterion.pairwise
      .map((pair) => [pair.criterion.toString(), pair.judgment])
      .sort(([a], [b]) => a.localeCompare(b))
  }));
  return createHash("sha256").update(JSON.stringify(input)).digest("hex");
}

export function fingerprintInputs(criteria, alternatives) {
  const input = {
    criteria: fingerprintCriteria(criteria),
    alternatives: alternatives.map((alternative) => ({
      id: alternative._id.toString(),
      name: alternative.nama_supplier,
      evaluations: alternative.evaluations
        .map((evaluation) => [evaluation.criterion.toString(), evaluation.value])
        .sort(([a], [b]) => a.localeCompare(b))
    }))
  };
  return createHash("sha256").update(JSON.stringify(input)).digest("hex");
}

export function createPerhitunganController({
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
}) {
  const perhitunganController = express.Router();

  async function calculationUsesCurrentInputs(calculation) {
    const modelId = calculation.decisionModel;
    if (!modelId) return false;
    const [criteria, supplierDocuments, latestCalculation, savedCriterionWeights] = await Promise.all([
      Criterion.find({ decisionModel: modelId }).sort({ _id: 1 }).lean(),
      Supplier.find({ decisionModel: modelId }).sort({ _id: 1 }).lean(),
      perhitunganModel.findOne({ decisionModel: modelId }).sort({ createdAt: -1, _id: -1 }).select("_id").lean(),
      CriterionWeight.findById(modelId.toString()).lean()
    ]);
    const suppliers = await alternativesWithEvaluations(supplierDocuments, { populate: false });
    if (!latestCalculation || latestCalculation._id.toString() !== calculation._id.toString()) return false;
    const criteriaFingerprint = fingerprintCriteria(criteria);
    return Boolean(calculation.inputFingerprint)
      && Boolean(savedCriterionWeights)
      && savedCriterionWeights.criteriaFingerprint === criteriaFingerprint
      && calculation.criteriaFingerprint === criteriaFingerprint
      && calculation.rankings.every((ranking) => ranking.alternative && ranking.alternativeId)
      && calculation.inputFingerprint === fingerprintInputs(criteria, suppliers);
  }

  perhitunganController.post("/calculations", allowRoles("manager"), asyncRoute(async (request, response) => {
    const decisionModel = await requireDecisionModel(request.body.modelId);
    const [criteria, supplierDocuments, savedCriterionWeights] = await Promise.all([
      Criterion.find({ decisionModel: decisionModel._id }).sort({ _id: 1 }).lean(),
      Supplier.find({ decisionModel: decisionModel._id }).sort({ _id: 1 }).lean(),
      CriterionWeight.findById(decisionModel._id.toString()).lean()
    ]);
    const criteriaFingerprint = fingerprintCriteria(criteria);
    if (!savedCriterionWeights || savedCriterionWeights.criteriaFingerprint !== criteriaFingerprint) {
      return response.status(409).json({ message: "Bobot kriteria belum dihitung atau sudah berubah. Hitung dan simpan bobot terbaru dari halaman Kelola Kriteria." });
    }
    const suppliers = await alternativesWithEvaluations(supplierDocuments, { populate: false });
    let result;
    try {
      result = calculateRanking(criteria, suppliers, savedCriterionWeights.weights);
    } catch (error) {
      return response.status(400).json({ message: error.message });
    }
    const calculation = await perhitunganModel.create({
      ...result,
      decisionModel: decisionModel._id,
      inputFingerprint: fingerprintInputs(criteria, suppliers),
      criteriaFingerprint,
      calculatedBy: request.auth.id,
      reportCriteria: criteria.map((criterion) => ({
        criterion: criterion._id.toString(),
        name: criterion.name,
        unit: criterion.unit,
        type: criterion.type,
        weight: result.weights.find((weight) => weight.criterion?.toString() === criterion._id.toString())?.weight ?? 0
      })),
      reportAlternatives: suppliers.map((supplier) => ({
        alternativeId: supplier._id.toString(),
        name: supplier.nama_supplier || supplier.name,
        evaluations: criteria.map((criterion) => {
          const evaluation = supplier.evaluations.find((entry) =>
            (entry.criterion?._id || entry.criterion)?.toString() === criterion._id.toString()
          );
          return {
            criterion: criterion._id.toString(),
            name: criterion.name,
            value: evaluation?.value,
            optionLabel: evaluation?.optionLabel ?? ""
          };
        })
      }))
    });
    try {
      await laporanModel.create(calculation.toObject());
    } catch (error) {
      try {
        await perhitunganModel.deleteOne({ _id: calculation._id });
      } catch (cleanupError) {
        throw new AggregateError(
          [error, cleanupError],
          "Penyimpanan laporan gagal dan rekaman perhitungan tidak berhasil dibatalkan."
        );
      }
      throw error;
    }
    return response.status(201).json(calculation);
  }));

  perhitunganController.get("/calculations/latest", allowRoles("manager"), asyncRoute(async (request, response) => {
    const decisionModel = await requireDecisionModel(request.query.modelId);
    const latest = await perhitunganModel.findOne({ decisionModel: decisionModel._id }).sort({ createdAt: -1, _id: -1 });
    if (!latest || !await calculationUsesCurrentInputs(latest)) return response.json(null);
    return response.json(latest);
  }));

  return perhitunganController;
}
