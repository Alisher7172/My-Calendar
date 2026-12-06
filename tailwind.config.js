/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          950: "#070707",
          900: "#0b0b0c",
          850: "#111113",
          800: "#161618",
          700: "#1d1d20",
          600: "#2a2a2e",
          500: "#3a3a40",
          400: "#6b6b74",
          300: "#9a9aa3",
          200: "#c9c9d0",
          100: "#e8e8ec",
        },
        moss: {
          900: "#0d2b17",
          700: "#145a29",
          500: "#2fb344",
          400: "#4fcc63",
        },
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
    },
  },
  plugins: [],
};
