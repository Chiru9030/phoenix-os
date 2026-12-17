import {
  BarChart3,
  CheckSquare,
  ListTodo,
  Settings,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { href: '/dashboard', label: 'Today', icon: CheckSquare },
  { href: '/tasks', label: 'Plan', icon: ListTodo },
  { href: '/character', label: 'Stats', icon: BarChart3 },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export const NAV: { group: string; items: NavItem[] }[] = [
  { group: 'Workspace', items: NAV_ITEMS },
];

export const MOBILE_TABS: NavItem[] = NAV_ITEMS;
