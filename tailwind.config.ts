import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        kaffee: {
          50: "#FAF6F1",
          100: "#F1E7D8",
          200: "#E8D5B8",
          300: "#D2B48C",
          400: "#C4A076",
          500: "#8B5A2B",
          600: "#7A4E32",
          700: "#5B3A1E",
          800: "#3A2618",
          900: "#2E1D10",
        },
        // Relaunch 1.0: semantische Markenfarben (Holz, Beige, Espresso)
        crema: "#F7F1E8",
        hafer: "#EFE5D6",
        papier: "#FFFCF7",
        holz: { 200: "#E3CDAF", 400: "#C9A27A", 600: "#A67C52" },
        nuss: "#8B5A2B",
        roest: "#5B3A1E",
        espresso: "#2A1A0F",
        kupfer: "#B5622D",
        salbei: "#6E8B6A",
        kirsche: "#A8452F",
        leaf: {
          light: "#5A8A54",
          DEFAULT: "#3D6B3A",
          dark: "#2D4A2B",
        },
      },
      fontFamily: {
        sans: ["var(--font-text)", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        display: ["var(--font-display)", "Georgia", "serif"],
      },
      keyframes: {
        "tap-pulse": {
          "0%": { opacity: "0.6", transform: "scale(0.9)" },
          "60%": { opacity: "0.25", transform: "scale(1.05)" },
          "100%": { opacity: "0", transform: "scale(1.15)" },
        },
        "fade-in-up": {
          "0%": { opacity: "0", transform: "translateY(4px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "tap-pulse": "tap-pulse 700ms ease-out forwards",
        "fade-in-up": "fade-in-up 200ms ease-out",
      },
    },
  },
  plugins: [],
};

export default config;
