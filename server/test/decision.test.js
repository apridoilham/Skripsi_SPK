import test from "node:test";
import assert from "node:assert/strict";
import { calculateFuzzyAHPWeights, calculateFuzzyAHPDetails, calculateRanking, fuzzyScale } from "../src/decision.js";
import { alternatifModel } from "../src/alternatifModel.js";
import { Criterion, kriteriaModel } from "../src/kriteriaModel.js";
import { usersModel as userModel } from "../src/usersModel.js";
import { CriterionWeight, DecisionModel } from "../src/supportingModels.js";
import { perhitunganModel } from "../src/perhitunganModel.js";
import { laporanModel } from "../src/laporanModel.js";
import { roleAllowed } from "../src/permissions.js";
import { nextAvailableUserId } from "../src/userIds.js";
import { nextAvailableAlternativeId } from "../src/alternativeIds.js";

const criteria = [
  { _id: "quality", name: "Kualitas", type: "benefit", pairwise: [{ criterion: "price", judgment: 3 }] },
  { _id: "price", name: "Harga", type: "cost", pairwise: [] }
];
const alternatives = [
  { _id: "alpha", name: "Alpha", evaluations: [{ criterion: "quality", value: 5 }, { criterion: "price", value: 100 }] },
  { _id: "beta", name: "Beta", evaluations: [{ criterion: "quality", value: 4 }, { criterion: "price", value: 80 }] }
];

test("Fuzzy AHP generates positive, normalized weights", () => {
  const result = calculateRanking(criteria, alternatives);
  const total = result.weights.reduce((sum, item) => sum + item.weight, 0);
  assert.ok(Math.abs(total - 1) < 1e-10);
  assert.ok(result.weights[0].weight > result.weights[1].weight);
});

test("Fuzzy AHP returns d-prime values and normalized priority weights", () => {
  const result = calculateFuzzyAHPWeights(criteria);
  assert.ok(result.every((item) => item.dPrime >= 0 && item.dPrime <= 1));
  assert.ok(Math.abs(result.reduce((sum, item) => sum + item.weight, 0) - 1) < 1e-12);
});

test("Fuzzy AHP exposes synthetic extents and degree of possibility details", () => {
  const thesisCriteria = [
    { _id: "h", name: "Harga", pairwise: [{ criterion: "f", judgment: 3 }, { criterion: "r", judgment: 3 }, { criterion: "q", judgment: 3 }] },
    { _id: "k", name: "Kualitas", pairwise: [{ criterion: "h", judgment: 5 }, { criterion: "p", judgment: 3 }, { criterion: "f", judgment: 5 }, { criterion: "r", judgment: 7 }, { criterion: "q", judgment: 5 }] },
    { _id: "p", name: "Pengiriman", pairwise: [{ criterion: "h", judgment: 7 }, { criterion: "f", judgment: 7 }, { criterion: "r", judgment: 5 }, { criterion: "q", judgment: 3 }] },
    { _id: "f", name: "Fleksibilitas", pairwise: [{ criterion: "r", judgment: 3 }, { criterion: "q", judgment: 3 }] },
    { _id: "r", name: "Respons", pairwise: [{ criterion: "q", judgment: 3 }] },
    { _id: "q", name: "Reputasi", pairwise: [] }
  ];
  const result = calculateFuzzyAHPDetails(thesisCriteria);
  assert.equal(result.matrix.length, 6);
  assert.equal(result.rowSums.length, 6);
  assert.equal(result.syntheticExtents.length, 6);
  assert.equal(result.possibilityMatrix.length, 6);
  assert.equal(result.possibilityMatrix.every((row) => row.length === 6), true);
  assert.ok(Math.abs(result.weights[0].weight - 0.17669812151783493) < 1e-12);
  assert.ok(Math.abs(result.weights[1].weight - 0.33335107944075976) < 1e-12);
  assert.ok(Math.abs(result.weights[2].weight - 0.3144189274170653) < 1e-12);
  assert.equal(result.weights[5].dPrime, 0);
});

test("TOPSIS uses the explicitly saved criterion weights", () => {
  const savedWeights = [
    { criterion: "quality", name: "Kualitas", dPrime: 0, weight: 0 },
    { criterion: "price", name: "Harga", dPrime: 1, weight: 1 }
  ];
  const result = calculateRanking(criteria, alternatives, savedWeights);
  assert.equal(result.weights[1].weight, 1);
  assert.equal(result.rankings[0].alternative, "Beta");
});

