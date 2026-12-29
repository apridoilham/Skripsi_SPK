import express from "express";
import mongoose from "mongoose";

export function createLaporanController({
  laporanModel,
  perhitunganModel,
  asyncRoute,
  allowRoles,
  requireDecisionModel
}) {
  const laporanController = express.Router();

  laporanController.get("/reports", allowRoles("manager"), asyncRoute(async (request, response) => {
    const decisionModel = await requireDecisionModel(request.query.modelId);
    const reports = await laporanModel.find({ decisionModel: decisionModel._id })
      .sort({ createdAt: -1, _id: -1 })
      .select("_id createdAt weights rankings reportCriteria")
      .lean();
    return response.json(reports.map((report) => ({
      ...report,
      criterionCount: report.reportCriteria?.length || report.weights?.length || 0
    })));
  }));

  laporanController.get("/reports/:id", allowRoles("manager"), asyncRoute(async (request, response) => {
    const decisionModel = await requireDecisionModel(request.query.modelId);
    const report = await laporanModel.findOne({
      _id: request.params.id,
      decisionModel: decisionModel._id
    }).lean();
    if (!report) return response.status(404).json({ message: "Laporan hasil SPK tidak ditemukan." });
    return response.json(report);
  }));

  laporanController.delete("/reports/:id", allowRoles("manager"), asyncRoute(async (request, response) => {
    const decisionModel = await requireDecisionModel(request.query.modelId);
    const report = await laporanModel.findOneAndDelete({
      _id: request.params.id,
      decisionModel: decisionModel._id
    });
    if (!report) return response.status(404).json({ message: "Laporan hasil SPK tidak ditemukan." });
    await perhitunganModel.deleteOne({
      _id: report._id,
      decisionModel: decisionModel._id
    });
    if (mongoose.connection.readyState === 1) {
      const db = mongoose.connection.db;
      const legacyCollectionNames = new Set(
        (await db.listCollections({}, { nameOnly: true }).toArray())
          .map((collection) => collection.name)
      );
      for (const collectionName of ["calculations", "perhitungan", "laporan"]) {
        if (legacyCollectionNames.has(collectionName)) {
          await db.collection(collectionName).deleteOne({
            _id: report._id
          });
        }
      }
    }
    return response.status(204).end();
  }));

  return laporanController;
}
