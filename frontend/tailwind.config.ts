import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        dell: {
          blue: "#0076CE",
          dark: "#0B1F3A",
        },
      },
    },
  },
  plugins: [],
};

export default config;
