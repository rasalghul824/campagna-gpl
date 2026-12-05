import type { CookieOptions } from "@supabase/ssr";

/**
 * Opzioni dei cookie di sessione di Supabase.
 * httpOnly: il JavaScript della pagina non può leggerli, quindi nemmeno un
 * eventuale script malevolo (XSS) potrebbe rubare la sessione.
 * L'app non usa Supabase dal browser: tutte le chiamate passano dal server,
 * che è l'unico a dover leggere questi cookie.
 */
export const OPZIONI_COOKIE_SESSIONE: CookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
};
