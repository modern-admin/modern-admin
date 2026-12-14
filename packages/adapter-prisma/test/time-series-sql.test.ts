import { Database, type SQLQueryBindings } from 'bun:sqlite'
import { describe, expect, test } from 'bun:test'
import type { Sql } from '@prisma/client/runtime/client'
import { Filter, type TimeSeriesQuery } from '@modern-admin/core'
import { PrismaResource } from '../src/resource.js'
import { userModel } from './_helpers/dmmf.js'

const query: TimeSeriesQuery = {
  dateField: 'createdAt',
  step: 'week',
  metric: 'count',
  from: new Date('2026-01-05T00:00:00Z'),
  to: new Date('2026-01-11T23:59:59.999Z'),
}

function fixture(db: Database) {
  db.run('CREATE TABLE "user""log" ("event date" DATETIME, age INTEGER, role TEXT, email TEXT)')
  const sizes: number[] = []
  const resource = new PrismaResource({
    dialect: 'sqlite',
    model: {
      ...userModel,
      dbName: 'user"log',
      fields: userModel.fields.map((f) =>
        f.name === 'createdAt' ? { ...f, dbName: 'event date' } : f,
      ),
    },
    enums: [{ name: 'Role', values: [{ name: 'ADMIN', dbName: 'a' }] }],
    client: {
      async $queryRaw(statement: Sql) {
        const rows = db.query(statement.sql).all(...(statement.values as SQLQueryBindings[]))
        sizes.push(rows.length)
        return rows
      },
    },
  })
  return { resource, sizes }
}

