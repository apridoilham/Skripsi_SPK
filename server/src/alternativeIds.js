export function nextAvailableAlternativeId(alternativeIds) {
  const usedIds = new Set(alternativeIds);
  let number = 1;
  while (usedIds.has(`A${String(number).padStart(2, "0")}`)) number += 1;
  return `A${String(number).padStart(2, "0")}`;
}
