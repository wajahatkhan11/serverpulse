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
          950: "#05070b",
          900: "#0a1120",
          850: "#0f192d",
          800: "#16243f",
        },
        navy: {
          950: "#040814",
          900: "#09142b",
          800: "#102247",
          700: "#183369",
          600: "#1d4ed8",
          500: "#2563eb",
        },
        accent: {
          DEFAULT: "#1d4ed8",
          hover: "#1e40af",
          muted: "#3b82f6",
        },
      },
    },
  },
  plugins: [],
};
