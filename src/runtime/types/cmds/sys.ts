import type { Pagination } from '../query'

export type RowRecordPayload = {
  tableName: string
  rowId: number
  pagination?: Pagination
}

export type IdPayload = {
  id: number
}

export type IdsPayload = {
  ids: number[]
}
