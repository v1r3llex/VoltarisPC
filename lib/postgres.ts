import 'server-only'
import postgres from 'postgres'

let sql: ReturnType<typeof postgres> | undefined

export function getDatabase() {
  if (!sql) {
    const connectionString = process.env.POSTGRES_URL ?? process.env.POSTGRES_PRISMA_URL ?? process.env.POSTGRES_URL_NON_POOLING
    if (!connectionString) throw new Error('Database connection is not configured.')
    sql = postgres(connectionString, {
      max: 1,
      max_pipeline: 1,
      idle_timeout: 20,
      connect_timeout: 5,
      queue_timeout: 10,
      query_timeout: 15,
      prepare: false,
    })
  }
  return sql
}
