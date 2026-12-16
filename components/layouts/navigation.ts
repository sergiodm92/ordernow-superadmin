import {
  Bell,
  CalendarCheck,
  Contact,
  CreditCard,
  Crown,
  FileCheck2,
  Gift,
  Home,
  Lock,
  MailOpen,
  MessagesSquare,
  Receipt,
  Settings,
  Store,
  UserCircle,
  UserPlus,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** The item carries a live counter (its component asks the backend); the sidebar draws it. */
  badge?: "support-chat" | "payment-claims" | "contact-messages" | "demo-bookings";
}

export interface NavSection {
  label: string;
  items: NavItem[];
}

/** The dashboard navigation, shared by the desktop sidebar and the mobile drawer. */
export const NAV_SECTIONS: NavSection[] = [
  {
    label: "Plataforma",
    items: [
      { label: "Inicio", href: "/dashboard", icon: Home },
      { label: "Usuarios", href: "/dashboard/users", icon: Users },
      { label: "Establecimientos", href: "/dashboard/establishments", icon: Store },
      { label: "Empleados", href: "/dashboard/employees", icon: UserPlus },
      { label: "Chat con restaurantes", href: "/dashboard/chat", icon: MessagesSquare, badge: "support-chat" },
      { label: "Mensajes de contacto", href: "/dashboard/contact-messages", icon: MailOpen, badge: "contact-messages" },
      { label: "Demos", href: "/dashboard/demos", icon: CalendarCheck, badge: "demo-bookings" },
      { label: "Datos de contacto", href: "/dashboard/contact", icon: Contact },
    ],
  },
  {
    label: "Accesos",
    items: [
      { label: "Roles", href: "/dashboard/roles", icon: UserCircle },
      { label: "Permisos", href: "/dashboard/permissions", icon: Lock },
    ],
  },
  {
    label: "Facturación",
    items: [
      { label: "Suscripciones", href: "/dashboard/subscribers", icon: Wallet },
      { label: "Planes", href: "/dashboard/plans", icon: Crown },
      { label: "Métodos de pago", href: "/dashboard/payment-methods", icon: CreditCard },
      { label: "Pagos", href: "/dashboard/payments", icon: Receipt },
      { label: "Comprobantes", href: "/dashboard/payment-claims", icon: FileCheck2, badge: "payment-claims" },
      { label: "Bonificaciones", href: "/dashboard/grants", icon: Gift },
    ],
  },
  {
    label: "Sistema",
    items: [
      { label: "Notificaciones", href: "/dashboard/notifications", icon: Bell },
      { label: "Configuración", href: "/dashboard/settings", icon: Settings },
    ],
  },
];

const HOME_HREF = "/dashboard";

/**
 * Nested routes keep their section active (`/dashboard/users/123` -> Usuarios). Home is matched
 * exactly: every dashboard route starts with it.
 */
export const isNavItemActive = (pathname: string | null, href: string): boolean => {
  if (!pathname) return false;
  if (href === HOME_HREF) return pathname === HOME_HREF;
  return pathname === href || pathname.startsWith(`${href}/`);
};