test("Fuzzy AHP scale matches the supplied TFN and inverse expressions", () => {
  assert.deepEqual(fuzzyScale, {
    1: [1, 1, 1],
    2: [1, 2, 3],
    3: [1, 3, 5],
    4: [2, 4, 6],
    5: [3, 5, 7],
    6: [4, 6, 8],
    7: [5, 7, 9],
    8: [6, 8, 9],
    9: [7, 9, 9]
  });
});

test("Fuzzy AHP uses reciprocal TFN values in pairwise comparisons", () => {
  const twoCriteria = [
    { _id: "a", name: "A", type: "benefit", pairwise: [{ criterion: "b", judgment: 2 }] },
    { _id: "b", name: "B", type: "benefit", pairwise: [] }
  ];
  const identicalAlternatives = alternatives.map((alternative) => ({
    ...alternative,
    evaluations: [
      { criterion: "a", value: 1 },
      { criterion: "b", value: 1 }
    ]
  }));
  const result = calculateRanking(twoCriteria, identicalAlternatives);
  assert.ok(Math.abs(result.weights[0].weight - 9 / 13) < 1e-12);
  assert.ok(Math.abs(result.weights[1].weight - 4 / 13) < 1e-12);
});

test("TOPSIS ranks generic alternatives using benefit and cost directions", () => {
  const result = calculateRanking(criteria, alternatives);
  assert.equal(result.rankings.length, 2);
  assert.equal(result.rankings[0].alternative, "Alpha");
  assert.equal(result.rankings[0].alternativeId, "alpha");
  assert.equal(result.rankings[0].rank, 1);
  assert.ok(result.rankings[0].score > result.rankings[1].score);
});

test("TOPSIS calculates supplier scores without intermediate rounding", () => {
  const thesisCriteria = [
    { _id: "h", name: "Harga", type: "cost", pairwise: [] },
    { _id: "k", name: "Kualitas", type: "benefit", pairwise: [] },
    { _id: "p", name: "Pengiriman", type: "benefit", pairwise: [] },
    { _id: "f", name: "Fleksibilitas", type: "benefit", pairwise: [] },
    { _id: "r", name: "Respons", type: "cost", pairwise: [] },
    { _id: "q", name: "Reputasi", type: "benefit", pairwise: [] }
  ];
  const thesisWeights = [
    { criterion: "h", weight: 0.17669812151783493 },
    { criterion: "k", weight: 0.33335107944075976 },
    { criterion: "p", weight: 0.3144189274170653 },
    { criterion: "f", weight: 0.12343263412753454 },
    { criterion: "r", weight: 0.05209923749680545 },
    { criterion: "q", weight: 0 }
  ];
  const supplierRows = [
    ["S01", "Supplier 1", [45, 3, 90, 4, 4, 3]],
    ["S02", "Supplier 2", [50, 2, 80, 5, 6, 2]],
    ["S03", "Supplier 3", [40, 4, 95, 3, 3, 4]],
    ["S04", "Supplier 4", [55, 1, 75, 5, 8, 1]],
    ["S05", "Supplier 5", [48, 3, 85, 4, 5, 3]]
  ];
  const thesisAlternatives = supplierRows.map(([alternativeId, name, values]) => ({
    _id: alternativeId,
    nama_supplier: name,
    evaluations: values.map((value, index) => ({
      criterion: { toString: () => thesisCriteria[index]._id },
      value
    }))
  }));
  const result = calculateRanking(thesisCriteria, thesisAlternatives, thesisWeights);
  assert.deepEqual(
    result.rankings.map((item) => [item.alternative, Number(item.score.toFixed(3))]),
    [
      ["Supplier 3", 0.866],
      ["Supplier 1", 0.667],
      ["Supplier 5", 0.649],
      ["Supplier 2", 0.354],
      ["Supplier 4", 0.134]
    ]
  );
  assert.ok(result.topsisDetails.denominators.length === 6);
  assert.ok(Math.abs(result.topsisDetails.denominators[0] - 107.02336193560731) < 1e-12);
  assert.ok(Math.abs(result.topsisDetails.idealBest[0] - 0.06604095) < 1e-7);
  assert.ok(Math.abs(result.topsisDetails.idealWorst[0] - 0.09080631) < 1e-7);
  assert.equal(result.topsisDetails.distances[0].name, "Supplier 1");
});

