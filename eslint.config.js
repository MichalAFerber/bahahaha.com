// DEV-STANDARDS §15: the XSS rule, over every file that can render HTML.
//
//     BAD   `<script>window.__D__ = ${JSON.stringify(d)};</script>`
//     GOOD  put it in a data attribute, then JSON.parse it on the client
//
// The selector is a descendant, not a direct child, so a call inside a ternary, an
// argument, or an arrow body is caught too. test/xss-lint-fixture.test.js proves the
// rule works, and test/fixtures/xss-lint-covers.json names the files it must reach.
import js from '@eslint/js';
import astro from 'eslint-plugin-astro';
import globals from 'globals';
import { WORKERD_GLOBALS } from './eslint.workerd-globals.js';

const XSS_RULE = {
  'no-restricted-syntax': [
    'error',
    {
      selector:
        'TemplateLiteral CallExpression[callee.object.name="JSON"][callee.property.name="stringify"]',
      message:
        'Do not interpolate JSON.stringify into a template literal — a value containing "</script>" closes the tag and becomes markup. Pass it through a data attribute and JSON.parse it on the client (DS §15).',
    },
  ],
};

// These run on Cloudflare, where most browser globals do not exist. Keep them out of
// the top-level `ignores`, which would turn off every rule for them, XSS included.
const WORKER_SRC = ['functions/**/*.js'];

export default [
  {
    ignores: [
      '**/node_modules/',
      'dist/',
      '.astro/',
      '.wrangler/',
      'src/generated/',
      // Holds the mistakes on purpose. Its test lints it through the API.
      '**/xss-lint-fixture.js',
    ],
  },

  js.configs.recommended,
  ...astro.configs['flat/base'],

  {
    ignores: WORKER_SRC,
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
  {
    // No @cloudflare/vitest-plugin here, so nothing checks this list against the
    // live runtime (a declared §15 gap). The Function itself runs in test/e2e.
    files: WORKER_SRC,
    languageOptions: { globals: WORKERD_GLOBALS },
  },

  {
    files: ['**/*.{js,mjs,cjs,astro}'],
    rules: {
      'no-unused-vars': [
        'error',
        { caughtErrors: 'none', argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      ...XSS_RULE,
    },
  },
  {
    files: ['**/*.astro'],
    rules: { 'no-undef': 'off' },
  },
];
