export const defaultTableDisplay = {
  striped: false,
  hover: true,
  rowLines: true,
  verticalLines: false,
  wrap: false,
  sticky: true,
  resizable: true
}

export const tableDisplayGroups = [
  {
    title: ['行与单元格', 'Rows and cells'],
    options: [
      {
        key: 'striped',
        label: ['斑马纹', 'Striped rows'],
        description: ['隔行使用不同底色，方便横向阅读。', 'Alternate row backgrounds to make rows easier to follow.']
      },
      {
        key: 'hover',
        label: ['行悬停高亮', 'Highlight on hover'],
        description: ['指针经过时，突出显示所在的数据行。', 'Highlight the row under the pointer.']
      },
      {
        key: 'rowLines',
        label: ['行分隔线', 'Row separators'],
        description: ['在相邻数据行之间显示横线。', 'Show horizontal lines between data rows.']
      },
      {
        key: 'verticalLines',
        label: ['列分隔线', 'Column separators'],
        description: ['在相邻列之间显示竖线。', 'Show vertical lines between columns.']
      },
      {
        key: 'wrap',
        label: ['单元格自动换行', 'Wrap cell text'],
        description: ['内容超出列宽时换行显示。', 'Wrap content that exceeds the column width.']
      }
    ]
  },
  {
    title: ['滚动与调整', 'Scrolling and resizing'],
    options: [
      {
        key: 'sticky',
        label: ['固定表头', 'Sticky header'],
        description: ['纵向滚动时，让列标题保持可见。', 'Keep column headers visible while scrolling vertically.']
      },
      {
        key: 'resizable',
        label: ['拖拽调整列宽', 'Resizable columns'],
        description: ['拖动列标题右侧的边缘来调整宽度。', 'Drag the right edge of a column header to change its width.']
      }
    ]
  }
] as const
