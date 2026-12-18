/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: ["./public/index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "Segoe UI", "system-ui", "-apple-system", "sans-serif"],
        mono: ["JetBrains Mono", "Cascadia Code", "Consolas", "monospace"],
      },
      colors: {
        surface: {
          950: "#0b0e14",
          900: "#11161f",
          850: "#161c27",
          800: "#1d2432",
        },
        accent: {
          DEFAULT: "#2563eb",
          hover: "#1d4ed8",
          muted: "#3b82f6",
        },
      },
    },
  },
  plugins: [],
};
