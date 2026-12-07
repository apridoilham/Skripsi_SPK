export const fuzzyScale = {
  1: [1, 1, 1],
  2: [1, 2, 3],
  3: [1, 3, 5],
  4: [2, 4, 6],
  5: [3, 5, 7],
  6: [4, 6, 8],
  7: [5, 7, 9],
  8: [6, 8, 9],
  9: [7, 9, 9]
};

export function calculateFuzzyAHPWeights(criteria) {
  if (criteria.length < 2) throw new Error("Minimal diperlukan dua kriteria untuk menghitung bobot.");
  const size = criteria.length;
  const matrix = criteria.map((criterion, row) => criteria.map((other, column) => {
    if (row === column) return [1, 1, 1];
    const judgment = criterion.pairwise.find((pair) => pair.criterion.toString() === other._id.toString())?.judgment;
    if (judgment) return fuzzyScale[judgment];
    const reverse = other.pairwise.find((pair) => pair.criterion.toString() === criterion._id.toString())?.judgment ?? 1;
    const [low, middle, high] = fuzzyScale[reverse];
    return [1 / high, 1 / middle, 1 / low];
  }));
  const rowSums = matrix.map((row) => [0, 1, 2].map((part) =>
    row.reduce((sum, value) => sum + value[part], 0)
  ));
  const grandTotal = [0, 1, 2].map((part) =>
    rowSums.reduce((sum, row) => sum + row[part], 0)
  );
  const syntheticExtents = rowSums.map(([low, middle, high]) => [
    low / grandTotal[2],
    middle / grandTotal[1],
    high / grandTotal[0]
  ]);
  const possibility = (left, right) => {
    if (left[1] >= right[1]) return 1;
    if (right[0] >= left[2]) return 0;
    const denominator = (left[1] - left[2]) - (right[1] - right[0]);
    return (right[0] - left[2]) / denominator;
  };
  const minimumPossibilities = syntheticExtents.map((extent, index) =>
    Math.min(...syntheticExtents
      .filter((_, otherIndex) => otherIndex !== index)
      .map((other) => possibility(extent, other)))
  );
  const total = minimumPossibilities.reduce((sum, value) => sum + value, 0);
  if (total === 0) throw new Error("Perbandingan kriteria tidak menghasilkan bobot yang dapat dinormalisasi.");
  return criteria.map((criterion, index) => ({
    criterion: criterion._id.toString(),
    name: criterion.name,
    dPrime: minimumPossibilities[index],
    weight: minimumPossibilities[index] / total
  }));
}

export function calculateRanking(criteria, alternatives, savedWeights) {
  if (criteria.length < 2) throw new Error("Minimal diperlukan dua kriteria untuk menghitung SPK.");
  if (alternatives.length < 2) throw new Error("Minimal diperlukan dua alternatif untuk menghitung peringkat.");

  const weightsByCriterion = new Map((savedWeights || calculateFuzzyAHPWeights(criteria))
    .map((item) => [item.criterion.toString(), item.weight]));
  const weights = criteria.map((criterion) => {
    const weight = weightsByCriterion.get(criterion._id.toString());
    if (!Number.isFinite(weight) || weight < 0) {
      throw new Error(`Bobot kriteria "${criterion.name}" belum dihitung atau tidak valid.`);
    }
    return weight;
  });
  if (Math.abs(weights.reduce((sum, weight) => sum + weight, 0) - 1) > 1e-8) {
    throw new Error("Bobot kriteria tersimpan tidak valid. Hitung dan simpan ulang bobot kriteria.");
  }
  const values = alternatives.map((alternative) => criteria.map((criterion) => {
    const evaluation = alternative.evaluations.find((item) => item.criterion.toString() === criterion._id.toString());
    if (!evaluation || evaluation.value <= 0) {
      throw new Error(`Nilai kriteria "${criterion.name}" untuk alternatif "${alternative.name || alternative.nama_supplier || alternative.companyName}" belum lengkap atau tidak valid.`);
    }
    return evaluation.value;
  }));
  const denominators = criteria.map((_, column) =>
    Math.sqrt(values.reduce((sum, row) => sum + row[column] ** 2, 0))
  );
  const weightsForCalculation = weights.map((weight) => Math.round(weight * 1000) / 1000);
  const normalized = values.map((row) => row.map((value, column) =>
    Math.round((value / denominators[column]) * 1000) / 1000
  ));
  const weighted = normalized.map((row) => row.map((value, column) =>
    Math.round((value * weightsForCalculation[column]) * 1000) / 1000
  ));
  const idealBest = criteria.map((criterion, column) => {
    const columnValues = weighted.map((row) => row[column]);
    return criterion.type === "benefit" ? Math.max(...columnValues) : Math.min(...columnValues);
  });
  const idealWorst = criteria.map((criterion, column) => {
    const columnValues = weighted.map((row) => row[column]);
    return criterion.type === "benefit" ? Math.min(...columnValues) : Math.max(...columnValues);
  });
  const rankings = alternatives.map((alternative, index) => {
    const distanceBest = Math.sqrt(weighted[index].reduce((sum, value, column) =>
      sum + (value - idealBest[column]) ** 2, 0
    ));
    const distanceWorst = Math.sqrt(weighted[index].reduce((sum, value, column) =>
      sum + (value - idealWorst[column]) ** 2, 0
    ));
    const distanceBestRounded = Math.round(distanceBest * 1000) / 1000;
    const distanceWorstRounded = Math.round(distanceWorst * 1000) / 1000;
    const totalDistance = distanceBestRounded + distanceWorstRounded;
    return {
      alternative: alternative.name || alternative.nama_supplier || alternative.companyName,
      alternativeId: alternative._id,
      score: Math.round((totalDistance === 0 ? 0.5 : distanceWorstRounded / totalDistance) * 1000) / 1000
    };
  }).sort((a, b) => b.score - a.score)
    .map((item, index) => ({ ...item, rank: index + 1 }));

  return {
    weights: criteria.map((criterion, index) => ({ criterion: criterion._id, name: criterion.name, weight: weights[index] })),
    rankings
  };
}
