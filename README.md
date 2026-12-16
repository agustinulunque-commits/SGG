# Sistema de Gestión de Gastos (SGG)

Aplicación web estática (HTML + JS) con persistencia relacional en el navegador.

## Arquitectura
- **SQLite en el cliente**: `sql.js` (WebAssembly), incluido en `vendor/` para funcionar sin conexión.
- **Persistencia**: un archivo `.sqlite` por cuenta en el **OPFS** (`navigator.storage.getDirectory()`).
  No se usa `localStorage`/`sessionStorage` para datos (solo: correo de la sesión activa, tema visual y el token de corta duración de la nube).
- **Borrado lógico**: `UPDATE movimientos SET activo = 0`. No hay `DELETE` en el código.
- **Comprobantes**: `fetch` + `FormData` a ImgBB; en SQLite solo se guarda la URL (`url_comprobante`). Si falla, el movimiento se guarda con `NULL` y se avisa.
- **Reportes**: Chart.js con consultas `SUM` + `GROUP BY` (dona de egresos por categoría y barras ingresos vs. egresos).
- **Nube (BaaS)**: Supabase Auth + Storage. Se sube/descarga el binario `.sqlite`; en un dispositivo nuevo el login descarga la base y la instala en OPFS.

## Configuración (`js/config.js`)
1. Supabase → crear proyecto → *Authentication → Providers → Email*: desactivar **Confirm email**.
2. *Storage* → crear bucket **privado** `sgg-backups`.
3. En el *SQL Editor* ejecutar:
```sql
create policy "sgg_respaldo_propio" on storage.objects for all to authenticated
using (bucket_id = 'sgg-backups' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'sgg-backups' and (storage.foldername(name))[1] = auth.uid()::text);
```
4. Completar `supabaseUrl` y `supabaseKey` (anon public) y `imgbbKey` (https://api.imgbb.com/).

Sin claves la app funciona igual, pero solo en el dispositivo local.

## Ejecutar
OPFS exige contexto seguro: servir con `npx serve .` / `python3 -m http.server` (localhost) o HTTPS.
Probado en Chromium; Firefox reciente también. Verificación del OPFS: DevTools → Application → Storage → Origin Private File System.
