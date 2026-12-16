/*
 * Versión demo con límite de uso. El conteo vive en el servidor (Supabase), así que
 * borrar datos o reinstalar no lo reinicia. La llave "publishable" es pública por
 * diseño: solo permite llamar a demo_activate y demo_consume (ver supabase/migrations).
 */
export const DEMO = {
  enabled: true,
  url: "https://zpawoqkqwursafpstkjv.supabase.co",
  key: "sb_publishable_HkDPpmPgwBgh-Ca9rhcMNg_BuKNJE69",
};
