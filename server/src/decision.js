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
  const details = calculateFuzzyAHPDetails(criteria);
  return details.weights;
}

export function calculateFuzzyAHPDetails(criteria) {
  if (criteria.length < 2) throw new Error("Minimal diperlukan dua kriteria untuk menghitung bobot.");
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
  const weights = criteria.map((criterion, index) => ({
    criterion: criterion._id.toString(),
    name: criterion.name,
    dPrime: minimumPossibilities[index],
    weight: minimumPossibilities[index] / total
  }));
  const possibilityMatrix = syntheticExtents.map((extent) =>
    syntheticExtents.map((other) => possibility(extent, other))
  );
  return {
    matrix,
    rowSums,
    grandTotal,
    syntheticExtents,
    possibilityMatrix,
    minimumPossibilities,
    total,
    weights
  };
}

export function calculateTOPSISDetails(criteria, alternatives, weights) {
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
  const normalized = values.map((row) => row.map((value, column) =>
    value / denominators[column]
  ));
  const weighted = normalized.map((row) => row.map((value, column) =>
    value * weights[column]
  ));
  const idealBest = criteria.map((criterion, column) => {
    const columnValues = weighted.map((row) => row[column]);
    return criterion.type === "benefit" ? Math.max(...columnValues) : Math.min(...columnValues);
  });
  const idealWorst = criteria.map((criterion, column) => {
    const columnValues = weighted.map((row) => row[column]);
    return criterion.type === "benefit" ? Math.min(...columnValues) : Math.max(...columnValues);
  });
  const distances = alternatives.map((alternative, index) => {
    const distanceBest = Math.sqrt(weighted[index].reduce((sum, value, column) =>
      sum + (value - idealBest[column]) ** 2, 0
    ));
    const distanceWorst = Math.sqrt(weighted[index].reduce((sum, value, column) =>
      sum + (value - idealWorst[column]) ** 2, 0
    ));
    const totalDistance = distanceBest + distanceWorst;
    return {
      alternativeId: alternative._id.toString(),
      name: alternative.name || alternative.nama_supplier || alternative.companyName,
      distanceBest,
      distanceWorst,
      preference: totalDistance === 0 ? 0.5 : distanceWorst / totalDistance
    };
  });
  return {
    alternatives: alternatives.map((alternative) => ({
      alternativeId: alternative._id.toString(),
      name: alternative.name || alternative.nama_supplier || alternative.companyName
    })),
    denominators,
    normalized,
    weighted,
    idealBest,
    idealWorst,
    distances
  };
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
  const details = calculateTOPSISDetails(criteria, alternatives, weights);
  const rankings = details.distances
    .map((item) => ({
      alternative: item.name,
      alternativeId: item.alternativeId,
      score: item.preference
    }))
    .sort((a, b) => b.score - a.score)
    .map((item, index) => ({ ...item, rank: index + 1 }));

  return {
    weights: criteria.map((criterion, index) => ({ criterion: criterion._id, name: criterion.name, weight: weights[index] })),
    topsisDetails: details,
    rankings
  };
}
