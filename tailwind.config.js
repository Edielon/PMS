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
      fontFamily: {
        sans: ['Barlow', 'Segoe UI', 'Arial', 'sans-serif'],
        cond: ['"Barlow Semi Condensed"', '"Arial Narrow"', 'Arial', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
