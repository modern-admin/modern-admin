import { afterEach, describe, expect, test } from 'bun:test'
import {
  BaseRecord,
  MemoryConfigStore,
  ModernAdmin,
  ValidationError,
  uuidv7,
  type ActionContext,
  type Before,
} from '@modern-admin/core'
import { SharedPendingUploads, configurePendingUploads } from '../src/shared-pending-uploads.js'
import { UploadProviderRegistry } from '../src/registry.js'
import { uploadFeature } from '../src/upload-feature.js'

afterEach(() => UploadProviderRegistry.clear())

describe('shared pending uploads', () => {
  test('a second replica can protect a file before save and before a restarted sweeper runs', async () => {
    const store = new MemoryConfigStore()
    const removed: string[] = []
    const key = uuidv7()
    UploadProviderRegistry.register('photos', {
      provider: {
        upload: async () => key,
        delete: async (name) => {
          removed.push(name)
        },
        getUrl: (name) => name,
      },
    })
    await new SharedPendingUploads(store).track(key, 'photos', 0)
    await expect(new SharedPendingUploads(store).protect(key, 'photos')).resolves.toBe(true)
    await expect(new SharedPendingUploads(store).sweep()).resolves.toBe(0)
    expect(removed).toEqual([])
  })

  test('sweeps only active uploads and still rejects late submissions for removed files', async () => {
    const store = new MemoryConfigStore()
    const pending = new SharedPendingUploads(store)
    const confirmedKey = uuidv7()
    const removedKey = uuidv7()
    UploadProviderRegistry.register('photos', {
      provider: { upload: async () => removedKey, delete: async () => {}, getUrl: (key) => key },
    })
    await pending.track(confirmedKey, 'photos', 0)
    await pending.track(removedKey, 'photos', 0)
    expect(await pending.protect(confirmedKey, 'photos')).toBe(true)
    expect(await pending.sweep()).toBe(1)
    const replica = new SharedPendingUploads(store)
    expect(await Promise.all([pending.sweep(), replica.sweep()])).toEqual([0, 0])
    expect(await store.list('resource', 'modern-admin:pending-uploads')).toEqual([])
    expect(await pending.protect(confirmedKey, 'photos')).toBe(true)
    expect(await pending.protect(removedKey, 'photos')).toBe(false)
    await expect(pending.track(removedKey, 'photos', 0)).rejects.toThrow('must be unique')
  })

  test('the create hook protects every submitted key in a multi-file field', async () => {
    const store = new MemoryConfigStore()
    const admin = new ModernAdmin()
    configurePendingUploads(admin, store)
    const pending = new SharedPendingUploads(store)
    const keys = [uuidv7(), uuidv7()]
    const removed: string[] = []
    const feature = uploadFeature({
      properties: {
        photos: {
          isArray: true,
          provider: {
            upload: async () => uuidv7(),
            delete: async (key) => {
              removed.push(key)
            },
            getUrl: (key) => key,
          },
        },
      },
    })({})
    const providerId = feature.properties!.photos!.custom!.uploadProviderId as string
    for (const key of keys) await pending.track(key, providerId, 0)
    const context = {
      admin,
      resource: { build: (params: Record<string, unknown>) => new BaseRecord(params, {} as never) },
    } as ActionContext
    const [before] = feature.actions!.new!.before as Before[]
    const request = {
      method: 'post',
      params: { action: 'new', resourceId: 'listing' },
      payload: { photos: keys },
    } as const
    await before!(request, context)
    await context.beforeHandler![0]!(request)
    await expect(pending.sweep()).resolves.toBe(0)
    expect(removed).toEqual([])

    const expired = uuidv7()
    await pending.track(expired, providerId, 0)
    await expect(pending.sweep()).resolves.toBe(1)
    await expect(
      Promise.resolve(context.beforeHandler![0]!({ ...request, payload: { photos: [expired] } })),
    ).rejects.toThrow(ValidationError)
  })

  test('cleanup excludes concurrent saves and retries provider failures', async () => {
    const store = new MemoryConfigStore()
    const uploader = new SharedPendingUploads(store)
    const sweeper = new SharedPendingUploads(store)
    const key = uuidv7()
    let started!: () => void
    let finish!: () => void
    const deleting = new Promise<void>((resolve) => {
      started = resolve
    })
    const blocked = new Promise<void>((resolve) => {
      finish = resolve
    })
    let attempts = 0
    UploadProviderRegistry.register('photos', {
      provider: {
        upload: async () => key,
        delete: async () => {
          if (++attempts === 1) {
            started()
            await blocked
            throw new Error('Storage unavailable')
          }
        },
        getUrl: (name) => name,
      },
    })
    await uploader.track(key, 'photos', 0)
    const first = sweeper.sweep()
    await deleting
    await expect(uploader.protect(key, 'photos')).resolves.toBe(false)
    finish()
    await expect(first).resolves.toBe(0)
    await expect(sweeper.sweep(Date.now() + 10 * 60 * 1000)).resolves.toBe(1)
    await expect(uploader.protect(key, 'photos')).resolves.toBe(false)
    expect(attempts).toBe(2)
  })
})
