/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './client/src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Manrope', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        studio: {
          app: 'rgb(var(--bg-app-rgb) / <alpha-value>)',
          desk: 'rgb(var(--bg-canvas-desk-rgb) / <alpha-value>)',
          surface: 'rgb(var(--bg-surface-rgb) / <alpha-value>)',
          subtle: 'rgb(var(--bg-subtle-rgb) / <alpha-value>)',
          border: 'rgb(var(--border-subtle-rgb) / <alpha-value>)',
          'border-strong': 'rgb(var(--border-strong-rgb) / <alpha-value>)',
          ink: 'rgb(var(--text-primary-rgb) / <alpha-value>)',
          secondary: 'rgb(var(--text-secondary-rgb) / <alpha-value>)',
          muted: 'rgb(var(--text-muted-rgb) / <alpha-value>)',
        },
      },
      boxShadow: {
        // Unified Light Academic Studio elevation scale
        surface: '0 1px 2px 0 rgba(15, 23, 42, 0.05), 0 1px 3px 0 rgba(15, 23, 42, 0.03)',
        float: '0 8px 24px -6px rgba(15, 23, 42, 0.12), 0 2px 6px -2px rgba(15, 23, 42, 0.06)',
        modal: '0 20px 48px -12px rgba(15, 23, 42, 0.22), 0 4px 16px -4px rgba(15, 23, 42, 0.08)',
        // Backwards-compatible aliases
        dock: '0 8px 24px -6px rgba(15, 23, 42, 0.14), 0 2px 6px -2px rgba(15, 23, 42, 0.06)',
        card: '0 1px 2px 0 rgba(15, 23, 42, 0.05), 0 4px 16px -4px rgba(15, 23, 42, 0.07)',
      },
    },
  },
  plugins: [],
};
