export enum StorageKey {
  APP = 'app',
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
