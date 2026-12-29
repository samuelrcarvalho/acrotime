declare namespace Cloudflare {
  interface Env {
    DB: D1Database
    ASSETS: Fetcher
    GOOGLE_CLIENT_ID?: string
    /** Segredo que assina as sessões; mínimo de 32 caracteres. */
    SESSION_SECRET?: string
    /** '1' liga o login de desenvolvimento. Nunca definir em produção. */
    DEV_LOGIN?: string
  }
}
interface Env extends Cloudflare.Env {}
