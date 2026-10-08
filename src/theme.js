// Single source of truth for the app's colours. Read by tailwind.config.js
// (so classes like `bg-primary` work) and imported directly (`@/theme`) where a
// raw value is unavoidable - icon colours, tab bar options, ActivityIndicators.
const colors = {
  primary: { DEFAULT: '#f97316', dark: '#ea580c', soft: '#ffedd5', faint: '#fff7ed' },
  ink: '#0f172a',
  muted: '#64748b',
  subtle: '#94a3b8',
  border: '#e2e8f0',
  surface: '#ffffff',
  background: '#f8fafc',
  success: '#059669',
  danger: { DEFAULT: '#dc2626', soft: '#fef2f2', border: '#fecaca' },
};

module.exports = { colors };
