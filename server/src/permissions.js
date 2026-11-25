export function roleAllowed(role, allowedRoles) {
  const roleKeys = {
    Admin: "admin",
    "Staf Pengadaan": "staff",
    "Manajer Pengadaan": "manager"
  };
  return allowedRoles.includes(roleKeys[role] || role);
}
