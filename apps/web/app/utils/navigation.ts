import type { Component } from 'vue'
import {
  BookOpen,
  Building,
  CalendarDays,
  ChartColumn,
  ClipboardList,
  FolderOpen,
  Inbox,
  LayoutDashboard,
  MapPin,
  ScrollText,
  Settings,
  ShieldCheck,
  Truck,
  Users,
  Wrench,
} from '@lucide/vue'

export interface NavItem {
  label: string
  to: string
  icon: Component
  /** Shown as a small count/flag when the API provides one. Never invented. */
  badge?: string | number
  disabled?: boolean
}

export interface NavGroup {
  label?: string
  items: NavItem[]
}

/**
 * The rail is a contents page, so it stays short: four groups, ten entries.
 * Knowledge, reports and audit sit together in Records; settings and help live in the user menu.
 */
export const consoleNav: NavGroup[] = [
  {
    items: [
      { label: 'Dashboard', to: '/app', icon: LayoutDashboard },
      { label: 'Inbox', to: '/app/inbox', icon: Inbox },
    ],
  },
  {
    label: 'Service',
    items: [
      { label: 'Work orders', to: '/app/work-orders', icon: Wrench },
      { label: 'Dispatch', to: '/app/dispatch', icon: CalendarDays },
    ],
  },
  {
    label: 'Resources',
    items: [
      { label: 'Technicians', to: '/app/technicians', icon: Users },
      { label: 'Inventory', to: '/app/inventory', icon: Truck },
      { label: 'Warranty', to: '/app/warranty', icon: ShieldCheck },
    ],
  },
  {
    label: 'Records',
    items: [
      { label: 'Reports', to: '/app/reports', icon: ChartColumn },
      { label: 'Audit', to: '/app/audit', icon: ScrollText },
      { label: 'Articles', to: '/app/knowledge', icon: BookOpen },
    ],
  },
]

/** Reached from the user menu rather than the rail. */
export const consoleAccountNav: NavItem[] = [
  { label: 'Settings', to: '/app/settings', icon: Settings },
  { label: 'Help', to: '/app/help', icon: Building },
]

export const portalNav: NavGroup[] = [
  {
    items: [
      { label: 'Overview', to: '/portal', icon: LayoutDashboard },
      { label: 'Products', to: '/portal/products', icon: ClipboardList },
      { label: 'Requests', to: '/portal/cases', icon: FolderOpen },
      { label: 'Visits', to: '/portal/appointments', icon: CalendarDays },
      { label: 'Reports', to: '/portal/reports', icon: ScrollText },
    ],
  },
]

export const techNav: NavGroup[] = [
  {
    items: [
      { label: 'Today', to: '/tech', icon: CalendarDays },
      { label: 'Jobs', to: '/tech/jobs', icon: Wrench },
      { label: 'Sync', to: '/tech/sync', icon: Truck },
      { label: 'Account', to: '/tech/account', icon: Building },
    ],
  },
]

export const publicNav: NavItem[] = [
  { label: 'Product', to: '/#product', icon: LayoutDashboard },
  { label: 'How it works', to: '/#how-it-works', icon: MapPin },
]