describe('database-side time series', () => {
  test('rollups map physical enum names and keep the exact non-null sample size', async () => {
    using db = new Database(':memory:')
    const { resource } = fixture(db)
    db.run(`INSERT INTO "user""log" VALUES
      ('2026-01-05T00:01:00Z',1,'a',NULL),('2026-01-05T00:02:00Z',NULL,'a',NULL),
      ('2026-01-05T01:00:00Z',100,'a',NULL),('2026-01-05',5,'b',NULL)`)
    expect(
      await resource.aggregateRollup({
        dateField: 'createdAt',
        dimensions: ['role'],
        field: 'age',
        filters: { role: 'ADMIN' },
        grain: 'hour',
        from: query.from,
        until: new Date(+query.from + 3600000),
        limit: 10,
      }),
    ).toEqual([
      {
        bucket: '2026-01-05T00',
        dimensions: ['ADMIN'],
        count: 2,
        nonNullCount: 1,
        sum: 1,
        min: 1,
        max: 1,
      },
    ])
  })

  test('uses the transaction client, physical names and bound PostgreSQL filters', async () => {
    const statements: Sql[] = []
    const client = {
      async $transaction(fn: (tx: unknown) => Promise<unknown>) {
        return fn({
          user: { $name: 'User' },
          async $queryRaw(statement: Sql) {
            statements.push(statement)
            return [{ bucket: '2026-01-05', value: 42n }]
          },
        })
      },
    }
    const model = {
      ...userModel,
      name: 'people',
      schema: 'app',
      fields: userModel.fields.map((f) =>
        f.name === 'createdAt'
          ? { ...f, dbName: 'created_at', nativeType: ['Timestamptz', []] }
          : f,
      ),
    }
    const resource = new PrismaResource({ client, model, clientKey: 'user' })
    const filter = new Filter({ email: "co:O'Brien", age: 'gt:21' }, resource)
    const result = await resource.transaction(() => resource.aggregateTimeSeries(filter, query))
    expect(result.series[0]?.points).toEqual([{ date: '2026-01-05', value: 42 }])
    const [statement] = statements
    expect(statement?.text).toContain('FROM "app"."User"')
    expect(statement?.text).toContain('"created_at" AT TIME ZONE')
    expect(statement?.text).not.toContain("O'Brien")
    expect(statement?.values).toContain("%O'Brien%")
    expect(statement?.values).toContain(21)
  })

  test('reads over 100k rows as one point and compares disjoint inclusive windows', async () => {
    using db = new Database(':memory:')
    const { resource, sizes } = fixture(db)
    db.run(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 100001)
      INSERT INTO "user""log" SELECT '2026-01-05T00:00:00.000Z', i, 'a', 'user' FROM n`)
    db.run(
      `INSERT INTO "user""log" VALUES
      ('2026-01-04T23:59:59.999Z',1,'a','user'),
      (?,2,'a','user'),
      ('2026-01-08',3,'other','user')`,
      [query.to.getTime()],
    )
    const result = await resource.aggregateTimeSeries(new Filter({ role: 'ADMIN' }, resource), {
      ...query,
      comparePrevious: true,
    })
    expect(result.series[0]?.points).toEqual([{ date: '2026-01-05', value: 100002 }])
    expect(result.previous?.[0]?.points).toEqual([{ date: '2025-12-29', value: 1 }])
    expect(result.truncated).toBeUndefined()
    expect(sizes).toEqual([1, 1])
  })

  test('reduces top N in SQL, weights the remaining averages and skips null values', async () => {
    using db = new Database(':memory:')
    const { resource, sizes } = fixture(db)
    db.run(`INSERT INTO "user""log" VALUES
      ('2026-01-05',100,'a',NULL), ('2026-01-05',20,'b',NULL),
      ('2026-01-06',NULL,'c',NULL), ('2026-01-06',2,'c',NULL), ('2026-01-06',5,'c',NULL)`)
    for (const [metric, expected] of [
      ['avg', 9],
      ['min', 2],
      ['max', 20],
      ['sum', 27],
    ] as const) {
      const result = await resource.aggregateTimeSeries(new Filter({}, resource), {
        ...query,
        metric,
        field: 'age',
        groupBy: 'role',
        topN: 1,
      })
      expect(result.series).toEqual([
        { key: 'ADMIN', points: [{ date: '2026-01-05', value: 100 }] },
        { key: '__other__', points: [{ date: '2026-01-05', value: expected }] },
      ])
    }
    expect(sizes).toEqual([2, 2, 2, 2])
  })

  test('binds filter values and intersects date filters with the requested range', async () => {
    using db = new Database(':memory:')
    const { resource } = fixture(db)
    const email = "O'Brien"
    db.run(
      `INSERT INTO "user""log" VALUES
      ('2026-01-05',1,'a',?), ('2026-01-06',2,'a',?), ('2026-01-06',3,'a','other')`,
      [email, email],
    )
    const filter = new Filter(
      {
        email: { operator: 'eq', value: email },
        createdAt: { operator: 'between', from: '2026-01-06' },
      },
      resource,
    )
    const result = await resource.aggregateTimeSeries(filter, {
      ...query,
      step: 'all',
      field: 'age',
      metric: 'sum',
    })
    expect(result.series[0]?.points).toEqual([{ date: '2026-01-05', value: 2 }])
  })
})

test('orders sub-minute samples, skips NULL and interpolates percentiles in SQLite', async () => {
  using db = new Database(':memory:')
  const { resource } = fixture(db)
  db.run('ALTER TABLE "user""log" ADD COLUMN id INTEGER')
  db.run(`INSERT INTO "user""log" VALUES
    ('2026-01-05T00:00:20Z',20,'a',NULL,1),
    ('2026-01-05T00:00:00Z',100,'a',NULL,2),
    ('2026-01-05T00:00:30Z',NULL,'a',NULL,3),
    ('2026-01-05T00:01:00Z',10,'a',NULL,4)`)
  for (const [metric, expected] of [
    ['first', 100],
    ['last', 20],
    ['delta', -80],
    ['rate', -4],
    ['p95', 96],
    ['p99', 99.2],
    ['avg', 60],
  ] as const) {
    const { series } = await resource.aggregateTimeSeries(new Filter({}, resource), {
      ...query,
      step: 'minute',
      metric,
      field: 'age',
      groupBy: 'role',
    })
    const points = series[0]!.points
    expect(points[0]!.date).toBe('2026-01-05T00:00:00.000Z')
    expect(points[0]!.value).toBeCloseTo(expected)
    expect(points.length).toBe(metric === 'delta' || metric === 'rate' ? 1 : 2)
  }
})
