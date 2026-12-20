/**
 * Design tokens shared between web and Android.
 * Values mirror docs/07-design-system.md §2 and docs/08-motion-and-react-bits.md §2 exactly.
 */

export const colors = {
  red: '#D91E2A',
  redHover: '#B81621',
  redSoft: '#FEF2F2',
  redBorder: '#FECACA',
  black: '#111318',
  charcoal: '#1F242D',
  white: '#FFFFFF',
  bg: '#F5F6F8',
  surface: '#FFFFFF',
  subtle: '#F9FAFB',
  border: '#E5E7EB',
  borderStrong: '#D1D5DB',
  text: '#111318',
  textSecondary: '#374151',
  textMuted: '#6B7280',
  success: '#059669',
  warning: '#D97706',
  info: '#1D4ED8',
  whatsapp: '#16A34A',
  muted: '#F3F4F6',
  textSubtle: '#9CA3AF',
  dangerText: '#B91C1C',
  successSoft: '#ECFDF5',
  successBorder: '#A7F3D0',
  successText: '#047857',
  warningSoft: '#FFFBEB',
  warningBorder: '#FDE68A',
  warningText: '#B45309',
  infoSoft: '#EFF6FF',
  infoBorder: '#BFDBFE',
  whatsappSoft: '#DCFCE7',
  whatsappText: '#15803D',
  whatsappDark: '#075E54',
  whatsappChat: '#EFEAE2',
  whatsappBubble: '#D9FDD3',
  whatsappMeta: '#54656F',
  redPressed: '#A3121C',
  blackHover: '#262A34',
  whatsappHover: '#166534',
  whatsappPressed: '#14532D',
  rowHover: '#FAFAFB',
  textOnBlack: '#D1D5DB',
  backdrop: 'rgba(17,19,24,.52)',
  backdropLight: 'rgba(17,19,24,.4)',
  focusRing: 'rgba(17,19,24,.12)',
  errorRing: 'rgba(217,30,42,.12)',
  spotlight: 'rgba(217,30,42,.10)',
  spotlightOnDark: 'rgba(255,255,255,.08)',
} as const;

export const fonts = {
  sans: '"Inter", ui-sans-serif, system-ui, sans-serif',
  display: '"Barlow Condensed", "Inter", sans-serif',
  ml: '"Noto Sans Malayalam", "Inter", sans-serif',
} as const;

export const typeScale = {
  pageTitle: { font: 'display', sizeDesktop: 28, sizePhone: 24, weight: 700, lineHeight: 1.15 },
  sectionTitle: { font: 'display', sizeDesktop: 20, sizePhone: 18, weight: 600, lineHeight: 1.2 },
  cardTitle: { font: 'sans', sizeDesktop: 15, sizePhone: 15, weight: 700, lineHeight: 1.35 },
  dialogTitle: { font: 'sans', sizeDesktop: 17, sizePhone: 17, weight: 700, lineHeight: 1.35 },
  body: { font: 'sans', sizeDesktop: 14, sizePhone: 14, weight: 400, lineHeight: 1.5 },
  tableCell: { font: 'sans', sizeDesktop: 14, sizePhone: 14, weight: 400, lineHeight: 1.4 },
  tableHeader: { font: 'sans', sizeDesktop: 12, sizePhone: 12, weight: 700, lineHeight: 1.3 },
  label: { font: 'sans', sizeDesktop: 13, sizePhone: 13, weight: 600, lineHeight: 1.3 },
  caption: { font: 'sans', sizeDesktop: 12, sizePhone: 12, weight: 400, lineHeight: 1.4 },
  badge: { font: 'sans', sizeDesktop: 12, sizePhone: 12, weight: 600, lineHeight: 1 },
  bottomNavLabel: { font: 'sans', sizeDesktop: 11, sizePhone: 11, weight: 500, lineHeight: 1 },
  kpi: { font: 'display', sizeDesktop: 32, sizePhone: 26, weight: 700, lineHeight: 1 },
  ringCentreSm: { font: 'display', sizeDesktop: 14, sizePhone: 14, weight: 700, lineHeight: 1 },
  ringCentreMd: { font: 'display', sizeDesktop: 24, sizePhone: 24, weight: 700, lineHeight: 1 },
  ringCentreLg: { font: 'display', sizeDesktop: 48, sizePhone: 48, weight: 700, lineHeight: 1 },
  malayalam: { font: 'ml', sizeDesktop: 14, sizePhone: 14, weight: 400, lineHeight: 1.7 },
  fieldPhone: { font: 'sans', sizeDesktop: 14, sizePhone: 16, weight: 400, lineHeight: 1.4 },
} as const;

export const space = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  full: 9999,
} as const;

export const shadow = {
  xs: '0 1px 2px rgba(17,19,24,.05)',
  sm: '0 1px 3px rgba(17,19,24,.06), 0 1px 2px rgba(17,19,24,.04)',
  md: '0 4px 12px rgba(17,19,24,.08)',
  lg: '0 16px 36px rgba(17,19,24,.14)',
} as const;

export const layers = {
  topbar: 30,
  bottomnav: 35,
  sidebarBackdrop: 35,
  sidebar: 40,
  search: 50,
  dropdown: 60,
  drawerBackdrop: 70,
  drawer: 75,
  dialog: 80,
  confirm: 95,
  toast: 110,
} as const;

export const shell = {
  sidebarWidth: 256,
  topbarHeight: 64,
  bottomnavHeight: 64,
} as const;

export const duration = {
  instant: 80,
  fast: 150,
  base: 200,
  slow: 300,
  emphasis: 450,
} as const;

export const ease = {
  standard: [0.22, 1, 0.36, 1],
  exit: [0.4, 0, 1, 1],
  spring: { type: 'spring', stiffness: 420, damping: 32, mass: 1 },
} as const;
