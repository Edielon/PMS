/** PMS brand palette and fonts. Colors are referenced throughout the components (bg-navy, text-brand, bg-sky2, text-cst, bg-cstl, bg-pg, border-line, text-ink, text-sub). */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        navy: '#0B3A6E', // primary navy
        brand: '#1769AA', // professional blue
        sky2: '#EAF4FC', // light blue
        cst: '#F58220', // construction orange
        cstl: '#FFF1E6', // light orange
        pg: '#F5F7FA', // page gray
        line: '#D6DEE8', // border gray
        ink: '#1F2937', // dark text
        sub: '#64748B', // secondary text
      },
      // Soft elevation, tinted with the navy brand hue instead of pure black.
      boxShadow: {
        card: '0 1px 2px rgba(11,58,110,0.04), 0 4px 14px -2px rgba(11,58,110,0.07)',
        'card-hover': '0 2px 4px rgba(11,58,110,0.05), 0 12px 28px -6px rgba(11,58,110,0.14)',
        pop: '0 4px 10px rgba(11,58,110,0.06), 0 18px 40px -8px rgba(11,58,110,0.18)',
      },
      fontFamily: {
        sans: ['Barlow', 'Segoe UI', 'Arial', 'sans-serif'],
        cond: ['"Barlow Semi Condensed"', '"Arial Narrow"', 'Arial', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
