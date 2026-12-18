import { posix } from 'node:path'
import {
  Filter,
  uuidv7,
  type CurrentAdmin,
  type IConfigStore,
  type ModernAdmin,
} from '@modern-admin/core'
import { z } from 'zod'
import { mimeMatches } from './mime.js'
import { UploadProviderRegistry, type RegisteredUploadConfig } from './registry.js'
import type { UploadedFile, UploadedFileInfo } from './types.js'

const directory = 'modern-admin-media'
const scope = 'resource'

// Include aliases that local filesystems resolve to the same reserved directory.
export function isMediaLibraryKey(key: string): boolean {
  const first = posix.normalize(key.replaceAll('\\', '/')).split('/')[0]
  return first?.replace(/[. ]+$/, '').toLowerCase() === directory
}

const assetZ = z.object({
  key: z.string(),
  name: z.string(),
  mimeType: z.string(),
  size: z.number().int().nonnegative(),
})
type MediaAsset = z.infer<typeof assetZ>
type LibraryProperty = RegisteredUploadConfig & { mediaLibrary: string }

export function readFileValue(params: unknown, path: string): unknown {
  if (params && typeof params === 'object' && Object.hasOwn(params, path)) {
    return (params as Record<string, unknown>)[path]
  }
  return path
    .split('.')
    .reduce<unknown>(
      (value, segment) =>
        value && typeof value === 'object' && Object.hasOwn(value, segment)
          ? (value as Record<string, unknown>)[segment]
          : undefined,
      params,
    )
}

const scopeId = (library: string) => `modern-admin:media-library:${library}`
const extensions = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/gif', 'gif'],
  ['image/webp', 'webp'],
  ['image/avif', 'avif'],
  ['video/mp4', 'mp4'],
  ['video/webm', 'webm'],
  ['audio/mpeg', 'mp3'],
  ['audio/wav', 'wav'],
])

export function fitsMediaField(asset: MediaAsset, config: RegisteredUploadConfig): boolean {
  return (
    mimeMatches(asset.mimeType, config.mimeTypes) &&
    (config.maxSize === undefined || asset.size <= config.maxSize)
  )
}

class MediaLibrary {
  constructor(private readonly store: IConfigStore) {}

  async find(library: string, key: string): Promise<MediaAsset | undefined> {
    const raw = await this.store.get(scope, scopeId(library), key)
    if (raw !== undefined) return assetZ.parse(raw)
  }

  async list(config: LibraryProperty, search: string, before?: string) {
    const needle = search.toLowerCase()
    const matching = (await this.store.list(scope, scopeId(config.mediaLibrary)))
      .map(({ value }) => assetZ.parse(value))
      .filter(
        (asset) =>
          (!before || asset.key < before) &&
          asset.name.toLowerCase().includes(needle) &&
          fitsMediaField(asset, config),
      )
      .sort((left, right) => (left.key < right.key ? 1 : -1))
      .slice(0, 25)
    const files = await Promise.all(
      matching.slice(0, 24).map(async (asset) => ({
        ...asset,
        url: await config.provider.getUrl(asset.key),
      })),
    )
    return { files, next: matching.length > 24 ? files.at(-1)?.key : undefined }
  }

  async upload(config: LibraryProperty, file: UploadedFile): Promise<UploadedFileInfo> {
    // Choose a safe suffix from the media type. Local static serving infers
    // Content-Type from this suffix, so the original name is metadata only.
    const extension = extensions.get(file.mimeType)
    const key = `${directory}/${uuidv7()}.${extension ?? 'bin'}`
    const storedKey = await config.provider.upload(
      { ...file, mimeType: extension ? file.mimeType : 'application/octet-stream' },
      key,
    )
    if (storedKey !== key) throw new Error('Media library providers must honor the supplied key')

    const asset = { key, name: file.originalName, mimeType: file.mimeType, size: file.size }
    // Publish only after storage succeeds. A store timeout may leave a
    // committed entry, so never compensate by removing the uploaded bytes.
    await this.store.set(scope, scopeId(config.mediaLibrary), key, asset)
    return { ...asset, url: await config.provider.getUrl(key) }
  }
}

const catalogs = new WeakMap<ModernAdmin, MediaLibrary>()

export function configureMediaLibrary(admin: ModernAdmin, store: IConfigStore): void {
  admin.validateRegisteredResources((resources) => {
    const providers = new Map<string, RegisteredUploadConfig['provider']>()
    for (const resource of resources) {
      for (const property of resource.decorate().properties) {
        const id = property.custom().uploadProviderId
        const config = typeof id === 'string' ? UploadProviderRegistry.get(id) : undefined
        if (!config?.mediaLibrary) continue
        const previous = providers.get(config.mediaLibrary)
        if (previous && previous !== config.provider) {
          throw new Error(`Media library "${config.mediaLibrary}" must share one upload provider`)
        }
        providers.set(config.mediaLibrary, config.provider)
      }
    }
  })
  catalogs.set(admin, new MediaLibrary(store))
}

export function mediaLibrary(admin: ModernAdmin): MediaLibrary | undefined {
  return catalogs.get(admin)
}

/** Count visible field-to-file links in the source records, including direct writes. */
export async function countMediaReferences(
  admin: ModernAdmin,
  currentAdmin: CurrentAdmin,
  library: string,
  key: string,
  signal: AbortSignal,
): Promise<number> {
  let count = 0
  for (const resource of admin.resources) {
    const decorator = resource.decorate()
    const fields = decorator.properties.filter((property) => {
      const id = property.custom().uploadProviderId
      return (
        typeof id === 'string' &&
        UploadProviderRegistry.get(id)?.mediaLibrary === library &&
        property.isVisibleIn('show')
      )
    })
    if (!fields.length || !(await admin.canAccess(decorator.id, 'list', currentAdmin))) continue
    const id = resource
      .properties()
      .find((property) => property.isId())
      ?.name()
    const sort = id ? { sortBy: id, direction: 'asc' as const } : undefined
    for await (const record of resource.streamFind(new Filter({}, resource), { sort })) {
      signal.throwIfAborted()
      const params = record.get()
      const matches = fields.filter((field) => {
        const value = readFileValue(params, field.path())
        return Array.isArray(value) ? value.includes(key) : value === key
      })
      if (!matches.length || !(await admin.canAccess(decorator.id, 'show', currentAdmin, record))) {
        continue
      }
      for (const property of matches) {
        if (
          await property.isAccessible({ admin, resource, currentAdmin, cache: admin.cache, record })
        ) {
          count++
        }
      }
    }
  }
  return count
}
