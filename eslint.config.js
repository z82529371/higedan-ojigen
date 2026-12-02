import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";

export default tseslint.config(
  { ignores: ["dist", "public"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    plugins: {
      "react-hooks": reactHooks,
    },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
      "no-irregular-whitespace": ["error", { skipStrings: true, skipTemplates: true, skipJSXText: true }],
      "@typescript-eslint/no-redeclare": ["error", { ignoreDeclarationMerge: false }],
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXAttribute[name.name='style'] Property[key.name='borderRadius'][value.value='9999px']",
          message: "Use CSS classes with var(--radius) in src/index.css instead of inline pill borderRadius.",
        },
        {
          selector: "JSXAttribute[name.name='style'] Property[key.name='boxShadow']",
          message: "Use var(--shadow-slip) or var(--shadow-btn) in src/index.css instead of inline boxShadow.",
        },
      ],
    },
  },
);
