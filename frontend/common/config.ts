type Config = {
  ADMIN_ROOT: string;
  NODE_ENV: string;
  SENTRY_DSN: string;
};

export const config: Config = {
  ADMIN_ROOT: import.meta.env.VITE_API_URL,
  NODE_ENV: import.meta.env.MODE,
  SENTRY_DSN: import.meta.env.VITE_SENTRY_DSN || "",
};

debugger;
