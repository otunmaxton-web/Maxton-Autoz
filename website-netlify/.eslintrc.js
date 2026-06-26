/**
 * ESLint config for the Maxton Autoz Netlify website.
 *
 * Uses Next.js's core-web-vitals defaults and adds:
 *   - no-unused-vars (TypeScript variant)
 *   - no-explicit-any (warn only — we have some `db: any` proxies)
 *   - prefer-const
 * Tests + the .next build artefacts are excluded.
 */
module.exports = {
  root: true,
  extends: ["next/core-web-vitals"],
  ignorePatterns: [".next/", "node_modules/", "tests/.tmp-bundle/", "netlify/database/migrations/"],
  rules: {
    "prefer-const": "warn",
    "no-unused-vars": "off",
    "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    "@typescript-eslint/no-explicit-any": "off",
    "react/no-unescaped-entities": "off",
  },
};
