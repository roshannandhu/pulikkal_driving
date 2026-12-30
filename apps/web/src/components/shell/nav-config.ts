import { type BranchRef, type Role } from '@pulikkal/shared';
import {
  Activity,
  Archive,
  ArrowLeft,
  Award,
  BarChart3,
  Building2,
  Car,
  ClipboardList,
  Clock,
  FileText,
  Fuel,
  IndianRupee,
  LayoutDashboard,
  type LucideIcon,
  MapPin,
  MessageCircle,
  MessagesSquare,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  UploadCloud,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { getBranchShortName } from '../../lib/branch-url';

export interface NavItem {
  id: string;
  label: string;
  path: string;
  icon: LucideIcon;
  /** True when navigating switches branch/owner context and must clear queryClient cache. */
  clearsCache?: boolean;
}

export interface NavSection {
  id: string;
  label?: string;
  items: NavItem[];
}

export interface BottomNavItem {
  id: string;
  label: string;
  path?: string;
  icon: LucideIcon;
  isMore?: boolean;
}

/**
 * Exact sidebar configuration from docs/09 §4.1.
 * Instructors see ONLY Home and Students (D-136: the label was "My students") — zero money, WhatsApp, report, or settings items.
 * A Vehicle In-charge sees ONLY Vehicle log (D-109). Every role is named; any other gets nothing.
 */
export function getSidebarSections(args: {
  area: 'admin' | 'branch';
  role: Role;
  slug?: string;
  branches?: BranchRef[];
}): NavSection[] {
  const { area, role, slug, branches = [] } = args;

  if (area === 'admin') {
    if (role !== 'super_admin') return [];
    const ownerItems: NavItem[] = [
      { id: 'admin-overview', label: 'Overview', path: '/admin', icon: LayoutDashboard },
      { id: 'admin-branches', label: 'Branches', path: '/admin/branches', icon: Building2 },
      { id: 'admin-users', label: 'Users', path: '/admin/users', icon: UserCheck },
      {
        id: 'admin-whatsapp',
        label: 'WhatsApp numbers',
        path: '/admin/whatsapp',
        icon: Smartphone,
      },
      { id: 'admin-audit', label: 'Activity log', path: '/admin/audit', icon: Activity },
    ];
    const branchItems: NavItem[] = branches.map((b) => ({
      id: `branch-${b.slug}`,
      label: getBranchShortName(b),
      path: `/b/${b.slug}`,
      icon: MapPin,
      clearsCache: true,
    }));

    const sections: NavSection[] = [{ id: 'owner', label: 'Owner', items: ownerItems }];
    if (branchItems.length > 0) {
      sections.push({ id: 'branches', label: 'Branches', items: branchItems });
    }
    return sections;
  }

  // Branch area
  const base = `/b/${slug ?? ''}`;

  if (role === 'instructor') {
    return [
      {
        id: 'instructor',
        items: [
          { id: 'home', label: 'Home', path: base, icon: LayoutDashboard },
          { id: 'my-students', label: 'Students', path: `${base}/my-students`, icon: Car },
        ],
      },
    ];
  }

  if (role === 'vehicle_incharge') {
    return [
      {
        id: 'vehicle-incharge',
        items: [{ id: 'vehicle-log', label: 'Vehicle log', path: base, icon: Fuel }],
      },
    ];
  }

  // SA and ST inside a branch
  if (role !== 'super_admin' && role !== 'staff') return [];

  const whatsappItems: NavItem[] = [
    { id: 'wa-log', label: 'Messages', path: `${base}/whatsapp`, icon: MessageCircle },
    { id: 'wa-templates', label: 'Templates', path: `${base}/whatsapp/templates`, icon: FileText },
  ];
  if (role === 'super_admin') {
    whatsappItems.push({
      id: 'wa-settings',
      label: 'Automation settings',
      path: `${base}/whatsapp/settings`,
      icon: SlidersHorizontal,
    });
  }

  const insightsItems: NavItem[] = [
    { id: 'reports', label: 'Reports', path: `${base}/reports`, icon: BarChart3 },
  ];
  if (role === 'super_admin') {
    insightsItems.push({
      id: 'audit',
      label: 'Activity log',
      path: `${base}/audit`,
      icon: Activity,
    });
  }

  const bottomItems: NavItem[] = [
    { id: 'settings', label: 'Settings', path: `${base}/settings`, icon: Settings },
  ];
  if (role === 'super_admin') {
    bottomItems.push({
      id: 'owner-view',
      label: 'Owner view',
      path: '/admin',
      icon: ArrowLeft,
      clearsCache: true,
    });
  }

  return [
    {
      id: 'overview',
      label: 'Overview',
      items: [{ id: 'dashboard', label: 'Dashboard', path: base, icon: LayoutDashboard }],
    },
    {
      id: 'students',
      label: 'Students',
      items: [
        { id: 'students', label: 'Students', path: `${base}/students`, icon: Users },
        {
          id: 'past-students',
          label: 'Past students',
          path: `${base}/past-students`,
          icon: Archive,
        },
        { id: 'import', label: 'Import', path: `${base}/students/import`, icon: UploadCloud },
        { id: 'groups', label: 'Groups', path: `${base}/groups`, icon: MessagesSquare },
        {
          id: 'safety',
          label: 'Road Safety Class',
          path: `${base}/safety-classes`,
          icon: ShieldCheck,
        },
      ],
    },
    {
      id: 'money',
      label: 'Money',
      items: [
        { id: 'payments', label: 'Payments', path: `${base}/payments`, icon: IndianRupee },
        { id: 'dues', label: 'Dues', path: `${base}/dues`, icon: Clock },
        { id: 'money', label: 'Expenses and income', path: `${base}/money`, icon: Wallet },
        { id: 'paperwork', label: 'Paperwork', path: `${base}/paperwork`, icon: ClipboardList },
        { id: 'staff', label: 'Staff and salary', path: `${base}/staff`, icon: Award },
      ],
    },
    {
      id: 'whatsapp',
      label: 'WhatsApp',
      items: whatsappItems,
    },
    {
      id: 'insights',
      label: 'Insights',
      items: insightsItems,
    },
    {
      id: 'bottom',
      items: bottomItems,
    },
  ];
}

/**
 * Exact bottom navigation items from docs/09 §4.2.
 */
export function getBottomNavItems(args: {
  area: 'admin' | 'branch';
  role: Role;
  slug?: string;
}): BottomNavItem[] {
  const { area, role, slug } = args;

  if (area === 'admin') {
    if (role !== 'super_admin') return [];
    return [
      { id: 'admin-overview', label: 'Overview', path: '/admin', icon: LayoutDashboard },
      { id: 'admin-users', label: 'Users', path: '/admin/users', icon: UserCheck },
      { id: 'admin-whatsapp', label: 'WhatsApp', path: '/admin/whatsapp', icon: Smartphone },
      { id: 'more', label: 'More', icon: Users, isMore: true },
    ];
  }

  const base = `/b/${slug ?? ''}`;

  if (role === 'instructor') {
    return [
      { id: 'home', label: 'Home', path: base, icon: LayoutDashboard },
      { id: 'my-students', label: 'Students', path: `${base}/my-students`, icon: Car },
      { id: 'more', label: 'More', icon: Users, isMore: true },
    ];
  }

  if (role === 'vehicle_incharge') {
    return [
      { id: 'vehicle-log', label: 'Vehicle log', path: base, icon: Fuel },
      { id: 'more', label: 'More', icon: Users, isMore: true },
    ];
  }

  if (role !== 'super_admin' && role !== 'staff') return [];

  return [
    { id: 'home', label: 'Home', path: base, icon: LayoutDashboard },
    { id: 'students', label: 'Students', path: `${base}/students`, icon: Users },
    { id: 'payments', label: 'Payments', path: `${base}/payments`, icon: IndianRupee },
    { id: 'money', label: 'Money', path: `${base}/money`, icon: Wallet },
    { id: 'more', label: 'More', icon: Users, isMore: true },
  ];
}

/**
 * Active-item check: exact match for /admin and /b/:slug;
 * longest matching prefix for nested routes so /students/import highlights Import, not Students.
 */
export function isNavItemActive(pathname: string, itemPath: string, allPaths: string[]): boolean {
  const cleanPath =
    pathname.endsWith('/') && pathname.length > 1 ? pathname.slice(0, -1) : pathname;
  const cleanItem =
    itemPath.endsWith('/') && itemPath.length > 1 ? itemPath.slice(0, -1) : itemPath;

  const isRootItem = cleanItem === '/admin' || /^\/b\/[^/]+$/.test(cleanItem);
  if (isRootItem) {
    return cleanPath === cleanItem;
  }

  const matches = cleanPath === cleanItem || cleanPath.startsWith(`${cleanItem}/`);
  if (!matches) return false;

  // Ensure no longer registered nav item also matches this path
  for (const other of allPaths) {
    const cleanOther = other.endsWith('/') && other.length > 1 ? other.slice(0, -1) : other;
    if (
      cleanOther.length > cleanItem.length &&
      (cleanPath === cleanOther || cleanPath.startsWith(`${cleanOther}/`))
    ) {
      return false;
    }
  }
  return true;
}
