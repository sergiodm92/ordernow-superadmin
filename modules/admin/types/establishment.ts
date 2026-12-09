import { Schemas } from "@/types/api";

// Mirrors the backend's EstablishmentResponseDto / CreateEstablishmentDto / UpdateEstablishmentDto
// (GET/POST/PUT /establishments).
export type IEstablishment = Schemas["EstablishmentResponseDto"];
export type CreateEstablishmentDto = Schemas["CreateEstablishmentDto"];
export type UpdateEstablishmentDto = Schemas["UpdateEstablishmentDto"];

// GET /establishments/overview (PlatformEstablishmentOverviewDto): every establishment with its owner and usage counts.
export type EstablishmentOverview = Schemas["PlatformEstablishmentOverviewDto"];
export type EstablishmentOverviewOwner = Schemas["PlatformEstablishmentOverviewOwnerDto"];
export type EstablishmentCounts = Schemas["PlatformEstablishmentOverviewCountsDto"];

/**
 * What the owner's plan carries that `types/api.generated.ts` does not say yet (it predates the field): where a plan assigned
 * to the owner by hand stops entitling anything. See `UserSubscription.assignedPlanCoveredUntil`.
 */
interface AssignedPlanCoverage {
  assignedPlanCoveredUntil?: string | null;
}

// GET /establishments/overview?includeMembers=true: every item also carries the accounts of the establishment.
export type EstablishmentMemberPlan = Schemas["PlatformEstablishmentMemberPlanDto"] & AssignedPlanCoverage;
export type EstablishmentMember = Omit<Schemas["PlatformEstablishmentMemberDto"], "plan"> & { plan: EstablishmentMemberPlan | null };
export type EstablishmentMemberRole = Schemas["PlatformEstablishmentMemberRoleDto"];

/** An overview item as `includeMembers=true` returns it: `members` is always there (owner first, then staff by name). */
export type EstablishmentOverviewWithMembers = Omit<EstablishmentOverview, "members"> & {
  members: EstablishmentMember[];
};

// GET /establishments/{id}/platform-detail (PlatformEstablishmentDetailDto, super admin only): everything the
// detail page shows in one call. `establishment`, `owner` and `members` always come; every other block is
// null when its source failed, and `warnings` names it ("plan: unavailable").
export type EstablishmentPlatformDetail = Schemas["PlatformEstablishmentDetailDto"];
export type PlatformDetailEstablishment = Schemas["PlatformEstablishmentDetailEstablishmentDto"];
export type PlatformDetailOwner = Schemas["PlatformEstablishmentDetailOwnerDto"];
export type PlatformDetailOwnerRole = Schemas["PlatformEstablishmentDetailOwnerRoleDto"];
export type PlatformDetailCounts = Schemas["PlatformEstablishmentDetailCountsDto"];
export type PlatformDetailPlan = Schemas["PlatformEstablishmentDetailPlanDto"] & AssignedPlanCoverage;
export type PlatformDetailPlanUsage = Schemas["PlatformEstablishmentDetailPlanUsageDto"];
export type PlatformDetailPlanLimits = Schemas["PlatformEstablishmentDetailPlanLimitsDto"];
export type PlatformDetailSettings = Schemas["PlatformEstablishmentDetailSettingsDto"];
export type PlatformDetailGateway = Schemas["PlatformEstablishmentDetailGatewayDto"];
export type PlatformDetailPayments = Schemas["PlatformEstablishmentDetailPaymentsDto"];
export type PlatformDetailActivity = Schemas["PlatformEstablishmentDetailActivityDto"];

export interface IEstablishmentSettings {
  id: number;
  establishmentId: number;

  // Theme
  themeMode: string;
  primaryColor: string;
  accentColor: string;
  borderRadius: number;
  fontSize: string;

  // Layout
  sidebarCollapsed: boolean;
  compactMode: boolean;
  showBreadcrumbs: boolean;
  animationsEnabled: boolean;
  density: string;

  // Branding
  logoUrl: string | null;
  faviconUrl: string | null;
  brandName: string | null;
  tagline: string | null;
  brandPrimaryColor: string | null;
  brandSecondaryColor: string | null;

  // Localization
  language: string;
  timezone: string;
  dateFormat: string;
  timeFormat: string;
  currency: string;
  numberFormat: string;

  // Notifications - Email
  emailNewOrders: boolean;
  emailLowStock: boolean;
  emailDailyReports: boolean;
  emailPromotions: boolean;
  emailSystemUpdates: boolean;

  // Notifications - Push
  pushNewOrders: boolean;
  pushCustomerMessages: boolean;
  pushUrgentAlerts: boolean;
  pushReminders: boolean;

  // Notifications - Sound
  soundEnabled: boolean;
  soundVolume: number;
  soundNewOrder: boolean;
  soundAlert: boolean;

  // Notifications - Schedule
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;

  // Security - Sessions
  autoLogout: boolean;
  sessionTimeoutMinutes: number;
  maxSessions: number;

  // Security - Access
  ipWhitelistEnabled: boolean;
  allowedIPs: string | null;
  deviceTracking: boolean;
  locationTracking: boolean;

  // Security - Password Policy
  requireStrongPassword: boolean;
  passwordExpirationDays: number;
  preventPasswordReuse: boolean;
  passwordHistoryCount: number;
}

export interface IEstablishmentTable {
  id: number;
  number: string;
  capacity: number;
  type: TableType;
  state: TableState;
  positionX: number;
  positionY: number;
  establishmentId: number;
}

export enum TableType {
  STANDARD = "STANDARD",
  VIP = "VIP",
  OUTDOOR = "OUTDOOR",
  BAR = "BAR"
}

export enum TableState {
  AVAILABLE = "AVAILABLE",
  OCCUPIED = "OCCUPIED",
  RESERVED = "RESERVED",
  OUT_OF_SERVICE = "OUT_OF_SERVICE"
}