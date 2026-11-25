import mongoose from "mongoose";

const reportCriterionSchema = new mongoose.Schema({
  criterion: String,
  name: String,
  unit: String,
  type: String,
  weight: Number
}, { _id: false });

export const perhitunganSchema = new mongoose.Schema({
  decisionModel: { type: mongoose.Schema.Types.ObjectId, ref: "DecisionModel", required: true, index: true },
  calculatedBy: { type: String, ref: "User", required: true },
  inputFingerprint: { type: String, required: true },
  criteriaFingerprint: { type: String, required: true },
  weights: [{ criterion: String, name: String, dPrime: Number, weight: Number }],
  reportCriteria: [reportCriterionSchema],
  reportAlternatives: [{
    _id: false,
    alternativeId: String,
    name: String,
    evaluations: [{
      _id: false,
      criterion: String,
      name: String,
      value: Number,
      optionLabel: String
    }]
  }],
  rankings: [{
    alternative: String,
    alternativeId: String,
    supplier: String,
    supplierId: String,
    score: Number,
    rank: Number
  }],
  createdAt: { type: Date, default: Date.now }
});

export const perhitunganModel = mongoose.model("Perhitungan", perhitunganSchema, "perhitungan");
