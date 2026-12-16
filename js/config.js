/* Configuración de servicios externos. Completar con las claves propias (ver README).
   La clave "anon" de Supabase y la de ImgBB están pensadas para usarse desde el navegador. */
window.SGG = window.SGG || {};
SGG.config = {
  supabaseUrl: 'https://lwnuzvuxcuvlxaokyusr.supabase.co',            /* ej.: https://xxxx.supabase.co */
  supabaseKey: 'sb_publishable_twOluSBwhW4Squ9OB3HLXQ_b9yfhFC-',            /* Project Settings → API → anon public key */
  bucket: 'sgg-backups',      /* bucket privado de Supabase Storage */
  imgbbKey: '1a299311422688c0faf0931de4dd10ab'                /* https://api.imgbb.com/ → "Get API key" */
};
