import { expect, test } from '@playwright/test'

const api = process.env.TENANCY_TEST_API_URL ?? 'http://localhost:38467'
const posts = '/admin/api/resources/tenantPosts'
const credentials = {
  email: process.env.DEMO_ADMIN_EMAIL ?? 'admin@example.com',
  password: process.env.DEMO_ADMIN_PASSWORD ?? 'admin12345',
}

test.use({ baseURL: api, extraHTTPHeaders: { origin: api } })

test('one session uses independent organizations across REST and GraphQL', async ({ request }) => {
  const signedIn = await request.post('/api/auth/sign-in/email', {
    data: credentials,
  })
  expect(signedIn.ok()).toBe(true)
  const discovery = await request.get('/admin/api/auth/me')
  const { organizations } = await discovery.json()
  expect(organizations.map((organization: { name: string }) => organization.name)).toEqual([
    'Alpha',
    'Beta',
  ])
  const [alpha, beta] = organizations.map((organization: { id: string }) => ({
    'x-modern-admin-tenant': organization.id,
  }))

  expect((await request.get(posts + '/actions/list')).status()).toBe(403)
  const [alphaList, betaList, betaSession] = await Promise.all([
    request.get(posts + '/actions/list', { headers: alpha }),
    request.get(posts + '/actions/list', { headers: beta }),
    request.get('/admin/api/auth/me', { headers: beta }),
  ])
  const a = await alphaList.json()
  const b = await betaList.json()
  expect(a.meta.total).toBe(3)
  expect(b.meta.total).toBe(7)
  expect(a.records[0].params.authorId).toBeTruthy()
  expect(b.records[0].params.authorId).toBeTruthy()
  expect(a.records[0].populated.authorId.params.name).toBe('Alpha')
  expect((await betaSession.json()).user.role).toMatch(
    /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
  )
  const authors = '/admin/api/resources/tenantAuthors/actions/list'
  for (const [headers, name] of [
    [alpha, 'Alpha'],
    [beta, 'Beta'],
  ] as const) {
    const first = await request.get(authors, { headers })
    expect((await first.json()).records[0].params.name).toBe(name)
    const repeat = await request.get(authors, { headers })
    expect(repeat.headers()['x-cache']).toBe('HIT')
    expect((await repeat.json()).records[0].params.name).toBe(name)
  }
  const forbidden = await request.get(posts + '/records/' + b.records[0].id + '/actions/show', {
    headers: alpha,
  })
  expect(forbidden.status()).toBe(404)
  expect(
    (
      await request.post(posts + '/actions/bulkDelete', {
        headers: alpha,
        data: { recordIds: [a.records[0].id, b.records[0].id] },
      })
    ).status(),
  ).toBe(404)
  const crossOrganization = await request.post(posts + '/actions/new', {
    headers: alpha,
    data: { title: 'Cross-organization', authorId: b.records[0].params.authorId },
  })
  expect(crossOrganization.status()).toBe(400)
  expect((await crossOrganization.json()).propertyErrors.authorId.type).toBe('foreignKey')
  expect(
    (
      await request.post(posts + '/actions/new', {
        headers: beta,
        data: { title: 'Read-only', authorId: b.records[0].params.authorId },
      })
    ).status(),
  ).toBe(403)

  for (const [headers, count] of [
    [alpha, 3],
    [beta, 7],
  ] as const) {
    const graph = await request.post('/admin/graphql', {
      headers,
      data: { query: '{ tenantPostsList { id title } }' },
    })
    expect((await graph.json()).data.tenantPostsList).toHaveLength(count)
    const timeSeries = await request.post('/admin/api/timeseries', {
      headers,
      data: {
        resource: 'tenantPosts',
        dateField: 'createdAt',
        step: 'day',
        metric: 'count',
        from: new Date(Date.now() - 3 * 86400_000).toISOString(),
        to: new Date(Date.now() + 86400_000).toISOString(),
      },
    })
    const { series } = await timeSeries.json()
    const points = series.flatMap((item: { points: { value: number }[] }) => item.points)
    expect(points.reduce((sum: number, point: { value: number }) => sum + point.value, 0)).toBe(
      count,
    )
  }

  const create = await request.post(posts + '/actions/new', {
    headers: alpha,
    data: { title: 'Owned by Alpha', authorId: a.records[0].params.authorId },
  })
  expect(create.ok(), await create.text()).toBe(true)
  const { record } = await create.json()
  const path = posts + '/records/' + record.id + '/actions/'
  try {
    expect(record.params).not.toHaveProperty('organizationId')
    expect((await request.get(path + 'show', { headers: alpha })).status()).toBe(200)
    expect((await request.get(path + 'show', { headers: beta })).status()).toBe(404)
    const transfer = await request.patch(path + 'edit', {
      headers: alpha,
      data: { organizationId: organizations[1].id },
    })
    expect(transfer.status()).toBe(400)
    expect((await request.get(path + 'show', { headers: beta })).status()).toBe(404)
  } finally {
    expect((await request.delete(path + 'delete', { headers: alpha })).ok()).toBe(true)
  }

  const exports = '/admin/api/data-transfer/tenantPosts/exports'
  const queued = await request.post(exports, {
    headers: alpha,
    data: { format: 'json', columns: ['title'] },
  })
  expect(queued.status(), await queued.text()).toBe(201)
  const { id: job } = await queued.json()
  await expect
    .poll(async () => {
      const jobs = await request.get(exports, { headers: alpha })
      return (await jobs.json()).jobs.find((item: { id: string }) => item.id === job)?.status
    })
    .toBe('completed')
  const file = await request.get(`${exports}/${job}/download`, { headers: alpha })
  expect(file.ok()).toBe(true)
  expect(await file.json()).toHaveLength(3)
  expect((await request.get(`${exports}/${job}/download`, { headers: beta })).status()).toBe(404)
})

test('switches organizations without retaining the previous table at mobile width', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  expect((await page.request.post('/api/auth/sign-in/email', { data: credentials })).ok()).toBe(
    true,
  )
  await page.goto('/admin/resources/tenantPosts')
  const select = page.getByRole('combobox', { name: 'Organization' })
  await select.selectOption({ label: 'Alpha' })
  await expect(page.getByRole('button', { name: /^Select row Post 3 / })).toBeVisible()
  await expect(page.getByText('Post 7', { exact: true })).toHaveCount(0)
  page.once('dialog', (dialog) => dialog.accept())
  await select.selectOption({ label: 'Beta' })
  await expect(select.locator('option:checked')).toHaveText('Beta')
  await page.goto('/admin/resources/tenantPosts')
  await expect(page.getByText('Post 7', { exact: true }).filter({ visible: true })).toBeVisible()
})
