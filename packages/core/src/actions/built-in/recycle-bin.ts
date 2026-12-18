import { RecordNotFoundError } from '../../errors'
import { listAction } from './list.js'
import type { Action, ListActionResponse, RecordActionResponse } from '../action.js'

export const trashAction: Action<ListActionResponse> = {
  ...listAction,
  name: 'trash',
  component: null,
  custom: { labelKey: 'record:recycleBin' },
  isAccessible: ({ admin, resource, currentAdmin }) =>
    admin.canAccess(resource.decorate().id, 'list', currentAdmin),
  handler: (request, context) => listAction.handler({ ...request, listBatch: true }, context),
}

export const restoreAction: Action<RecordActionResponse> = {
  name: 'restore',
  actionType: 'record',
  component: null,
  custom: { labelKey: 'record:restore' },
  async isAccessible(context) {
    const { admin, resource, currentAdmin, record } = context
    if (!record?.get(resource.decorate().options.recycleBin!.field)) return false
    const id = resource.decorate().id
    return (
      (await admin.canAccess(id, 'trash', currentAdmin)) &&
      (await admin.canEditArchivedRecord(context))
    )
  },
  isVisible: ({ record, resource }) =>
    Boolean(record?.get(resource.decorate().options.recycleBin!.field)),
  async handler(request, { resource }) {
    const id = request.params.recordId
    if (!id) throw new RecordNotFoundError('', resource.id())
    if (request.method === 'get') {
      const row = await resource.findOne(id)
      if (!row) throw new RecordNotFoundError(id, resource.id())
      return { record: row.toJSON() }
    }
    const restored = await resource.restore!(id)
    return { record: resource.build(restored).toJSON() }
  },
}
