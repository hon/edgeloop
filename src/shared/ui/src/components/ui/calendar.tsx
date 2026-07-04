import * as React from "react"
import type { ButtonHTMLAttributes } from "react"
import { DayPicker, getDefaultClassNames } from "react-day-picker"
import { zhCN } from "date-fns/locale"
import "react-day-picker/style.css"

import { cn } from "../../lib/utils"

export type CalendarProps = React.ComponentProps<typeof DayPicker>

const btnStyle: React.CSSProperties = {
  width: 28,
  height: 28,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'pointer',
  border: 'none',
  background: 'transparent',
  padding: 0,
}

const PrevButton = (props: ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button {...props} className={`${props.className || ''} group`} style={{ ...btnStyle, ...props.style }} />
)

const NextButton = (props: ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button {...props} className={`${props.className || ''} group`} style={{ ...btnStyle, ...props.style }} />
)

const chevronHoverStyle = {
  __html: `.rdp-button_previous .rdp-chevron,.rdp-button_next .rdp-chevron{fill:var(--color-muted-foreground)}
.rdp-button_previous:hover .rdp-chevron,.rdp-button_next:hover .rdp-chevron{fill:var(--rdp-accent-color)}
.rdp-selected{font-weight:400;font-size:0.875rem}
.rdp-today.rdp-selected{color:var(--color-accent-foreground)}
.rdp-day_button{border:1px solid transparent}
.rdp-day_button:hover{background:white;border:1px solid var(--color-accent);color:var(--color-accent-foreground)}
.rdp-day.rdp-selected{background:transparent;border-radius:0}
.rdp-day.rdp-selected .rdp-day_button{background:var(--color-primary);color:var(--color-primary-foreground);border:1px solid transparent}
.rdp-day.rdp-selected .rdp-day_button:hover{background:var(--color-primary);color:var(--color-primary-foreground);border:1px solid transparent}
.rdp-day.rdp-today{background:transparent;border-radius:0}
.rdp-day.rdp-today .rdp-day_button{background:var(--color-accent);color:var(--color-accent-foreground)}
.rdp-day.rdp-today.rdp-selected .rdp-day_button{background:var(--color-primary);color:var(--color-primary-foreground)}`
}

function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  ...props
}: CalendarProps) {
  const defaults = getDefaultClassNames()
  return (
    <>
    <style>{chevronHoverStyle.__html}</style>
    <DayPicker
      locale={zhCN}
      showOutsideDays={showOutsideDays}
      components={{ PreviousMonthButton: PrevButton, NextMonthButton: NextButton }}
      navLayout="around"
      style={{
        padding: '0.75rem',
        '--rdp-nav_button-width': '28px',
        '--rdp-nav_button-height': '28px',
        '--rdp-nav-height': '28px',
        '--rdp-selected-border': '0',
        '--rdp-today-color': 'var(--color-accent-foreground)',
        '--rdp-day_button-border-radius': '0.375rem',
        '--rdp-day-height': '32px',
        '--rdp-day-width': '32px',
        '--rdp-day_button-height': '32px',
        '--rdp-day_button-width': '32px',
      } as React.CSSProperties}
      className={cn("border border-[var(--border)] rounded-md", className)}
      classNames={{
        root: `${defaults.root} w-full bg-[var(--popover)]`,
        months: `${defaults.months} flex flex-col sm:flex-row gap-4`,
        month: `${defaults.month} flex flex-col gap-4`,
        month_caption: `${defaults.month_caption} flex justify-center items-center`,
        caption_label: `${defaults.caption_label} text-sm font-medium`,
        nav: `${defaults.nav}`,
        month_grid: `${defaults.month_grid} w-full border-collapse`,
        weekday: `${defaults.weekday} text-muted-foreground text-xs font-medium h-8 w-8`,
        day: `${defaults.day} h-8 w-8 text-center text-sm p-0 relative`,
        day_button: `${defaults.day_button} inline-flex items-center justify-center rounded-md h-8 w-8 text-sm transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2`,
        selected: `${defaults.selected} font-normal text-sm`,
        today: `${defaults.today}`,
        outside: `${defaults.outside} text-muted-foreground opacity-50`,
        disabled: `${defaults.disabled} text-muted-foreground opacity-50 pointer-events-none`,
        range_middle: `${defaults.range_middle} bg-accent text-accent-foreground rounded-none`,
        range_start: `${defaults.range_start} rounded-l-md`,
        range_end: `${defaults.range_end} rounded-r-md`,
        chevron: `${defaults.chevron} size-4 fill-muted-foreground group-hover:fill-[var(--rdp-accent-color)]`,
        ...classNames,
      }}
      {...props}
    />
    </>
  )
}

export { Calendar }
