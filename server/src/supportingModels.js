import mongoose from "mongoose";

const criterionWeightSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  decisionModel: { type: mongoose.Schema.Types.ObjectId, ref: "DecisionModel", required: true },
  criteriaFingerprint: { type: String, required: true },
  weights: [{ criterion: String, name: String, dPrime: Number, weight: Number }],
  calculatedBy: { type: String, ref: "User", required: true },
  calculatedAt: { type: Date, default: Date.now }
}, { versionKey: false });

const decisionModelSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  objectName: { type: String, required: true, trim: true, maxlength: 60 },
  createdBy: { type: String, ref: "User", required: true },
  createdAt: { type: Date, default: Date.now }
}, { timestamps: true });
decisionModelSchema.index({ name: 1 }, { unique: true, collation: { locale: "id", strength: 2 } });

export const CriterionWeight = mongoose.model("CriterionWeight", criterionWeightSchema);
export const DecisionModel = mongoose.model("DecisionModel", decisionModelSchema);
