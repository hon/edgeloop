import * as ToggleGroupPrimitive from '@radix-ui/react-toggle-group'
import { cn } from '@hon/edgeloop/shared-ui'
import type { ComponentPropsWithoutRef, ElementRef } from 'react'

const ToggleGroup = ({ className, ...props }: ComponentPropsWithoutRef<typeof ToggleGroupPrimitive.Root>) => (
  <ToggleGroupPrimitive.Root className={cn('flex w-full', className)} {...props} />
)

const ToggleGroupItem = ({ className, children, ...props }: ComponentPropsWithoutRef<typeof ToggleGroupPrimitive.Item>) => (
  <ToggleGroupPrimitive.Item
    className={cn(
      'flex-1 items-center justify-center gap-2 px-2 py-1.5 text-sm font-medium',
      'border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]',
      'hover:bg-[var(--brand-soft)] hover:text-[var(--brand)]',
      'data-[state=on]:border-[oklch(0.55_0.20_280_/0.3)] data-[state=on]:bg-[oklch(0.55_0.20_280_/0.12)] data-[state=on]:text-[var(--brand)]',
      'outline-none transition-all cursor-pointer',
      'first:rounded-l last:rounded-r',
      className,
    )}
    {...props}
  >
    {children}
  </ToggleGroupPrimitive.Item>
)

export { ToggleGroup, ToggleGroupItem }
