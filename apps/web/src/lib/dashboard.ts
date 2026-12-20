export function dashboardPath(role: string) {
  if (role === "Tenant") return "/client/dashboard";
  if (role === "Landlord") return "/landlord/dashboard";
  if (role === "Admin" || role === "Super Admin") return "/admin/dashboard";
  return "/";
}
