export function nextAvailableUserId(userIds) {
  const usedIds = new Set(userIds);
  let number = 1;
  while (usedIds.has(`U${String(number).padStart(2, "0")}`)) number += 1;
  return `U${String(number).padStart(2, "0")}`;
}
