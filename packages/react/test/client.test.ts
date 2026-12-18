import { describe, expect, it, mock } from 'bun:test'
import { AdminClient } from '../src/client.js'

describe('AdminClient.timeseries', () => {
  it('serializes date-only ranges as ISO datetimes', async () => {
    let body: Record<string, unknown> | undefined
    const fetchMock = mock(async (_input: RequestInfo | URL, init?: RequestInit) => {
      body = JSON.parse(String(init?.body)) as Record<string, unknown>
      return new Response(JSON.stringify({ series: [], supported: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    })
    const client = new AdminClient({
      baseUrl: 'https://example.test',
      fetchImpl: fetchMock as unknown as typeof fetch,
    })
    await client.timeseries({
      resource: 'users',
      dateField: 'createdAt',
      step: 'day',
      metric: 'count',
      from: '2026-05-01',
      to: '2026-05-09',
    })

    expect(body?.from).toBe('2026-05-01T00:00:00.000Z')
    expect(body?.to).toBe('2026-05-09T23:59:59.999Z')
  })
})

/** Captures the URL + init of every fetch made while `run` executes. */
const captureRequests = async (
  run: (client: AdminClient) => Promise<unknown>,
): Promise<Array<{ url: string; init?: RequestInit }>> => {
  const seen: Array<{ url: string; init?: RequestInit }> = []
  const fetchImpl = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    seen.push({ url: String(input), ...(init ? { init } : {}) })
    return new Response(JSON.stringify({}), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }
  await run(new AdminClient({ baseUrl: 'https://example.test', fetchImpl }))
  return seen
}

describe('AdminClient — audit log', () => {
  it('serializes both parts of a composite cursor', async () => {
    const [req] = await captureRequests((client) =>
      client.listAuditLog({ before: 1_700_000_000_000, beforeId: 'cursor-id' }),
    )

    expect(req?.url).toBe(
      'https://example.test/admin/api/audit-log?before=1700000000000&beforeId=cursor-id',
    )
  })
})

describe('AdminClient — injectable boundaries', () => {
  it('starts SSO with success/error callbacks and removes stale errors on retry', async () => {
    let sent: unknown
    const navigate = mock(() => undefined)
    const client = new AdminClient({
      getCurrentUrl: () =>
        'https://admin.example.test/admin?resource=users&error=failed&error_description=bad#records',
      navigate,
      fetchImpl: async (_input, init) => {
        sent = JSON.parse(String(init?.body))
        return Response.json({ url: 'https://sso.example.test/authorize' })
      },
    })
    await client.loginSocial('authentik')
    expect(sent).toEqual({
      provider: 'authentik',
      callbackURL: 'https://admin.example.test/admin?resource=users#records',
      errorCallbackURL: 'https://admin.example.test/admin?resource=users#records',
    })
    expect(navigate).toHaveBeenCalledWith('https://sso.example.test/authorize')
  })

  it('reports a missing SSO redirect URL as an error', async () => {
    const client = new AdminClient({ fetchImpl: async () => Response.json({}) })
    await expect(client.loginSocial('authentik')).rejects.toThrow('redirect URL')
  })

  it('uses provider-specific auth paths', async () => {
    const seen: string[] = []
    const client = new AdminClient({
      baseUrl: 'https://example.test',
      authPaths: {
        emailSignIn: '/session/login',
        socialSignIn: '/session/oauth',
        signOut: '/session/logout',
      },
      navigate: () => undefined,
      fetchImpl: async (input) => {
        seen.push(String(input))
        return new Response(JSON.stringify({ url: 'https://sso.example.test/authorize' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      },
    })
    await client.login('admin@example.test', 'secret')
    await client.loginSocial('example', 'https://app.test/callback')
    await client.logout()

    expect(seen).toEqual([
      'https://example.test/session/login',
      'https://example.test/session/oauth',
      'https://example.test/session/logout',
    ])
  })
})

describe('AdminClient — demo session persistence', () => {
  it('keeps demo credentials after a temporary failure and shares concurrent recovery', async () => {
    const stored = new Map<string, string>()
    const options = {
      persistDemoSession: true,
      storage: {
        getItem: (key: string) => stored.get(key) ?? null,
        setItem: (key: string, value: string) => void stored.set(key, value),
        removeItem: (key: string) => void stored.delete(key),
      },
    }
    await new AdminClient({
      ...options,
      fetchImpl: async () => Response.json({}),
    }).login('admin@example.test', 'demo-password')

    let signedIn = false
    let signIns = 0
    const recovery = Promise.withResolvers<void>()
    const recovering = Promise.withResolvers<void>()
    const client = new AdminClient({
      ...options,
      fetchImpl: async (input) => {
        if (String(input).endsWith('/sign-in/email')) {
          signIns++
          if (signIns === 1) return new Response(null, { status: 503 })
          recovering.resolve()
          await recovery.promise
          signedIn = true
        } else if (!signedIn) {
          return new Response(null, { status: 401 })
        }
        return Response.json({})
      },
    })

    await expect(client.me()).rejects.toMatchObject({ status: 503 })
    const me = client.me()
    const config = client.config()
    await recovering.promise
    recovery.resolve()
    await Promise.all([me, config])
    expect(signIns).toBe(2)
  })
})

describe('AdminClient — custom actions', () => {
  it('POSTs a resource action with the payload as the body', async () => {
    const [req] = await captureRequests((c) =>
      c.invokeResourceAction('users', 'sendMassPush', { title: 'Hi' }),
    )
    expect(req?.url).toBe('https://example.test/admin/api/resources/users/actions/sendMassPush')
    expect(req?.init?.method).toBe('POST')
    expect(JSON.parse(String(req?.init?.body))).toEqual({ title: 'Hi' })
  })

  it('POSTs a record action with the payload as the body', async () => {
    const [req] = await captureRequests((c) =>
      c.invokeRecordAction('users', '42', 'sendFirebase', { title: 'Hi' }),
    )
    expect(req?.url).toBe(
      'https://example.test/admin/api/resources/users/records/42/actions/sendFirebase',
    )
    expect(req?.init?.method).toBe('POST')
    expect(JSON.parse(String(req?.init?.body))).toEqual({ title: 'Hi' })
  })

  it('POSTs a bulk action with the selection alongside the payload', async () => {
    const [req] = await captureRequests((c) =>
      c.invokeBulkAction('users', 'tagAll', ['1', '2'], { tag: 'vip' }),
    )
    expect(req?.url).toBe('https://example.test/admin/api/resources/users/actions/tagAll')
    expect(req?.init?.method).toBe('POST')
    expect(JSON.parse(String(req?.init?.body))).toEqual({
      tag: 'vip',
      recordIds: ['1', '2'],
    })
  })

  it('a bulk payload cannot clobber recordIds', async () => {
    // `recordIds` is what the server routes on — a stray payload key of the
    // same name must not win, or the action would target the wrong rows.
    const [req] = await captureRequests((c) =>
      c.invokeBulkAction('users', 'tagAll', ['1'], { recordIds: ['999'] }),
    )
    expect(JSON.parse(String(req?.init?.body))).toEqual({ recordIds: ['1'] })
  })

  it('primes a resource action with a GET', async () => {
    const [req] = await captureRequests((c) => c.fetchResourceAction('users', 'sendMassPush'))
    expect(req?.url).toBe('https://example.test/admin/api/resources/users/actions/sendMassPush')
    // No explicit method → fetch defaults to GET, which is what the server
    // route matches. A body here would be a bug.
    expect(req?.init?.method).toBeUndefined()
    expect(req?.init?.body).toBeUndefined()
  })

  it('appends query params to a priming GET', async () => {
    const [req] = await captureRequests((c) =>
      c.fetchResourceAction('users', 'sendMassPush', { preview: '1' }),
    )
    expect(req?.url).toBe(
      'https://example.test/admin/api/resources/users/actions/sendMassPush?preview=1',
    )
  })

  it('primes a record action with a GET', async () => {
    const [req] = await captureRequests((c) => c.fetchRecordAction('users', '42', 'sendFirebase'))
    expect(req?.url).toBe(
      'https://example.test/admin/api/resources/users/records/42/actions/sendFirebase',
    )
  })

  it('encodes ids and action names into the path', async () => {
    const [req] = await captureRequests((c) => c.fetchRecordAction('a b', 'x/y', 'send push'))
    expect(req?.url).toBe(
      'https://example.test/admin/api/resources/a%20b/records/x%2Fy/actions/send%20push',
    )
  })
})

describe('AdminClient.list', () => {
  it('serializes structured filters with repeated values intact', async () => {
    const [req] = await captureRequests((client) =>
      client.list('users', {
        filters: {
          name: { operator: 'in', values: ['Smith, John', 'Alice'] },
          deletedAt: { operator: 'empty' },
        },
      }),
    )
    const url = new URL(req!.url)

    expect(url.searchParams.get('filters[name][operator]')).toBe('in')
    expect(url.searchParams.getAll('filters[name][values][]')).toEqual(['Smith, John', 'Alice'])
    expect(url.searchParams.get('filters[deletedAt][operator]')).toBe('empty')
  })

  it('sends no cache-busting hints by default', async () => {
    const [req] = await captureRequests((c) => c.list('users', { page: 2 }))
    expect(req?.url).toBe('https://example.test/admin/api/resources/users/actions/list?page=2')
    const headers = req?.init?.headers as Record<string, string> | undefined
    expect(headers?.['Cache-Control']).toBeUndefined()
    expect(req?.init?.cache).toBeUndefined()
  })

  it('asks every cache in the chain to revalidate when refreshing', async () => {
    const [req] = await captureRequests((c) => c.list('users', { page: 2 }, { refresh: true }))
    // Same URL — the refresh travels as a header so the server-side cache
    // key stays stable and the fresh body replaces the stale entry.
    expect(req?.url).toBe('https://example.test/admin/api/resources/users/actions/list?page=2')
    const headers = req?.init?.headers as Record<string, string> | undefined
    expect(headers?.['Cache-Control']).toBe('no-cache')
    expect(req?.init?.cache).toBe('no-store')
  })

  it('refreshes a single record past browser and server caches without changing its URL', async () => {
    const requests = await captureRequests(async (client) => {
      await client.show('users', 'user/42')
      await client.show('users', 'user/42', { refresh: true })
    })
    expect(requests[0]?.url).toBe(requests[1]?.url)
    expect(requests[1]?.url).toBe(
      'https://example.test/admin/api/resources/users/records/user%2F42/actions/show',
    )
    expect(requests[0]?.init?.cache).toBeUndefined()
    expect(requests[1]?.init?.cache).toBe('no-store')
    expect((requests[1]?.init?.headers as Record<string, string>)['Cache-Control']).toBe('no-cache')
  })
})

describe('AdminClient cache diagnostics', () => {
  it('reads and resets replica metrics', async () => {
    const requests = await captureRequests(async (client) => {
      await client.cacheStats()
      await client.resetCacheStats()
    })
    expect(requests[0]?.url).toBe('https://example.test/admin/api/cache/stats')
    expect(requests[0]?.init?.method).toBeUndefined()
    expect(requests[1]?.url).toBe('https://example.test/admin/api/cache/stats/reset')
    expect(requests[1]?.init?.method).toBe('POST')
  })

  it('posts the selected resource for invalidation', async () => {
    const [request] = await captureRequests((client) =>
      client.invalidateResourceCache('customer groups'),
    )
    expect(request?.url).toBe('https://example.test/admin/api/cache/invalidate')
    expect(request?.init?.method).toBe('POST')
    expect(JSON.parse(String(request?.init?.body))).toEqual({
      resourceId: 'customer groups',
    })
  })
})

describe('AdminClient.logout', () => {
  /** Builds a client whose sign-out answers with `body`, recording the
   *  request body and any navigation the client performs. */
  const logoutClient = (
    body: Record<string, unknown>,
  ): { client: AdminClient; navigated: string[]; sent: unknown[] } => {
    const navigated: string[] = []
    const sent: unknown[] = []
    const client = new AdminClient({
      baseUrl: 'https://example.test',
      navigate: (url) => {
        navigated.push(url)
      },
      fetchImpl: async (_input, init) => {
        sent.push(JSON.parse(String(init?.body)))
        return new Response(JSON.stringify(body), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      },
    })
    return { client, navigated, sent }
  }

  it('follows the provider end-session URL so the IdP session dies too', async () => {
    // Without this the next social-login click is a silent re-login: the
    // local cookie is gone but the IdP still has a session.
    const { client, navigated } = logoutClient({
      success: true,
      url: 'https://idp.test/logout?id_token_hint=abc',
      redirect: true,
    })
    await client.logout()
    expect(navigated).toEqual(['https://idp.test/logout?id_token_hint=abc'])
  })

  it('stays put for an email/password session', async () => {
    const { client, navigated, sent } = logoutClient({ success: true })
    await client.logout()
    expect(navigated).toEqual([])
    expect(sent).toEqual([{}])
  })

  it('honours a server that returns the URL without asking for a redirect', async () => {
    const { client, navigated } = logoutClient({
      success: true,
      url: 'https://idp.test/logout',
      redirect: false,
    })
    await client.logout()
    expect(navigated).toEqual([])
  })

  it('forwards an explicit callbackURL as post-logout redirect', async () => {
    const { client, sent } = logoutClient({ success: true })
    await client.logout({ callbackURL: 'https://app.test/admin' })
    expect(sent).toEqual([{ callbackURL: 'https://app.test/admin' }])
  })
})
