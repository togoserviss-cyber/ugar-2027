import type { NextConfig } from "next";
const config: NextConfig = {
  compress: false, // сжатие задерживало бы живой поток событий (SSE)
  devIndicators: false,
};
export default config;
