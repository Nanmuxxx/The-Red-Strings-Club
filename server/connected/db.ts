// Narrow, structurally compatible D1 API. All dynamic data is bound.
export type Cell = string | number | null
export type Row = Record<string, Cell>
export interface Statement {
  bind(...args: Cell[]): Statement
  all(): Promise<{ results: Row[] }>
}
export interface Database {
  prepare(sql: string): Statement
  batch(stmts: Statement[]): Promise<{ results: Row[] }[]>
}
export function query(db: Database, sql: string, ...args: Cell[]) {
  const stmt = db.prepare(sql)
  return args.length ? stmt.bind(...args) : stmt
}
export async function first(db: Database, sql: string, ...args: Cell[]) {
  return (await query(db, sql, ...args).all()).results[0]
}
