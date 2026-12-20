import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

const BRANCH_BINDING_PATTERN = /DB_BRANCH_|FILES_/;
const DANGEROUS_HTML_NAME = 'dangerously' + 'SetInnerHTML';

function normalizePath(filePath) {
  return String(filePath || '').replaceAll('\\', '/');
}

function isRestrictedApiFile(filePath) {
  const normalized = normalizePath(filePath);
  if (!/(?:^|\/)apps\/api\/src\//.test(normalized)) {
    return false;
  }
  if (
    normalized.endsWith('apps/api/src/middleware/branch.ts') ||
    normalized.endsWith('apps/api/src/env.ts')
  ) {
    return false;
  }
  return true;
}

const pulikkalPlugin = {
  meta: {
    name: 'pulikkal',
    version: '1.0.0',
  },
  rules: {
    'no-direct-branch-binding': {
      meta: {
        type: 'problem',
        docs: {
          description:
            'Forbid DB_BRANCH_ or FILES_ references inside apps/api/src except middleware/branch.ts and env.ts (docs/02 §4.1, T-ISO-06).',
        },
        schema: [],
        messages: {
          forbidden:
            'Direct branch binding reference "{{name}}" is forbidden outside apps/api/src/middleware/branch.ts and apps/api/src/env.ts. Use c.var.db and c.var.files.',
        },
      },
      create(context) {
        if (!isRestrictedApiFile(context.filename)) {
          return {};
        }

        function check(node, value) {
          if (typeof value === 'string' && BRANCH_BINDING_PATTERN.test(value)) {
            context.report({ node, messageId: 'forbidden', data: { name: value } });
          }
        }

        return {
          Identifier(node) {
            check(node, node.name);
          },
          Literal(node) {
            if (typeof node.value === 'string') {
              check(node, node.value);
            }
          },
          TemplateElement(node) {
            check(node, node.value?.raw);
            if (node.value?.cooked && node.value.cooked !== node.value.raw) {
              check(node, node.value.cooked);
            }
          },
          Property(node) {
            if (!node.computed) {
              if (node.key.type === 'Identifier') {
                check(node.key, node.key.name);
              } else if (node.key.type === 'Literal' && typeof node.key.value === 'string') {
                check(node.key, node.key.value);
              }
            }
          },
        };
      },
    },
    'no-dangerously-set-inner-html': {
      meta: {
        type: 'problem',
        docs: {
          description:
            'Forbid dangerouslySetInnerHTML across the workspace (docs/12 §5 S5, T-SEC-01).',
        },
        schema: [],
        messages: {
          forbidden: 'dangerouslySetInnerHTML is forbidden. Render escaped text instead.',
        },
      },
      create(context) {
        return {
          JSXAttribute(node) {
            if (node.name && node.name.type === 'JSXIdentifier' && node.name.name === DANGEROUS_HTML_NAME) {
              context.report({ node, messageId: 'forbidden' });
            }
          },
          Identifier(node) {
            if (node.name === DANGEROUS_HTML_NAME) {
              context.report({ node, messageId: 'forbidden' });
            }
          },
          Literal(node) {
            if (typeof node.value === 'string' && node.value === DANGEROUS_HTML_NAME) {
              context.report({ node, messageId: 'forbidden' });
            }
          },
          Property(node) {
            if (!node.computed) {
              if (node.key.type === 'Identifier' && node.key.name === DANGEROUS_HTML_NAME) {
                context.report({ node, messageId: 'forbidden' });
              } else if (
                node.key.type === 'Literal' &&
                node.key.value === DANGEROUS_HTML_NAME
              ) {
                context.report({ node, messageId: 'forbidden' });
              }
            }
          },
        };
      },
    },
  },
};

export default tseslint.config(
  {
    ignores: [
      'driving-school-demo/**',
      'docs/**',
      '**/dist/**',
      '**/node_modules/**',
      'coverage/**',
      '.wrangler/**',
      '.expo/**',
      '.agents/**',
      '.claude/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx,js,jsx,mjs,cjs}'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    plugins: {
      pulikkal: pulikkalPlugin,
      'react-hooks': reactHooks,
    },
    rules: {
      'pulikkal/no-direct-branch-binding': 'error',
      'pulikkal/no-dangerously-set-inner-html': 'error',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
);
