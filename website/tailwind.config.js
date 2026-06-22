/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,ts,jsx,tsx,mdx}", "./components/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: "#0A2540",
          deep: "#061A30",
          soft: "#E6ECF3",
          ink: "#0D1A2E",
        },
        ember: "#D03A2D",
        gold: "#E0B96A",
        ink: {
          50: "#F8F9FB",
          100: "#F1F4F8",
          200: "#E2E6EC",
          300: "#C8CFD8",
          400: "#9AA4B0",
          500: "#5C6B7A",
          700: "#2C3845",
          900: "#0A2540",
        },
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
        sans: ['"Inter"', "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
      },
      boxShadow: {
        card: "0 4px 24px -8px rgba(10, 37, 64, 0.12)",
        cardLg: "0 20px 60px -20px rgba(10, 37, 64, 0.25)",
        glow: "0 0 60px -10px rgba(255,255,255,0.12)",
      },
      keyframes: {
        floatUp: {
          "0%": { transform: "translateY(20px)", opacity: "0" },
          "100%": { transform: "translateY(0)", opacity: "1" },
        },
        marquee: {
          "0%": { transform: "translateX(0)" },
          "100%": { transform: "translateX(-50%)" },
        },
        pulse2: {
          "0%, 100%": { transform: "scale(1)", opacity: "1" },
          "50%": { transform: "scale(1.08)", opacity: "0.8" },
        },
      },
      animation: {
        floatUp: "floatUp 0.8s cubic-bezier(0.16,1,0.3,1) both",
        marquee: "marquee 38s linear infinite",
        pulse2: "pulse2 2.2s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
