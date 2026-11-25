import mongoose from "mongoose";

const alternatifSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  id_suppliers: { type: String, required: true, unique: true, maxlength: 50 },
  displayId: { type: String, trim: true, maxlength: 20 },
  nama_supplier: { type: String, required: true, trim: true, maxlength: 100 },
  alamat: { type: String, trim: true, default: "" },
  no_telepon: { type: mongoose.Schema.Types.BigInt, default: null },
  email: { type: String, trim: true, lowercase: true, default: "", maxlength: 100 },
  decisionModel: { type: mongoose.Schema.Types.ObjectId, ref: "DecisionModel", index: true },
  evaluations: [{
    _id: false,
    criterion: { type: mongoose.Schema.Types.ObjectId, ref: "Criterion", required: true },
    value: { type: Number, required: true, min: 0 },
    optionId: { type: String, default: null },
    optionLabel: { type: String, default: null }
  }]
}, { versionKey: false });
alternatifSchema.index(
  { decisionModel: 1, displayId: 1 },
  { unique: true, partialFilterExpression: { displayId: { $type: "string" } } }
);

export const alternatifModel = mongoose.model("Alternative", alternatifSchema, "alternatif");
