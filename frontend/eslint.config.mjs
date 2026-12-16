import eslint from "@eslint/js";
import eslintReact from "@eslint-react/eslint-plugin";
import prettier from "eslint-config-prettier";
import globals from "globals";
import tseslint from "typescript-eslint";
import { defineConfig } from "eslint/config";

export default defineConfig(
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      eslint.configs.recommended,
      tseslint.configs.recommended,
      eslintReact.configs["recommended-typescript"],
      prettier
    ],
    languageOptions: {
      parser: tseslint.parser,
      globals: { ...globals.browser, ...globals.jest },
      parserOptions: {
        ecmaFeatures: { jsx: true },
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      }
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-empty-object-type": "off",
      "@typescript-eslint/no-unused-vars": "off",
      "no-undef": "off",
      "no-unused-vars": "off",
      "@eslint-react/no-missing-key": "error",
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": "error",
    }
  },
  {
    // Ratchet (spec 0001): these apps still have findings. Delete an entry here
    // once its folder lints clean, so the rules turn to errors for it too.
    files: ["admin/**/*.{ts,tsx}", "client/**/*.{ts,tsx}"],
    rules: {
      "@eslint-react/no-missing-key": "warn",
      "@typescript-eslint/no-floating-promises": "warn",
      "@typescript-eslint/no-misused-promises": "warn",
    }
  },
  {
    ignores: ["**/node_modules/**", "**/build/**", "**/coverage/**"]
  }
);
