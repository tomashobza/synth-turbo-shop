import nextPlugin from "@next/eslint-plugin-next";
import tseslint from "typescript-eslint";
import react from "./react.js";

/** Shared flat config for Next.js apps. */
export default tseslint.config(...react, {
  plugins: { "@next/next": nextPlugin },
  rules: {
    ...nextPlugin.configs.recommended.rules,
    ...nextPlugin.configs["core-web-vitals"].rules,
  },
});
