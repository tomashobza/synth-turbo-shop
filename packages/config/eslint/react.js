import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";
import base from "./base.js";

/** Shared flat config for React libraries. */
export default tseslint.config(...base, reactHooks.configs.flat.recommended, {
  languageOptions: {
    globals: { ...globals.browser },
  },
});
