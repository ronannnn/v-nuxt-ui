export enum StorageKey {
  APP = 'app',
  ACCESS_TOKEN = 'ac_t',
  REFRESH_TOKEN = 'rf_t',
  LOGIN_TYPE = 'login_type',
  FLOW_EDGE_STYLES = 'flow_edge_styles',
  FLOW_NODE_STYLES = 'flow_node_styles',
  FLOW_COLOR_MODE = 'flow_color_mode'

}

export type Column = {
  accessorKey: string
  checked?: boolean
  width?: string | number
  fixed: 'left' | 'right' | 'unfixed'
  preferred?: boolean
}

export type TableSettings<T> = {
  columns?: Column[]
  pageSize?: number
  whereQuery?: import('./query').WhereQuery<T>
  whereQueryOpen?: boolean
  orderQueryOpen?: boolean
  orderQuery?: import('./query').OrderQuery<T>
}
