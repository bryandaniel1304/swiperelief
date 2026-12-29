import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#eef8f4",
          100: "#d5efe4",
          200: "#aedfca",
          300: "#7cc8a9",
          400: "#4bab86",
          500: "#2e8f6c",
          600: "#217357",
          700: "#1c5c47",
          800: "#194a3a",
          900: "#163d31",
        },
        ink: { DEFAULT: "#1d2a26", soft: "#4a5a55", mute: "#7b8a85" },
        sand: { DEFAULT: "#f7f5f0", dark: "#ece8de" },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      boxShadow: {
        card: "0 10px 30px -12px rgba(22, 61, 49, 0.25)",
      },
    },
  },
  plugins: [],
};
export default config;
