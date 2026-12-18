// @modern-admin/react — React-side runtime: provider, hooks, property-type
// renderers, ComponentLoader, and a default <AdminApp> shell.

export {
  AdminClient,
  AdminApiError,
  type IAdminClient,
  type AdminClientOptions,
  type AdminAuthPaths,
  type AdminFetch,
  type AuthUiProps,
  type CacheStatsEntry,
  type CacheStatsResponse,
  type AiAssistantChatEnqueueResponse,
  type AiAssistantChatMessage,
  type AiAssistantChatResponse,
  type AiAssistantCitation,
  type AiAssistantSettings,
  type AiAssistantTask,
  type AiDashboardReview,
  type DashboardReviewAction,
  type CreateMediaGenerationTaskInput,
  type MediaGenerationSettings,
  type MediaGenerationTask,
  type ApiKeyRecord,
  type UploadedFileInfo,
  type MediaLibraryClient,
  type MediaLibraryTarget,
  type UploadProgress,
  type UploadFileOptions,
  type UploadFilesOptions,
  type UploadErrorCode,
  type UploadErrorMessages,
} from './client.js'
export { ComponentLoader, type ComponentEntry } from './component-loader.js'
export {
  registerSidebarItem,
  registerSettingsSection,
  registerPropertyExtension,
  registerExtensionRoute,
  getSidebarExtensions,
  getSettingsSectionExtensions,
  getPropertyExtension,
  getRouteExtension,
  _resetExtensionRegistry,
  type SidebarExtension,
  type SettingsExtension,
  type PropertyExtension,
  type RouteExtension,
} from './extension-registry.js'
export {
  ModernAdminProvider,
  useAdminClient,
  useAdminContext,
  type ModernAdminProviderProps,
} from './provider.js'
export {
  useAdminConfig,
  useFeatures,
  useResource,
  useResources,
  useRecords,
  useRefreshRecords,
  useRefreshRecord,
  useRecord,
  useCreateRecord,
  useUpdateRecord,
  useDeleteRecord,
  useBulkDeleteRecords,
  useInvokeResourceAction,
  useInvokeRecordAction,
  useInvokeBulkAction,
  useActionData,
  useSearchRecords,
  useCurrentUser,
  useLogin,
  useLogout,
  useCacheStats,
  useInvalidateResourceCache,
  useResetCacheStats,
  useAuthUiProps,
  useSocialLogin,
  invalidateResourceData,
  type CurrentUserResult,
  type LogoutVariables,
} from './hooks.js'
export {
  PropertyDisplay,
  PropertyEditor,
  isGroupPropertyEditor,
  type PropertyDisplayProps,
  type PropertyEditorProps,
} from './property-renderer.js'
export { RecordFormField, type RecordFormFieldProps } from './components/record-form-field.js'
export {
  ReferenceLink,
  ReferenceLinkList,
  ReferenceCombobox,
  ReferenceMultiCombobox,
} from './reference.js'
export {
  I18nProvider,
  useI18n,
  type I18nProviderProps,
  type MetadataKeyValueFieldTranslations,
  type MetadataPropertyTranslations,
  type MetadataActionTranslations,
  type MetadataResourceTranslations,
  type MetadataLocaleTranslations,
  type MetadataTranslations,
} from './i18n.js'
export { useDocumentTitle } from './use-document-title.js'
export { useHotkey, type HotkeyOptions } from './use-hotkey.js'
export {
  HotkeyRegistryProvider,
  useRegisteredHotkeys,
  type HotkeyDescriptor,
} from './hotkey-registry.js'
export { HotkeyHelpButton } from './hotkey-help.js'
export { ThemeToggle, LanguageSwitcher } from './header-controls.js'
export { NotifyToaster, useNotify, type NotifyMessage } from './notify.js'
export {
  DialogsProvider,
  useDialogs,
  type DialogsApi,
  type ConfirmOptions,
  type AlertOptions,
  type OpenOptions,
  type DialogsProviderProps,
} from './dialogs.js'
export { confirmGuard } from './action-guard.js'
export { showActionNotice } from './action-notice.js'
export {
  hasActionComponent,
  useActionLauncher,
  type OpenActionComponent,
} from './action-launcher.js'
export {
  ActionMenu,
  ActionMenuItems,
  MoreActionsMenu,
  getActionLabel,
  isActionAllowedForRecord,
  isActionAllowedForResource,
  isRecordActionAllowed,
  visibleRecordActions,
  type ActionMenuProps,
} from './action-menu.js'
export {
  ActionComponentHost,
  type ActionComponentHostProps,
} from './components/action-component-host.js'
export {
  MediaGenerationAction,
  MediaGenerationForm,
  type MediaGenerationFormProps,
} from './components/media-generation-form.js'
export {
  buildValidationSchema,
  buildPropertySchema,
  defaultValueFor,
  type FormValuesGetter,
  type Translator,
} from './validation.js'
export { evaluateShowWhen } from './show-when.js'
export {
  Link,
  useRoute,
  useNavigate,
  useOpenInNewTab,
  buildHref,
  parseLocation,
  type Route,
  type ListQueryState,
  type ShowQueryState,
  type LinkProps,
} from './router.js'
export { AdminApp, type AdminAppProps } from './admin-app.js'
export { LoginPage, type LoginPageProps } from './pages/login-page.js'
export {
  useRealtimeInvalidation,
  applyDeletionLocally,
  type RealtimeSubscriber,
  type RealtimeWireEvent,
} from './realtime.js'
export { createSocketRealtimeSubscriber, type SocketRealtimeOptions } from './realtime-socket.js'
export { ResourceActionPage, type ResourceActionPageProps } from './pages/action-page.js'
export { ResourceListPage } from './pages/list-page.js'
export { ResourceShowPage } from './pages/show-page.js'
export { ResourceEditPage } from './pages/edit-page.js'
export {
  ResourceWizardCreatePage,
  type ResourceWizardCreatePageProps,
} from './pages/wizard-create-page.js'
export {
  WizardForm,
  type WizardStep,
  type WizardFormLabels,
  type WizardFormProps,
} from './components/wizard-form.js'
export { HomePage } from './pages/home-page.js'
export { CachePage } from './pages/cache-page.js'
export { ExportDialog, type ExportDialogProps } from './pages/export-dialog.js'
export {
  PageBreadcrumbs,
  homeCrumb,
  type BreadcrumbItemSpec,
  type PageBreadcrumbsProps,
} from './breadcrumbs.js'
export {
  fetchAllRecords,
  recordsToCsv,
  recordsToJson,
  csvEscape,
  downloadText,
  exportFilename,
  type ExportFormat,
  type FetchAllOptions,
  type SerializeOptions,
} from './export.js'
export type {
  AdminBrand,
  AdminConfig,
  AdminFeatures,
  ActionComponentProps,
  ActionDescriptor,
  ActionGroup,
  CurrentUser,
  CustomActionResponse,
  ListQuery,
  ListResponse,
  PropertyJSON,
  RecordJSON,
  RecordResponse,
  RelatedResource,
  ResourceJSON,
  ShowWhenSpec,
  View,
} from './types.js'
export { RelatedRecordsTabs } from './components/related-records-tabs.js'
export {
  ReferenceMultiTableDialog,
  type ReferenceMultiTableDialogProps,
} from './components/reference-multi-table-dialog.js'
export {
  LocalStorageDashboardStore,
  ServerDashboardStore,
  useDashboardCharts,
  resolveRange,
  emitDashboardReload,
  type UseDashboardChartsOptions,
  type UseDashboardChartsResult,
} from './use-dashboard-charts.js'
export { UiKitGallery } from './components/ui-kit-gallery.js'
