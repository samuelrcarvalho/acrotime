declare namespace Cloudflare {
  interface Env {
    DB: D1Database
    ASSETS: Fetcher
    LOBBY: DurableObjectNamespace<import('./lobby').Lobby>
    ROOM: DurableObjectNamespace<import('./room').Room>
    /** Entradas e conexões por minuto, por rede. */
    LIMITE_ENTRADAS: RateLimit
    LIMITE_CONEXOES: RateLimit
    /** Frases, votos e denúncias do Acrotime do dia. */
    LIMITE_DIA: RateLimit
    /** Sem ele, a entrada com Google fica desligada. */
    GOOGLE_CLIENT_ID?: string
    /** Entrada da área administrativa com Google. Separado para não ligar a dos jogadores junto. */
    ADMIN_GOOGLE_CLIENT_ID?: string
    /** Segredo: e-mails dos administradores, separados por vírgula. O repositório é público, então não vão no código. */
    ADMIN_EMAILS?: string
    /** Segredo que assina as sessões; mínimo de 32 caracteres. */
    SESSION_SECRET?: string
    /** '1' liga o login de desenvolvimento. Nunca definir em produção. */
    DEV_LOGIN?: string
  }
}
interface Env extends Cloudflare.Env {}
