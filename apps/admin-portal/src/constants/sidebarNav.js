import {
  LayoutDashboard,
  Bell,
  Rocket,
  CalendarDays,
  Users2,
  Image as ImageIcon,
  HelpCircle,
  GraduationCap,
  ClipboardCheck,
  History,
  Shield,
  User,
  Sliders,
  Mic,
  Inbox,
} from '@/components/icons';
import { PERMISSIONS } from './rbac';

export const SIDEBAR_NAV_GROUPS = [
  {
    title: 'Overview',
    items: [
      {
        label: 'Dashboard',
        href: '/dashboard',
        icon: LayoutDashboard,
        badge: null,
      },
    ],
  },
  {
    title: 'Main Website Management',
    items: [
      {
        label: 'Notices',
        href: '/main-website/notices',
        icon: Bell,
        permission: PERMISSIONS.MANAGE_NOTICES,
      },
      {
        label: 'Incubations',
        href: '/main-website/incubations',
        icon: Rocket,
        permission: PERMISSIONS.MANAGE_INCUBATIONS,
      },
      {
        label: 'Entrepreneur Talks',
        href: '/main-website/talks',
        icon: Mic,
        permission: PERMISSIONS.MANAGE_TALKS,
      },
      {
        label: 'Events',
        href: '/main-website/events',
        icon: CalendarDays,
        permission: PERMISSIONS.MANAGE_EVENTS,
      },
      {
        label: 'Gallery',
        href: '/main-website/gallery',
        icon: ImageIcon,
        permission: PERMISSIONS.MANAGE_GALLERY,
      },
      {
        label: 'FAQs',
        href: '/main-website/faqs',
        icon: HelpCircle,
        permission: PERMISSIONS.MANAGE_FAQS,
      },
      {
        label: 'Inquiries',
        href: '/main-website/queries',
        icon: Inbox,
        permission: PERMISSIONS.MANAGE_QUERIES,
      },
    ],
  },
  {
    title: 'Inductions',
    items: [
      {
        label: 'Candidates',
        href: '/induction/candidates',
        icon: GraduationCap,
        permission: PERMISSIONS.INDUCTION_VIEW,
      },
      {
        label: 'Evaluation',
        href: '/induction/evaluation',
        icon: ClipboardCheck,
        permission: PERMISSIONS.INDUCTION_EVALUATE,
      },
      {
        label: 'Induction Settings',
        href: '/induction/settings',
        icon: Sliders,
        permission: PERMISSIONS.INDUCTION_SETTINGS,
      },
    ],
  },
  {
    title: 'Team',
    items: [
      {
        label: 'Teams Management',
        href: '/team-management',
        icon: Shield,
        permission: PERMISSIONS.MANAGE_TEAMS,
        allowTeamAdmin: true,
      },
      {
        label: 'Role Management',
        href: '/role-management',
        icon: Shield,
        permission: 'role:read:any',
      },
    ],
  },
  {
    title: 'Administration',
    items: [
      {
        label: 'Users',
        href: '/users',
        icon: Users2,
        permission: PERMISSIONS.MANAGE_USERS,
      },
      {
        label: 'Activity Log',
        href: '/activity-log',
        icon: History,
      },
      {
        label: 'Profile',
        href: '/profile',
        icon: User,
      },
    ],
  },
];
