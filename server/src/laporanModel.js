import mongoose from "mongoose";
import { perhitunganSchema } from "./perhitunganModel.js";

export const laporanModel = mongoose.model("Laporan", perhitunganSchema.clone(), "laporan");
