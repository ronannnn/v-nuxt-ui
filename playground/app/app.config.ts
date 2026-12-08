export default defineAppConfig({
  theme: {
    radius: 0.25,
    blackAsPrimary: false
  },
  ui: {
    colors: {
      primary: 'sky',
      neutral: 'zinc'
    },
    modal: {
      slots: {
        footer: 'justify-end'
      }
    },
    collapsible: {
      slots: {
        content: 'data-[state=open]:animate-[collapsible-down_256ms_ease-in-out] data-[state=closed]:animate-[collapsible-up_256ms_ease-in-out]'
      }
    },
    button: {
      slots: {
        base: 'cursor-pointer'
      }
    },
    table: {
      slots: {
        base: 'border-separate border-spacing-0',
        thead: '[&>tr]:bg-transparent',
        tr: 'group transition-none',
        th: 'py-0 px-0 border-default [&:has([role=expand])]:pe-0',
        // tr group中只要有不为empty的td，就应用border-b
        td: 'py-2.5 border-default empty:p-0 [&:has([role=expand-col])]:pe-0 transition-colors group-hover:bg-muted'
      },
      variants: {
        pinned: {
          true: {
            th: 'bg-default',
            td: 'bg-default group-hover:bg-muted data-[selected=true]:bg-muted'
          }
        }
      }
    },
    select: {
      slots: {
        content: 'min-w-fit',
        item: 'items-center'
      }
    },
    selectMenu: {
      slots: {
        trailingIcon: 'group-data-[state=open]:rotate-180 transition-transform duration-200'
      }
    },
    slideover: {
      variants: {
        side: {
          right: {
            content: 'w-fit'
          }
        }
      }
    },
    dashboardSidebar: {
      slots: {
        footer: 'h-(--ui-footer-height)'
      }
    },
    toaster: {
      slots: {
        viewport: 'sm:w-[360px]'
      }
    },
    toast: {
      slots: {
        root: 'relative group overflow-hidden bg-default/95 backdrop-blur-md shadow-lg dark:shadow-2xl rounded-xl ring-1 ring-default dark:ring-white/10 px-3.5 py-3 flex gap-2.5',
        wrapper: 'w-0 flex-1 flex flex-col gap-0.5',
        title: 'text-[13px] font-medium leading-5 text-highlighted',
        description: 'text-xs leading-4.5 text-muted',
        icon: 'shrink-0 size-4.5 mt-0.5',
        close: 'p-1 text-dimmed hover:text-highlighted opacity-70 transition-opacity group-hover:opacity-100'
      },
      variants: {
        color: {
          primary: {
            root: 'ring-primary/25 dark:ring-primary/30 outline-primary/25 focus-visible:outline-3 focus-visible:ring-primary',
            icon: 'text-primary'
          },
          secondary: {
            root: 'ring-secondary/25 dark:ring-secondary/30 outline-secondary/25 focus-visible:outline-3 focus-visible:ring-secondary',
            icon: 'text-secondary'
          },
          success: {
            root: 'ring-success/25 dark:ring-success/30 outline-success/25 focus-visible:outline-3 focus-visible:ring-success',
            icon: 'text-success'
          },
          info: {
            root: 'ring-info/25 dark:ring-info/30 outline-info/25 focus-visible:outline-3 focus-visible:ring-info',
            icon: 'text-info'
          },
          warning: {
            root: 'ring-warning/30 dark:ring-warning/35 outline-warning/25 focus-visible:outline-3 focus-visible:ring-warning',
            icon: 'text-warning'
          },
          error: {
            root: 'ring-error/30 dark:ring-error/35 outline-error/25 focus-visible:outline-3 focus-visible:ring-error',
            icon: 'text-error'
          },
          neutral: {
            root: 'ring-default dark:ring-white/10 outline-inverted/25 focus-visible:outline-3 focus-visible:ring-inverted',
            icon: 'text-highlighted'
          }
        }
      }
    }
  }
})
