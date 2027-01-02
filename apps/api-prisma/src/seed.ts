import { closeDatabase } from './db.js'
import { seedDemo } from './seed-demo.js'
import { seedDemoDashboard } from './seed-demo-dashboard.js'

try {
  await seedDemo()
  await seedDemoDashboard()
  console.log('Demo records, probe samples and dashboard are ready.')
} finally {
  await closeDatabase()
}
