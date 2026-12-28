import {
  defineConfig,
  postgres18,
  postgresDriver,
  prisma7Schema,
} from '@prisma/orm-postgres/config'
import dotenv from 'dotenv'
import dotenvExpand from 'dotenv-expand'
import { definePrismaConfig } from 'prisma/config'

dotenvExpand.expand(dotenv.config())

export default definePrismaConfig({
  orm: defineConfig({
    contract: prisma7Schema('prisma', {
      requiredCapabilities: [...postgres18, ...postgresDriver],
    }),
    output: 'src/generated/prisma8',
    db: { connection: process.env.DATABASE_URL },
    migrations: { dir: 'prisma8/migrations' },
  }),
})
