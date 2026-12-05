import type { NextConfig } from "next";

const sviluppo = process.env.NODE_ENV === "development";

/**
 * Regole di sicurezza dei contenuti (CSP): il browser carica script, stili,
 * immagini e connessioni solo da questo sito. Se un giorno qualcuno
 * riuscisse a inserire codice nella pagina (XSS), non potrebbe caricare
 * script da fuori né inviare dati altrove con fetch, immagini o moduli.
 * 'unsafe-inline' per gli script serve a Next.js con le pagine pre-generate
 * (i "nonce" richiederebbero di generare ogni pagina a ogni richiesta).
 * La sessione è comunque in cookie httpOnly, illeggibili da JavaScript.
 * Supabase e Gemini sono chiamati solo dal server: il browser non li contatta.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${sviluppo ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  `connect-src 'self'${sviluppo ? " ws:" : ""}`,
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(sviluppo ? [] : ["upgrade-insecure-requests"]),
].join("; ");

// Intestazioni di sicurezza su tutte le pagine.
const intestazioniSicurezza = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: intestazioniSicurezza }];
  },
};

export default nextConfig;
