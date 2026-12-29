import path from 'node:path'
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [
    cloudflareTest(async () => ({
      wrangler: { configPath: './wrangler.jsonc' },
      miniflare: {
        bindings: {
          DEV_LOGIN: '1',
          ADMIN_EMAILS: 'Chefe@teste.local, outra@teste.local',
          SESSION_SECRET: 'segredo-de-teste-com-32-caracteres!!',
          GOOGLE_CLIENT_ID: 'cliente-teste',
          TEST_MIGRATIONS: await readD1Migrations(path.join(import.meta.dirname, 'migrations')),
        },
      },
    })),
  ],
  test: { include: ['test/**/*.test.ts'], setupFiles: ['./test/setup.ts'] },
})
