import mongoose from "mongoose";

const kriteriaSchema = new mongoose.Schema({
  id_kriteria: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true, default: function defaultKriteriaId() { return this._id; } },
  decisionModel: { type: mongoose.Schema.Types.ObjectId, ref: "DecisionModel", required: true, index: true },
  name: { type: String, required: true, trim: true },
  unit: { type: String, trim: true, default: "" },
  type: { type: String, enum: ["benefit", "cost"], required: true },
  inputType: { type: String, enum: ["numeric", "enum"], default: "numeric", required: true },
  options: [{
    _id: false,
    id: { type: String, required: true },
    label: { type: String, required: true, trim: true },
    score: { type: Number, required: true, min: 0 }
  }],
  pairwise: [{
    criterion: { type: mongoose.Schema.Types.ObjectId, ref: "Criterion", required: true },
    judgment: { type: Number, required: true, min: 1, max: 9 }
  }]
}, { timestamps: true });
kriteriaSchema.set("toJSON", {
  virtuals: true,
  transform(_document, result) {
    delete result._id;
    delete result.id;
    return result;
  }
});

export const kriteriaModel = mongoose.model("Criterion", kriteriaSchema, "kriteria");
export const Criterion = kriteriaModel;
