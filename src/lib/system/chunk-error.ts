/**
 * Rozpoznání chyby „nepodařilo se načíst JS chunk".
 *
 * Proč: po každém deployi mají otevřené stránky odkazy na staré hashované
 * chunky. Když uživatel klikne na odkaz, dynamický import selže a spadne
 * error boundary — vypadá to jako rozbitý web, přitom stačí načíst stránku
 * znovu. V GA4 to vidíme jako `error_boundary_triggered`.
 *
 * Testováno zvlášť, protože jde o čistou funkci bez prohlížeče.
 */
const CHUNK_ERROR_PATTERNS = [
  /Loading chunk [\w-]+ failed/i,
  /Loading CSS chunk/i,
  /ChunkLoadError/i,
  /Importing a module script failed/i,
  /Failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
];

export function isChunkLoadError(message: unknown): boolean {
  if (typeof message !== "string" || message.length === 0) return false;
  return CHUNK_ERROR_PATTERNS.some((re) => re.test(message));
}
