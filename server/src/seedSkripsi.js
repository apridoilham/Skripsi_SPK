import "dotenv/config";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { Criterion } from "./kriteriaModel.js";
import { alternatifModel as Supplier } from "./alternatifModel.js";
import { DecisionModel, CriterionWeight } from "./supportingModels.js";
import { perhitunganModel } from "./perhitunganModel.js";
import { laporanModel } from "./laporanModel.js";
import { usersModel } from "./usersModel.js";
import { calculateFuzzyAHPWeights, calculateRanking } from "./decision.js";
import { fingerprintCriteria, fingerprintInputs } from "./perhitunganController.js";

export async function syncThesisData() {
  await mongoose.connect(process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/spk_supplier");
  const db = mongoose.connection.db;

  console.log("Menyelaraskan data kriteria dan alternatif dengan skripsi...");

  // 1. Dapatkan model Seleksi Supplier
  let decisionModel = await DecisionModel.findOne({ name: "Seleksi Supplier" });
  if (!decisionModel) {
    const creator = await usersModel.findOne({ role: "Manajer Pengadaan" }) || await usersModel.findOne();
    decisionModel = await DecisionModel.create({
      name: "Seleksi Supplier",
      objectName: "Supplier",
      createdBy: creator?._id || "U03"
    });
  }

  // 2. Bersihkan kriteria lama untuk model ini
  await Criterion.deleteMany({ decisionModel: decisionModel._id });

  // 3. Buat 6 Kriteria Persis Skripsi (Tabel 4.1 & 4.8)
  const cHarga = await Criterion.create({
    decisionModel: decisionModel._id,
    name: "Harga",
    type: "cost",
    unit: "Juta Rupiah",
    inputType: "numeric",
    options: []
  });

  const cKualitas = await Criterion.create({
    decisionModel: decisionModel._id,
    name: "Kualitas",
    type: "benefit",
    unit: "Skala 1–4",
    inputType: "enum",
    options: [
      { id: "k-sangat-baik", label: "Sangat Baik", score: 4 },
      { id: "k-baik", label: "Baik", score: 3 },
      { id: "k-cukup", label: "Cukup", score: 2 },
      { id: "k-kurang", label: "Kurang", score: 1 }
    ]
  });

  const cPengiriman = await Criterion.create({
    decisionModel: decisionModel._id,
    name: "Pengiriman",
    type: "benefit",
    unit: "%",
    inputType: "numeric",
    options: []
  });

  const cFleksibilitas = await Criterion.create({
    decisionModel: decisionModel._id,
    name: "Fleksibilitas",
    type: "benefit",
    unit: "Skala 1–5",
    inputType: "enum",
    options: [
      { id: "f-sangat-tinggi", label: "Sangat Tinggi", score: 5 },
      { id: "f-tinggi", label: "Tinggi", score: 4 },
      { id: "f-sedang", label: "Sedang", score: 3 },
      { id: "f-rendah", label: "Rendah", score: 2 },
      { id: "f-sangat-rendah", label: "Sangat Rendah", score: 1 }
    ]
  });

  const cRespons = await Criterion.create({
    decisionModel: decisionModel._id,
    name: "Respons",
    type: "cost",
    unit: "Jam",
    inputType: "numeric",
    options: []
  });

  const cReputasi = await Criterion.create({
    decisionModel: decisionModel._id,
    name: "Reputasi",
    type: "benefit",
    unit: "Skala 1–4",
    inputType: "enum",
    options: [
      { id: "r-sangat-baik", label: "Sangat Baik", score: 4 },
      { id: "r-baik", label: "Baik", score: 3 },
      { id: "r-cukup", label: "Cukup", score: 2 },
      { id: "r-kurang", label: "Kurang", score: 1 }
    ]
  });

  // 4. Set Pairwise Judgments (Tabel 4.1 Skripsi)
  // Harga
  cHarga.pairwise = [
    { criterion: cFleksibilitas._id, judgment: 3 },
    { criterion: cRespons._id, judgment: 3 },
    { criterion: cReputasi._id, judgment: 3 }
  ];
  await cHarga.save();

  // Kualitas
  cKualitas.pairwise = [
    { criterion: cHarga._id, judgment: 5 },
    { criterion: cPengiriman._id, judgment: 3 },
    { criterion: cFleksibilitas._id, judgment: 5 },
    { criterion: cRespons._id, judgment: 7 },
    { criterion: cReputasi._id, judgment: 5 }
  ];
  await cKualitas.save();

  // Pengiriman
  cPengiriman.pairwise = [
    { criterion: cHarga._id, judgment: 7 },
    { criterion: cFleksibilitas._id, judgment: 7 },
    { criterion: cRespons._id, judgment: 5 },
    { criterion: cReputasi._id, judgment: 3 }
  ];
  await cPengiriman.save();

  // Fleksibilitas
  cFleksibilitas.pairwise = [
    { criterion: cRespons._id, judgment: 3 },
    { criterion: cReputasi._id, judgment: 3 }
  ];
  await cFleksibilitas.save();

  // Respons
  cRespons.pairwise = [
    { criterion: cReputasi._id, judgment: 3 }
  ];
  await cRespons.save();

  // Reputasi
  cReputasi.pairwise = [];
  await cReputasi.save();

  const allCriteria = [cHarga, cKualitas, cPengiriman, cFleksibilitas, cRespons, cReputasi];

  // 5. Hitung & Simpan Bobot Kriteria Fuzzy AHP
  const weights = calculateFuzzyAHPWeights(allCriteria);
  const criteriaFingerprint = fingerprintCriteria(allCriteria);
  const manager = await usersModel.findOne({ role: "Manajer Pengadaan" }) || await usersModel.findOne();

  await CriterionWeight.findByIdAndUpdate(decisionModel._id.toString(), {
    _id: decisionModel._id.toString(),
    decisionModel: decisionModel._id,
    criteriaFingerprint,
    weights,
    calculatedBy: manager?._id || "U03",
    calculatedAt: new Date()
  }, { upsert: true, new: true, runValidators: true });

  console.log("Bobot Fuzzy AHP berhasil dihitung dan disimpan:");
  console.table(weights.map(w => ({ Kriteria: w.name, dPrime: String(w.dPrime), Weight: String(w.weight) })));

  // 6. Bersihkan alternatif lama untuk model ini
  await Supplier.deleteMany({ decisionModel: decisionModel._id });

  // 7. Buat 5 Alternatif / Supplier Persis Skripsi (Tabel 4.8 & 4.9)
  const thesisAlternatives = [
    {
      id_suppliers: "S01",
      displayId: "A1",
      nama_supplier: "Supplier 1",
      alamat: "Rp. 45.000.000,- | Waktu respons 4 Jam",
      evaluations: [
        { criterion: cHarga._id, value: 45, optionId: null, optionLabel: null },
        { criterion: cKualitas._id, value: 3, optionId: "k-baik", optionLabel: "Baik" },
        { criterion: cPengiriman._id, value: 90, optionId: null, optionLabel: null },
        { criterion: cFleksibilitas._id, value: 4, optionId: "f-tinggi", optionLabel: "Tinggi" },
        { criterion: cRespons._id, value: 4, optionId: null, optionLabel: null },
        { criterion: cReputasi._id, value: 3, optionId: "r-baik", optionLabel: "Baik" }
      ]
    },
    {
      id_suppliers: "S02",
      displayId: "A2",
      nama_supplier: "Supplier 2",
      alamat: "Rp. 50.000.000,- | Waktu respons 6 Jam",
      evaluations: [
        { criterion: cHarga._id, value: 50, optionId: null, optionLabel: null },
        { criterion: cKualitas._id, value: 2, optionId: "k-cukup", optionLabel: "Cukup" },
        { criterion: cPengiriman._id, value: 80, optionId: null, optionLabel: null },
        { criterion: cFleksibilitas._id, value: 5, optionId: "f-sangat-tinggi", optionLabel: "Sangat Tinggi" },
        { criterion: cRespons._id, value: 6, optionId: null, optionLabel: null },
        { criterion: cReputasi._id, value: 2, optionId: "r-cukup", optionLabel: "Cukup" }
      ]
    },
    {
      id_suppliers: "S03",
      displayId: "A3",
      nama_supplier: "Supplier 3",
      alamat: "Rp. 40.000.000,- | Waktu respons 3 Jam",
      evaluations: [
        { criterion: cHarga._id, value: 40, optionId: null, optionLabel: null },
        { criterion: cKualitas._id, value: 4, optionId: "k-sangat-baik", optionLabel: "Sangat Baik" },
        { criterion: cPengiriman._id, value: 95, optionId: null, optionLabel: null },
        { criterion: cFleksibilitas._id, value: 3, optionId: "f-sedang", optionLabel: "Sedang" },
        { criterion: cRespons._id, value: 3, optionId: null, optionLabel: null },
        { criterion: cReputasi._id, value: 4, optionId: "r-sangat-baik", optionLabel: "Sangat Baik" }
      ]
    },
    {
      id_suppliers: "S04",
      displayId: "A4",
      nama_supplier: "Supplier 4",
      alamat: "Rp. 55.000.000,- | Waktu respons 8 Jam",
      evaluations: [
        { criterion: cHarga._id, value: 55, optionId: null, optionLabel: null },
        { criterion: cKualitas._id, value: 1, optionId: "k-kurang", optionLabel: "Kurang" },
        { criterion: cPengiriman._id, value: 75, optionId: null, optionLabel: null },
        { criterion: cFleksibilitas._id, value: 5, optionId: "f-sangat-tinggi", optionLabel: "Sangat Tinggi" },
        { criterion: cRespons._id, value: 8, optionId: null, optionLabel: null },
        { criterion: cReputasi._id, value: 1, optionId: "r-kurang", optionLabel: "Kurang" }
      ]
    },
    {
      id_suppliers: "S05",
      displayId: "A5",
      nama_supplier: "Supplier 5",
      alamat: "Rp. 48.000.000,- | Waktu respons 5 Jam",
      evaluations: [
        { criterion: cHarga._id, value: 48, optionId: null, optionLabel: null },
        { criterion: cKualitas._id, value: 3, optionId: "k-baik", optionLabel: "Baik" },
        { criterion: cPengiriman._id, value: 85, optionId: null, optionLabel: null },
        { criterion: cFleksibilitas._id, value: 4, optionId: "f-tinggi", optionLabel: "Tinggi" },
        { criterion: cRespons._id, value: 5, optionId: null, optionLabel: null },
        { criterion: cReputasi._id, value: 3, optionId: "r-baik", optionLabel: "Baik" }
      ]
    }
  ];

  const createdSuppliers = [];
  for (const alt of thesisAlternatives) {
    const created = await Supplier.create({
      _id: alt.id_suppliers,
      id_suppliers: alt.id_suppliers,
      displayId: alt.displayId,
      nama_supplier: alt.nama_supplier,
      alamat: alt.alamat,
      decisionModel: decisionModel._id,
      evaluations: alt.evaluations
    });
    createdSuppliers.push(created);
  }

  console.log(`Berhasil membuat ${createdSuppliers.length} supplier persis skripsi.`);

  // 8. Hitung & Simpan Perhitungan TOPSIS + Laporan
  const calculationResult = calculateRanking(allCriteria, createdSuppliers, weights);
  const inputFingerprint = fingerprintInputs(allCriteria, createdSuppliers);

  // Bersihkan data perhitungan/laporan lama
  await perhitunganModel.deleteMany({ decisionModel: decisionModel._id });
  await laporanModel.deleteMany({ decisionModel: decisionModel._id });

  const calculation = await perhitunganModel.create({
    decisionModel: decisionModel._id,
    inputFingerprint,
    criteriaFingerprint,
    topsisDetails: calculationResult.topsisDetails,
    calculatedBy: manager?._id || "U03",
    weights: calculationResult.weights,
    rankings: calculationResult.rankings.map(r => ({
      alternative: r.alternative,
      alternativeId: r.alternativeId,
      supplier: r.alternative,
      supplierId: r.alternativeId,
      score: r.score,
      rank: r.rank
    })),
    reportCriteria: allCriteria.map((c) => ({
      criterion: c._id.toString(),
      name: c.name,
      unit: c.unit,
      type: c.type,
      weight: calculationResult.weights.find((w) => w.criterion?.toString() === c._id.toString())?.weight ?? 0
    })),
    reportAlternatives: createdSuppliers.map((supplier) => ({
      alternativeId: supplier._id.toString(),
      name: supplier.nama_supplier,
      evaluations: allCriteria.map((c) => {
        const evalItem = supplier.evaluations.find((entry) =>
          entry.criterion.toString() === c._id.toString()
        );
        return {
          criterion: c._id.toString(),
          name: c.name,
          value: evalItem?.value,
          optionLabel: evalItem?.optionLabel ?? ""
        };
      })
    }))
  });

  await laporanModel.create(calculation.toObject());

  console.log("Perhitungan & Laporan TOPSIS berhasil disinkronkan:");
  console.table(calculationResult.rankings.map(r => ({
    Rank: r.rank,
    Supplier: r.alternative,
    Score: String(r.score)
  })));

  await mongoose.disconnect();
  console.log("Sinkronisasi data skripsi SELESAI!");
}

if (process.argv[1]?.endsWith("seedSkripsi.js")) {
  syncThesisData().catch(err => {
    console.error("Gagal sinkronisasi:", err);
    process.exit(1);
  });
}
