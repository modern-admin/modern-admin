import { useQuery } from '@tanstack/react-query'
import { useCurrentUser, useFeatures } from './hooks.js'
import { useAdminClient } from './provider.js'

export function useActivity(options?: { refreshOnMount?: boolean; liveJobs?: boolean }) {
  const { user, organizationId } = useCurrentUser()
  const { activity } = useFeatures()
  const client = useAdminClient()
  const supported = Boolean(activity && client.activity)
  const query = useQuery({
    queryKey: ['modern-admin', 'activity', user?.id, organizationId],
    queryFn: () => client.activity!(),
    enabled: supported && Boolean(user),
    refetchOnMount: options?.refreshOnMount ? 'always' : undefined,
    refetchInterval: (state) =>
      options?.liveJobs &&
      state.state.data?.jobs.some(
        (job) => job.status === 'queued' || job.status === 'running' || job.status === 'cancelling',
      )
        ? 2000
        : 30_000,
    staleTime: 5000,
    retry: false,
  })
  return { ...query, supported }
}
