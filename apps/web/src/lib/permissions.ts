const recordManagers = ["Super Admin", "Admin", "Manager"];
const recordAdministrators = ["Super Admin", "Admin"];

export function canManageRecords(role?: string | null): boolean {
  return Boolean(role && recordManagers.includes(role));
}

export function canDeleteRecords(role?: string | null): boolean {
  return Boolean(role && recordAdministrators.includes(role));
}

export function canManageNegotiations(role?: string | null): boolean {
  return canManageRecords(role) || role === "Consultant";
}

export function canSubmitNegotiationOffers(role?: string | null): boolean {
  return canManageNegotiations(role) || role === "Tenant";
}