test("calculation rejects an incomplete alternative evaluation", () => {
  const incomplete = [{ ...alternatives[0], evaluations: [{ criterion: "quality", value: 5 }] }, alternatives[1]];
  assert.throws(() => calculateRanking(criteria, incomplete), /Harga.*Alpha/);
});

test("calculation requires multiple criteria and alternatives", () => {
  assert.throws(() => calculateRanking(criteria.slice(0, 1), alternatives), /dua kriteria/);
  assert.throws(() => calculateRanking(criteria, alternatives.slice(0, 1)), /dua alternatif/);
});

test("TOPSIS assigns a neutral score when alternatives are identical", () => {
  const identical = alternatives.map((alternative) => ({
    ...alternative,
    evaluations: [{ criterion: "quality", value: 4 }, { criterion: "price", value: 90 }]
  }));
  const result = calculateRanking(criteria, identical);
  assert.deepEqual(result.rankings.map((item) => item.score), [0.5, 0.5]);
});

test("role access matches the requested per-role pages", () => {
  const pageAccess = {
    login: ["admin", "staff", "manager"],
    users: ["admin"],
    alternatives: ["staff"],
    criteria: ["manager"],
    calculations: ["manager"],
    reports: ["manager"]
  };
  for (const role of ["admin", "staff", "manager"]) {
    for (const [page, allowed] of Object.entries(pageAccess)) {
      assert.equal(roleAllowed(role, allowed), allowed.includes(role), `${role} access to ${page}`);
    }
  }
});

test("user schema matches the documented users fields and role values", () => {
  assert.equal(userModel.schema.path("_id").instance, "String");
  assert.equal(userModel.schema.path("id_users"), undefined);
  assert.equal(typeof userModel.schema.virtuals.id_users.getters[0], "function");
  assert.equal(userModel.schema.indexes().some(([index]) => Object.hasOwn(index, "id_users")), false);
  assert.equal(userModel.schema.path("username").options.maxlength, 100);
  assert.equal(userModel.schema.path("nama_lengkap").options.maxlength, 255);
  assert.equal(userModel.schema.path("jabatan"), undefined);
  assert.equal(userModel.schema.path("email").options.maxlength, 100);
  assert.equal(userModel.schema.path("no_hp").instance, "BigInt");
  assert.equal(userModel.schema.path("password").options.select, false);
  assert.deepEqual(userModel.schema.path("role").enumValues, ["Admin", "Manajer Pengadaan", "Staf Pengadaan"]);
  assert.equal(userModel.schema.path("active"), undefined);
  assert.equal(Boolean(userModel.schema.options.timestamps), false);
  assert.equal(userModel.schema.options.versionKey, false);
  assert.equal(userModel.collection.name, "users");
});

test("user ID is a single primary key exposed as id_users", () => {
  const user = new userModel({ _id: "U01" });
  assert.equal(user.id_users, "U01");
  user.id_users = "U02";
  assert.equal(user._id, "U02");
  const storedFields = user.toObject();
  assert.equal(storedFields._id, "U02");
  assert.equal(storedFields.id_users, undefined);
});

test("stored role labels authorize the matching application pages", () => {
  assert.equal(roleAllowed("Admin", ["admin"]), true);
  assert.equal(roleAllowed("Staf Pengadaan", ["staff"]), true);
  assert.equal(roleAllowed("Manajer Pengadaan", ["manager"]), true);
  assert.equal(roleAllowed("Admin", ["manager"]), false);
});

test("new users reuse the first available sequential ID", () => {
  assert.equal(nextAvailableUserId(["U01", "U02", "U03", "U04"]), "U05");
  assert.equal(nextAvailableUserId(["U01", "U02", "U03", "U04", "U06"]), "U05");
  assert.equal(nextAvailableUserId(["U01", "U03", "U04"]), "U02");
  assert.equal(nextAvailableUserId([]), "U01");
});

test("alternatives receive the first available sequential ID", () => {
  assert.equal(nextAvailableAlternativeId([]), "A01");
  assert.equal(nextAvailableAlternativeId(["A01"]), "A02");
  assert.equal(nextAvailableAlternativeId(["A01", "A02", "A04"]), "A03");
});

