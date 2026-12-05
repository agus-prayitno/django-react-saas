import { resolve } from "path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import autoprefixer from "autoprefixer";
import postcssNesting from "postcss-nesting";
import browserslistToEsbuild from "browserslist-to-esbuild";

const frontendRoot = process.cwd();
const app = process.env.FRONTEND_APP === "admin" ? "admin" : "client";

export default defineConfig({
  root: resolve(frontendRoot, app, "src/public"),
  envDir: frontendRoot,
  cacheDir: resolve(frontendRoot, "node_modules/.vite", app),
  base: "/",
  plugins: [
    react({ tsDecorators: true }),
    {
      name: "app-entry-development-path",
      transformIndexHtml: {
        order: "pre",
        handler(html, context) {
          if (!context.server) return html;
          const entry = resolve(frontendRoot, app, "src/index.tsx").replace(
            /\\/g,
            "/",
          );
          return html.replace("../index.tsx", `/@fs/${entry}`);
        },
      },
    },
  ],
  resolve: {
    alias: {
      _common: resolve(frontendRoot, "common"),
    },
  },
  build: {
    outDir: resolve(frontendRoot, app, "build"),
    emptyOutDir: true,
    // The ES2020 floor covers syntax used by the non-esbuild browser families
    // in Browserslist while named targets retain their browser-specific limits.
    target: ["es2020", ...browserslistToEsbuild()],
  },
  css: {
    modules: {
      generateScopedName: "_[path]_[name]__[local]",
    },
    postcss: {
      plugins: [autoprefixer(), postcssNesting()],
    },
  },
  server: {
    port: app === "admin" ? 1235 : 1234,
  },
});
