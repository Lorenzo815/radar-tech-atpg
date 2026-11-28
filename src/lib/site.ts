export const SITE_NAME = "Radar Tech ATPG";
export const SITE_DESCRIPTION =
  "Agenda verificada de eventos de tecnologia no Brasil, com atenção especial a Ponta Grossa, Campos Gerais e Paraná. Uma iniciativa da Associação de Tecnologia de Ponta Grossa.";
export const ATPG_URL = "https://atpg.net.br";
export const ATPG_INSTAGRAM = "https://www.instagram.com/atpg_br";

// Vercel exposes the production domain at build time; fall back to localhost for local builds.
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL
  ? process.env.NEXT_PUBLIC_SITE_URL
  : process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "http://localhost:3000";
