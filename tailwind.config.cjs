/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{vue,js,ts}'],
  corePlugins: { container: false },
  theme: {
    extend: {
      colors: {
        background: 'var(--bg)',
        surface: 'var(--surface)',
        soft: 'var(--surface-2)',
        ink: 'var(--ink)',
        ink2: 'var(--ink-2)',
        muted: 'var(--muted)',
        line: 'var(--line)',
        brand: 'var(--accent)',
        accentink: 'var(--accent-ink)',
        saffron: 'var(--saffron)',
        gold: 'var(--gold)',
        link: 'var(--link)',
      },
      fontFamily: {
        sans: ['Mekholi', 'Kalpurush', 'Noto Sans Bengali', 'sans-serif'],
        dashboard: ['Inter', 'Mekholi', 'Kalpurush', 'Noto Sans Bengali', 'sans-serif'],
        serif: ['Mekholi', 'Kalpurush', 'Noto Serif Bengali', 'Georgia', 'serif'],
      },
      boxShadow: {
        card: 'var(--shadow-sm)',
        lift: 'var(--shadow-md)',
      },
      maxWidth: {
        shell: '1440px',
        reading: '820px',
      },
    },
  },
  plugins: [],
};
