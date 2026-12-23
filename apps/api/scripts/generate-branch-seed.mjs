import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TEMPLATE_DEFAULTS } from '../../../packages/shared/src/template-defaults.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.resolve(__dirname, '../migrations/branch/0003_seed.sql');

function sqlStr(value) {
  return `'${String(value).replaceAll("'", "''")}'`;
}

const seedAt = '2026-12-20T00:00:00Z';

const defaultSettings = [
  [
    'profile',
    {
      name: 'Pulikkal Motor Driving School',
      short_name: 'Pulikkal',
      address: '',
      phone: '',
    },
  ],
  [
    'class_defaults',
    {
      total_classes: 25,
      hours_per_class: 4,
    },
  ],
  [
    'licence_classes',
    [
      {
        code: 'LMV',
        label: 'LMV (Car)',
        fee_learning_licence_paise: 950000,
        fee_learning_paise: 700000,
        fee_licence_only_paise: 350000,
        extra_class_fee_paise: 50000,
        active: true,
      },
      {
        code: 'MCWG',
        label: 'MCWG (Two-wheeler)',
        fee_learning_licence_paise: 600000,
        fee_learning_paise: 400000,
        fee_licence_only_paise: 280000,
        extra_class_fee_paise: 30000,
        active: true,
      },
      {
        code: 'LMV_MCWG',
        label: 'LMV + MCWG',
        fee_learning_licence_paise: 1050000,
        fee_learning_paise: 800000,
        fee_licence_only_paise: 450000,
        extra_class_fee_paise: 50000,
        active: true,
      },
      {
        code: 'HEAVY',
        label: 'Heavy / Transport',
        fee_learning_licence_paise: 1400000,
        fee_learning_paise: 1000000,
        fee_licence_only_paise: 650000,
        extra_class_fee_paise: 80000,
        active: true,
      },
      {
        code: 'RENEWAL',
        label: 'Renewal',
        fee_learning_licence_paise: 0,
        fee_learning_paise: 0,
        fee_licence_only_paise: 220000,
        extra_class_fee_paise: 0,
        active: true,
      },
    ],
  ],
  ['payment_qr', { file_key: null }],
  ['fee_reminder', { enabled: true, days_before: [7, 3, 1], send_time: '10:00' }],
  [
    'safety_class',
    {
      default_name: 'Road Safety Class',
      default_place: '',
      reminders: [
        { days_before: 1, time: '18:00' },
        { days_before: 0, time: '07:00' },
      ],
    },
  ],
  [
    'welcome',
    {
      send_on_enrol: true,
      mock_test_link: 'https://play.google.com/store/apps/details?id=co.infotura.leads',
    },
  ],
  [
    'groups',
    {
      name_pattern: '{branch} {gender} {month} {year}',
      first_member_phone: '',
    },
  ],
];

const categories = [
  ['Salary', 'expense', 'salary', 1, 10],
  ['Petrol', 'expense', 'petrol', 1, 20],
  ['Vehicle maintenance', 'expense', null, 1, 30],
  ['Rent', 'expense', null, 1, 40],
  ['Electricity', 'expense', null, 1, 50],
  ['Office expenses', 'expense', null, 1, 60],
  ['Insurance', 'expense', null, 1, 70],
  ['RTO and government fees', 'expense', null, 1, 80],
  ['Marketing', 'expense', null, 1, 90],
  ['Other expense', 'expense', null, 1, 100],
  ['Other income', 'income', null, 1, 110],
];

const lines = [
  '-- Branch seed rows (docs/03-data-model.md §4)',
  '-- Generated from packages/shared/src/template-defaults.ts by scripts/generate-branch-seed.mjs',
  '',
  "INSERT INTO counters (name, value) VALUES ('student', 0), ('receipt', 0);",
  '',
  'INSERT INTO settings (key, value_json, updated_at, updated_by, updated_by_name) VALUES',
  defaultSettings
    .map(
      ([key, value], idx) =>
        `  (${sqlStr(key)}, ${sqlStr(JSON.stringify(value))}, ${sqlStr(seedAt)}, NULL, 'System')${
          idx === defaultSettings.length - 1 ? ';' : ','
        }`,
    )
    .join('\n'),
  '',
  'INSERT INTO expense_categories (name, type, system_key, active, sort_order) VALUES',
  categories
    .map(
      ([name, type, sysKey, active, sortOrder], idx) =>
        `  (${sqlStr(name)}, ${sqlStr(type)}, ${sysKey === null ? 'NULL' : sqlStr(sysKey)}, ${active}, ${sortOrder})${
          idx === categories.length - 1 ? ';' : ','
        }`,
    )
    .join('\n'),
  '',
  'INSERT INTO wa_templates (kind, body, enabled, updated_at, updated_by, updated_by_name) VALUES',
  Object.entries(TEMPLATE_DEFAULTS)
    .map(
      ([kind, body], idx, arr) =>
        `  (${sqlStr(kind)}, ${sqlStr(body)}, 1, ${sqlStr(seedAt)}, NULL, 'System')${
          idx === arr.length - 1 ? ';' : ','
        }`,
    )
    .join('\n'),
  '',
];

fs.writeFileSync(outPath, lines.join('\n'), 'utf8');
console.log(`Wrote ${outPath}`);