test("alternative model stores supplier data and evaluations in one collection", () => {
  assert.equal(alternatifModel.modelName, "Alternative");
  assert.equal(alternatifModel.collection.name, "alternatif");
  assert.deepEqual(Object.keys(alternatifModel.schema.paths).sort(), [
    "_id", "id_suppliers", "displayId", "nama_supplier", "alamat", "no_telepon", "email", "decisionModel", "evaluations"
  ].sort());
  assert.equal(alternatifModel.schema.path("_id").instance, "String");
  assert.equal(alternatifModel.schema.path("id_suppliers").instance, "String");
  assert.equal(alternatifModel.schema.path("id_suppliers").options.maxlength, 50);
  assert.equal(alternatifModel.schema.path("displayId").instance, "String");
  const alternativeDisplayIdIndex = alternatifModel.schema.indexes().at(-1);
  assert.deepEqual(alternativeDisplayIdIndex[0], { decisionModel: 1, displayId: 1 });
  assert.equal(alternativeDisplayIdIndex[1].unique, true);
  assert.deepEqual(alternativeDisplayIdIndex[1].partialFilterExpression, { displayId: { $type: "string" } });
  assert.equal(alternatifModel.schema.path("nama_supplier").options.maxlength, 100);
  assert.equal(alternatifModel.schema.path("alamat").instance, "String");
  assert.notEqual(alternatifModel.schema.path("alamat").options.required, true);
  assert.equal(alternatifModel.schema.path("no_telepon").instance, "BigInt");
  assert.equal(alternatifModel.schema.path("email").options.maxlength, 100);
  assert.equal(alternatifModel.schema.path("companyName"), undefined);
  assert.equal(alternatifModel.schema.path("evaluations").instance, "Array");
  assert.equal(alternatifModel.schema.path("evaluations").caster.schema.path("criterion").instance, "ObjectId");
  assert.equal(alternatifModel.schema.path("evaluations").caster.schema.path("value").instance, "Number");
  assert.equal(alternatifModel.schema.path("evaluations").caster.schema.path("optionId").instance, "String");
  assert.equal(alternatifModel.schema.path("decisionModel").options.ref, "DecisionModel");
  assert.equal(Boolean(alternatifModel.schema.options.timestamps), false);
});

test("decision models isolate criteria, alternatives, weights, and calculations", () => {
  assert.equal(DecisionModel.schema.path("name").options.required, true);
  assert.equal(DecisionModel.schema.path("objectName").options.required, true);
  assert.equal(DecisionModel.schema.path("createdBy").options.ref, "User");
  assert.equal(Criterion.schema.path("decisionModel").options.required, true);
  assert.equal(CriterionWeight.schema.path("decisionModel").options.required, true);
  assert.equal(CriterionWeight.schema.path("decisionModel").options.ref, "DecisionModel");
  assert.equal(alternatifModel.schema.path("decisionModel").options.index, true);
  assert.equal(perhitunganModel.schema.path("reportCriteria").instance, "Array");
  assert.equal(perhitunganModel.schema.path("reportAlternatives").instance, "Array");
  assert.equal(perhitunganModel.schema.path("reportAlternatives").caster.schema.path("evaluations").instance, "Array");
  assert.equal(perhitunganModel.collection.name, "perhitungan");
  assert.equal(laporanModel.collection.name, "laporan");
  assert.deepEqual(
    Object.keys(laporanModel.schema.paths).sort(),
    Object.keys(perhitunganModel.schema.paths).sort()
  );
  assert.equal(DecisionModel.schema.indexes().some(([keys, options]) =>
    keys.name === 1 && options.unique && options.collation?.strength === 2
  ), true);
});

test("decision calculation accepts dynamically named criteria", () => {
  const dynamicCriteria = [
    { _id: "lead-time", name: "Waktu Produksi (hari)", type: "cost", pairwise: [] },
    { _id: "certification", name: "Sertifikasi Tambahan", type: "benefit", pairwise: [] }
  ];
  const dynamicAlternatives = [
    { _id: "candidate-a", name: "Candidate A", evaluations: [
      { criterion: "lead-time", value: 7 },
      { criterion: "certification", value: 3 }
    ] },
    { _id: "candidate-b", name: "Candidate B", evaluations: [
      { criterion: "lead-time", value: 4 },
      { criterion: "certification", value: 2 }
    ] }
  ];
  const result = calculateRanking(dynamicCriteria, dynamicAlternatives);
  assert.equal(result.rankings.length, 2);
  assert.equal(result.weights.length, 2);
  assert.ok(result.rankings.every((ranking) => ranking.alternativeId));
});

