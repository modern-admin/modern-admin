import { expect, type APIRequestContext } from '@playwright/test'

export async function saveDashboard(
  request: APIRequestContext,
  url: string,
  options: { data: unknown },
) {
  const current = await request.get(url)
  expect(current.ok(), 'load current dashboard revision').toBe(true)
  const { revision } = await current.json()
  expect(typeof revision).toBe('string')
  return request.put(url, { ...options, headers: { 'If-Match': `"${revision}"` } })
}
