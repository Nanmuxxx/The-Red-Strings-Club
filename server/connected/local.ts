import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Database, Row, Statement } from './db'

export function localDatabase(
  file = ':memory:',
  migrationFile = fileURLToPath(
    new URL(
      '../../platform/connected/migrations/0001_club.sql',
      import.meta.url,
    ),
  ),
) {
  const sql = new DatabaseSync(file)
  sql.exec(
    'PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL',
  )
  sql.exec('BEGIN IMMEDIATE')
  try {
    const version = sql.prepare('PRAGMA user_version').get()!.user_version
    if (!version) {
      sql.exec(readFileSync(migrationFile, 'utf8'))
      sql.exec('PRAGMA user_version=1')
    } else if (version !== 1) throw Error('Unsupported club schema')
    sql.exec('COMMIT')
  } catch (error) {
    sql.exec('ROLLBACK')
    sql.close()
    throw error
  }

  class Local implements Statement {
    constructor(
      readonly text: string,
      readonly args: SQLInputValue[] = [],
    ) {}
    bind(...args: SQLInputValue[]) {
      return new Local(this.text, args)
    }
    execute() {
      return { results: sql.prepare(this.text).all(...this.args) as Row[] }
    }
    async all() {
      return this.execute()
    }
  }
  const db: Database = {
    prepare: (text) => new Local(text),
    async batch(statements) {
      sql.exec('BEGIN IMMEDIATE')
      try {
        const result = statements.map((stmt) => (stmt as Local).execute())
        sql.exec('COMMIT')
        return result
      } catch (error) {
        sql.exec('ROLLBACK')
        throw error
      }
    },
  }
  return { db, sql }
}
