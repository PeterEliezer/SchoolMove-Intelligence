import {
  Bell,
  BusFront,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  FileText,
  Fingerprint,
  HeartHandshake,
  LayoutDashboard,
  Link2,
  MapPinned,
  Route,
  ShieldCheck,
  Users,
  UserRound,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  moduleKey: string
  end?: boolean
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

export interface MobileTab {
  to: string
  label: string
  icon: LucideIcon
  moduleKey: string
  end?: boolean
}

export const adminNavGroups: NavGroup[] = [
  {
    label: 'OPERATIONS',
    items: [
      { to: '/admin', label: 'Overview', icon: LayoutDashboard, moduleKey: 'ui', end: true },
      { to: '/admin/students', label: 'Students', icon: Users, moduleKey: 'students' },
      { to: '/admin/guardians', label: 'Guardians', icon: UserRound, moduleKey: 'guardians' },
      { to: '/admin/fingerprint', label: 'Fingerprint', icon: Fingerprint, moduleKey: 'fingerprint' },
      { to: '/admin/fleet', label: 'Fleet', icon: BusFront, moduleKey: 'fleet' },
      { to: '/admin/drivers', label: 'Drivers', icon: HeartHandshake, moduleKey: 'drivers' },
      { to: '/admin/routes', label: 'Routes', icon: Route, moduleKey: 'routes' },
      { to: '/admin/assignments', label: 'Assignments', icon: Link2, moduleKey: 'assignments' },
      { to: '/admin/trips', label: 'Trips', icon: CalendarDays, moduleKey: 'trips' },
      { to: '/admin/boarding', label: 'Boarding', icon: ClipboardCheck, moduleKey: 'boarding' },
    ],
  },
  {
    label: 'MONITORING',
    items: [
      { to: '/admin/live-map', label: 'Live fleet map', icon: MapPinned, moduleKey: 'gps' },
      { to: '/admin/safety', label: 'Safety center', icon: ShieldCheck, moduleKey: 'safety' },
      { to: '/admin/notifications', label: 'Notifications', icon: Bell, moduleKey: 'notifications' },
    ],
  },
  {
    label: 'SYSTEM',
    items: [
      { to: '/admin/reports', label: 'Reports', icon: FileText, moduleKey: 'reports' },
    ],
  },
]

export const adminNavItems: NavItem[] = adminNavGroups.flatMap((group) => group.items)

export const driverTabs: MobileTab[] = [
  { to: '/driver', label: 'Home', icon: LayoutDashboard, moduleKey: 'driver', end: true },
  { to: '/driver/trip', label: 'Trip', icon: ClipboardList, moduleKey: 'trips' },
  { to: '/driver/passengers', label: 'Passengers', icon: Users, moduleKey: 'boarding' },
  { to: '/driver/incidents', label: 'Incidents', icon: ShieldCheck, moduleKey: 'safety' },
  { to: '/driver/history', label: 'History', icon: FileText, moduleKey: 'reports' },
]

export const parentTabs: MobileTab[] = [
  { to: '/parent', label: 'Home', icon: LayoutDashboard, moduleKey: 'parent', end: true },
  { to: '/parent/children', label: 'Children', icon: Users, moduleKey: 'students' },
  { to: '/parent/map', label: 'Bus map', icon: MapPinned, moduleKey: 'gps' },
  { to: '/parent/notifications', label: 'Alerts', icon: Bell, moduleKey: 'notifications' },
  { to: '/parent/history', label: 'History', icon: FileText, moduleKey: 'reports' },
]
