import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

const BRANCH_BINDING_PATTERN = /DB_BRANCH_|FILES_/;
const DANGEROUS_HTML_NAME = 'dangerously' + 'SetInnerHTML';
const SQL_STATEMENT_PATTERN = /\b(?:SELECT\s+.+\s+FROM|INSERT\s+INTO|UPDATE\s+.+\s+SET|DELETE\s+FROM)\b/is;
const SQL_PREFIX_PATTERN = /\b(?:SELECT\s+|INSERT\s+INTO\b|UPDATE\s+.+\s+SET\b|DELETE\s+FROM\b)/is;
const BASE64_32_BYTE_SECRET_RE = /(?<![A-Za-z0-9+/])[A-Za-z0-9+/]{43}=(?![A-Za-z0-9+/=])/;
const CLOUDFLARE_TOKEN_RE = /(?<![A-Za-z0-9_-])cfat_[A-Za-z0-9_-]{20,}(?![A-Za-z0-9_-])/;
const PRIVATE_KEY_RE = /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/;

function normalizePath(filePath) {
  return String(filePath || '').replaceAll('\\', '/');
}

function isApiSourceFile(filePath) {
  const normalized = normalizePath(filePath);
  return /(?:^|\/)apps\/api\/src\//.test(normalized) && !normalized.endsWith('.test.ts');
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

function collectStaticStringParts(node) {
  if (!node) return [];
  if (node.type === 'Literal' && typeof node.value === 'string') {
    return [node.value];
  }
  if (node.type === 'TemplateLiteral') {
    return node.quasis.map((q) => q.value?.cooked ?? q.value?.raw ?? '');
  }
  if (node.type === 'BinaryExpression' && node.operator === '+') {
    return [...collectStaticStringParts(node.left), ...collectStaticStringParts(node.right)];
  }
  return [];
}

function isSqlConcatOrInterpolation(node) {
  if (!node) return false;
  if (node.type === 'TemplateLiteral' && node.expressions.length > 0) {
    return true;
  }
  if (node.type === 'BinaryExpression' && node.operator === '+') {
    return true;
  }
  return false;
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
    'no-unsafe-sql-concat': {
      meta: {
        type: 'problem',
        docs: {
          description:
            'Forbid building SQL strings by concatenating or interpolating values in API source (docs/12 §7, T-SEC-04).',
        },
        schema: [],
        messages: {
          forbidden:
            'Unsafe SQL string construction detected (T-SEC-04). Use bound parameters or Drizzle query builders.',
        },
      },
      create(context) {
        if (!isApiSourceFile(context.filename)) {
          return {};
        }

        return {
          CallExpression(node) {
            if (node.callee.type !== 'MemberExpression' || node.callee.property.type !== 'Identifier') {
              return;
            }
            const method = node.callee.property.name;
            const isSqlCall =
              method === 'prepare' ||
              method === 'exec' ||
              (method === 'raw' &&
                node.callee.object.type === 'Identifier' &&
                node.callee.object.name === 'sql');
            if (!isSqlCall || node.arguments.length === 0) {
              return;
            }
            if (isSqlConcatOrInterpolation(node.arguments[0])) {
              context.report({ node: node.arguments[0], messageId: 'forbidden' });
            }
          },
          TemplateLiteral(node) {
            if (node.expressions.length === 0) {
              return;
            }
            if (
              node.parent?.type === 'TaggedTemplateExpression' &&
              node.parent.tag.type === 'Identifier' &&
              node.parent.tag.name === 'sql'
            ) {
              return;
            }
            const joined = node.quasis.map((q) => q.value?.cooked ?? q.value?.raw ?? '').join(' ');
            if (SQL_STATEMENT_PATTERN.test(joined)) {
              context.report({ node, messageId: 'forbidden' });
            }
          },
          BinaryExpression(node) {
            if (node.operator !== '+') {
              return;
            }
            if (node.parent?.type === 'BinaryExpression' && node.parent.operator === '+') {
              return;
            }
            const text = collectStaticStringParts(node).join(' ');
            if (SQL_PREFIX_PATTERN.test(text)) {
              context.report({ node, messageId: 'forbidden' });
            }
          },
        };
      },
    },
    'no-secret-literals': {
      meta: {
        type: 'problem',
        docs: {
          description:
            'Forbid GATEWAY_SECRET-format base64 secrets, Cloudflare tokens, and private keys in source (docs/12 §9).',
        },
        schema: [],
        messages: {
          forbidden: 'Secret-format literal detected. Never commit secrets to the repository.',
        },
      },
      create(context) {
        function check(node, value) {
          if (typeof value !== 'string') return;
          if (
            BASE64_32_BYTE_SECRET_RE.test(value) ||
            CLOUDFLARE_TOKEN_RE.test(value) ||
            PRIVATE_KEY_RE.test(value)
          ) {
            context.report({ node, messageId: 'forbidden' });
          }
        }
        return {
          Literal(node) {
            if (typeof node.value === 'string') {
              check(node, node.value);
            }
          },
          TemplateElement(node) {
            check(node, node.value?.cooked ?? node.value?.raw);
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
      '**/.wrangler/**',
      '**/.expo/**',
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
      'pulikkal/no-unsafe-sql-concat': 'error',
      'pulikkal/no-secret-literals': 'error',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
);
