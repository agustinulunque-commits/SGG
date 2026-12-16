/* Configuración de servicios externos. Completar con las claves propias (ver README).
   La clave "anon" de Supabase y la de ImgBB están pensadas para usarse desde el navegador. */
window.SGG = window.SGG || {};
SGG.config = {
  supabaseUrl: '',            /* ej.: https://xxxx.supabase.co */
  supabaseKey: '',            /* Project Settings → API → anon public key */
  bucket: 'sgg-backups',      /* bucket privado de Supabase Storage */
  imgbbKey: '1a299311422688c0faf0931de4dd10ab'                /* https://api.imgbb.com/ → "Get API key" */
};
