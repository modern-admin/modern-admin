import { expect, test } from 'bun:test'
import { SQL } from 'bun'
import { drizzle } from 'drizzle-orm/bun-sql'
import { DrizzleAiTaskStore, type DrizzleLike } from '../src'
import { maAiTask, maAiTaskEvent } from '../src/schema/pg.js'

const url = process.env.MODERN_ADMIN_DRIZZLE_TEST_URL

test.skipIf(!url)(
  'filters assistant tasks by organization and conversation before limiting',
  async () => {
    const connection = new SQL(url!, { max: 1 })
    try {
      await connection`
      CREATE TEMP TABLE ma_ai_task (
        id uuid PRIMARY KEY,
        idempotency_key text UNIQUE,
        kind text NOT NULL,
        resource_id text,
        record_id text,
        user_id text,
        status text NOT NULL,
        input jsonb NOT NULL,
        output jsonb,
        error text,
        progress integer,
        created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
        updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
        started_at timestamptz,
        finished_at timestamptz
      )
    `
      const store = new DrizzleAiTaskStore(
        drizzle(connection) as unknown as DrizzleLike,
        maAiTask,
        maAiTaskEvent,
      )
      const enqueue = (tenantScope: string, conversationId: string) =>
        store.enqueue({
          kind: 'assistant-chat',
          userId: 'owner',
          input: { tenantScope, conversationId },
        })
      const original = await enqueue('alpha', 'reports')
      // Reproduce rows written by drivers that stored the JSON as a string.
      await connection`UPDATE ma_ai_task SET input = to_jsonb(input::text) WHERE id = ${original.id}`
      const report = await enqueue('alpha', 'reports')
      await enqueue('beta', 'reports')
      await enqueue('alpha', 'another chat')

      const [encoding] =
        await connection`SELECT jsonb_typeof(input) AS type FROM ma_ai_task WHERE id = ${report.id}`
      expect(encoding.type).toBe('object')
      const fields = { tenantScope: 'alpha', conversationId: 'reports' }
      const filter = { kind: 'assistant-chat', userId: 'owner' }
      expect(
        (await store.listByInput(fields, { ...filter, limit: 1 })).map(({ id }) => id),
      ).toEqual([report.id])
      expect((await store.listByInput(fields, filter)).map(({ id }) => id)).toEqual([
        report.id,
        original.id,
      ])
    } finally {
      await connection.close()
    }
  },
)
