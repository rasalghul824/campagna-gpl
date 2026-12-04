/**
 * Regole della campagna. Gli stessi valori sono nel database
 * (public.soglia_litri, public.litri_massimi_riga): un test verifica che coincidano.
 */
export const SOGLIA_LITRI = 500;
export const BONUS_EURO = 5;
/** Litri massimi credibili per un singolo rifornimento GPL. */
export const LITRI_MASSIMI_RIGA = 150;
export const RIGHE_PER_FOGLIO_MAX = 100;
/**
 * Primo giorno della campagna (AAAA-MM-GG). Le righe con data precedente
 * ricevono un avviso. null finché la data non è decisa.
 */
export const INIZIO_CAMPAGNA: string | null = null;
/** Righe della tabella sulla scheda stampata. */
export const RIGHE_SCHEDA = 15;
