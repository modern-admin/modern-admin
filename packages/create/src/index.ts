// Programmatic entry for @modern-admin/create. The CLI lives in src/cli.ts.

export {
  scaffold,
  renderTemplate,
  readOwnVersion,
  frameworkVersionVariables,
  validateProjectName,
  type ScaffoldOptions,
} from './scaffold.js'
export {
  generate,
  parsePrismaModels,
  listPrismaModels,
  appendPrismaModels,
  type GenerateOptions,
  type GenerateResult,
  type Orm,
} from './generate.js'
export {
  setupUi,
  patchStaticUiModule,
  type SetupUiOptions,
  type SetupUiResult,
} from './setup-ui.js'

export { doctor, generateCode, upgrade } from './project-tools.js'