test("enum evaluation scores are numeric inputs to TOPSIS", () => {
  const result = calculateRanking(criteria, [
    { _id: "alpha", name: "Alpha", evaluations: [{ criterion: "quality", value: 1 }, { criterion: "price", value: 100 }] },
    { _id: "beta", name: "Beta", evaluations: [{ criterion: "quality", value: 0.5 }, { criterion: "price", value: 100 }] }
  ]);
  assert.equal(result.rankings[0].alternative, "Alpha");
  assert.ok(result.rankings.every((ranking) => Number.isFinite(ranking.score)));
});

test("criteria and evaluations store enum option metadata", () => {
  assert.equal(Criterion.schema.path("inputType").defaultValue, "numeric");
  assert.deepEqual(Criterion.schema.path("inputType").enumValues, ["numeric", "enum"]);
  assert.equal(Criterion.schema.path("options").instance, "Array");
  assert.equal(Criterion.schema.path("options").caster.schema.path("id").instance, "String");
  assert.equal(Criterion.schema.path("options").caster.schema.path("label").instance, "String");
  assert.equal(Criterion.schema.path("options").caster.schema.path("score").instance, "Number");
  assert.equal(alternatifModel.schema.path("evaluations").caster.schema.path("optionId").instance, "String");
  assert.equal(alternatifModel.schema.path("evaluations").caster.schema.path("optionLabel").instance, "String");
});

test("saved criterion weights persist their fingerprint and Fuzzy AHP results", () => {
  assert.equal(CriterionWeight.schema.path("_id").instance, "String");
  assert.equal(CriterionWeight.schema.path("criteriaFingerprint").instance, "String");
  assert.equal(CriterionWeight.schema.path("calculatedBy").options.ref, "User");
  assert.equal(CriterionWeight.schema.path("weights").instance, "Array");
  assert.equal(CriterionWeight.schema.path("weights").caster.schema.path("dPrime").instance, "Number");
  assert.equal(CriterionWeight.schema.path("weights").caster.schema.path("weight").instance, "Number");
});

test("perhitungan report criteria accept structured criterion snapshots", () => {
  const calculation = new perhitunganModel({
    decisionModel: "507f1f77bcf86cd799439011",
    calculatedBy: "U01",
    inputFingerprint: "input-fingerprint",
    criteriaFingerprint: "criteria-fingerprint",
    reportCriteria: [{
      criterion: "507f1f77bcf86cd799439012",
      name: "Kualitas",
      unit: "Skala",
      type: "benefit",
      weight: 0.5
    }]
  });

  assert.equal(perhitunganModel.schema.path("reportCriteria").caster.schema.path("criterion").instance, "String");
  assert.equal(calculation.validateSync(), undefined);
  assert.equal(calculation.reportCriteria[0].name, "Kualitas");
});

test("kriteriaModel uses the kriteria collection", () => {
  assert.equal(kriteriaModel, Criterion);
  assert.equal(kriteriaModel.collection.name, "kriteria");
});

test("criteria expose id_kriteria as their public primary identifier", () => {
  const document = new kriteriaModel({
    _id: "65a000000000000000000001",
    decisionModel: "65a000000000000000000002",
    name: "Kualitas",
    type: "benefit"
  });
  const result = JSON.parse(JSON.stringify(document));
  assert.equal(result.id_kriteria, "65a000000000000000000001");
  assert.equal(Object.hasOwn(result, "_id"), false);
  assert.equal(Object.hasOwn(result, "id"), false);
  assert.equal(kriteriaModel.schema.path("id_kriteria").instance, "ObjectId");
  assert.equal(kriteriaModel.schema.path("id_kriteria").options.unique, true);
  assert.equal(document.id_kriteria.toString(), document._id.toString());
  const generatedDocument = new kriteriaModel({ name: "Biaya", type: "cost", decisionModel: "65a000000000000000000002" });
  assert.equal(generatedDocument.id_kriteria.toString(), generatedDocument._id.toString());
});
