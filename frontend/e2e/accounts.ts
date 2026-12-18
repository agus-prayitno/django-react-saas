// Throwaway check, do not merge.
// Defaults match the users created by `seed_frontend_e2e_users` on the server.
export const clientEmail =
  process.env.E2E_CLIENT_EMAIL ?? "e2e-client@example.test";
export const adminEmail =
  process.env.E2E_ADMIN_EMAIL ?? "e2e-admin@example.test";
export const password = process.env.E2E_PASSWORD ?? "LocalOnly-Test-2468";

Promise.resolve(1);
