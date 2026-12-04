"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, Building2, Pencil, SearchX, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { InlineNotice } from "@/components/common/InlineNotice";
import { PageHeader } from "@/components/common/PageHeader";
import { getUserDisplayName } from "@/components/layouts/sidebarProfile";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/modules/auth/store/auth";
import { EstablishmentSubscriptionTab } from "@/modules/billing/components/EstablishmentSubscriptionTab";
import { useEstablishmentPlatformDetail } from "../../../hooks/useEstablishmentPlatformDetail";
import { useEstablishments } from "../../../hooks/useEstablishments";
import type { CreateEstablishmentDto, EstablishmentPlatformDetail, PlatformDetailEstablishment } from "../../../types/establishment";
import type { AdminUser } from "../../../types/user";
import { getApiErrorStatus } from "../../../utils/apiError";
import {
  DEFAULT_DETAIL_TAB,
  ESTABLISHMENTS_PATH,
  parseDetailTab,
  parseEstablishmentId,
  unavailableNotice,
  type DetailTab,
} from "../../../utils/establishmentDetail";
import { ChangeRoleDialog } from "../../users/ChangeRoleDialog";
import { EstablishmentDialog } from "../EstablishmentDialog";
import { DetailSkeleton } from "./DetailSkeleton";
import { DetailStats } from "./DetailStats";
import { MembersTab } from "./MembersTab";
import { OverviewTab } from "./OverviewTab";
import { SettingsPaymentsTab } from "./SettingsPaymentsTab";

const TAB_LABELS: Record<DetailTab, string> = {
  resumen: "Resumen",
  equipo: "Equipo",
  suscripcion: "Suscripción",
  configuracion: "Configuración y pagos",
};

// The look of the view switch of the Users page: a segmented control, the selected option a raised white chip.
const TABS_LIST_CLASS =
  "h-auto max-w-full justify-start gap-0.5 overflow-x-auto rounded-lg border border-zinc-200 bg-zinc-100 p-0.5 text-zinc-600 dark:border-zinc-700/50 dark:bg-zinc-900 dark:text-zinc-400";
const TAB_TRIGGER_CLASS =
  "rounded-md px-3 py-1.5 text-zinc-600 ring-offset-0 hover:text-zinc-900 focus-visible:ring-brand focus-visible:ring-offset-1 focus-visible:ring-offset-background data-[state=active]:bg-white data-[state=active]:text-brand-dark data-[state=active]:shadow-sm dark:text-zinc-400 dark:hover:text-white dark:data-[state=active]:bg-zinc-700 dark:data-[state=active]:text-brand-lighter";

const joinParts = (...parts: (string | null | undefined)[]) =>
  parts.filter((part): part is string => Boolean(part && part.trim())).join(" · ");

function BackLink({ className }: { className?: string }) {
  return (
    <Link
      href={ESTABLISHMENTS_PATH}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-sm text-sm font-medium text-zinc-600 transition-colors hover:text-brand-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand dark:text-zinc-400 dark:hover:text-brand-lighter",
        className
      )}
    >
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      Establecimientos
    </Link>
  );
}

function BackToListButton() {
  return (
    <Button asChild variant="outline">
      <Link href={ESTABLISHMENTS_PATH}>Volver a Establecimientos</Link>
    </Button>
  );
}

/** The id is not valid, or the backend says there is no such establishment (404, or 400 for an id it cannot read). */
function NotFoundState() {
  return (
    <div className="space-y-6">
      <BackLink />
      <EmptyState
        icon={SearchX}
        title="No encontramos este establecimiento"
        message="Puede que se haya eliminado o que el enlace no sea correcto."
        action={<BackToListButton />}
      />
    </div>
  );
}

const isNotFound = (error: unknown) => {
  const status = getApiErrorStatus(error);
  return status === 404 || status === 400;
};

/**
 * The page of ONE establishment: everything the platform knows about it, in three tabs (the selected one lives
 * in the URL, `?tab=equipo`). It owns the dialogs its header and member rows open (edit, delete, change a role).
 */
export function EstablishmentDetailScreen() {
  const params = useParams<{ id?: string | string[] }>();
  const id = parseEstablishmentId(params?.id);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const tabParam = searchParams?.get("tab") ?? null;
  const [tab, setTab] = useState<DetailTab>(() => parseDetailTab(tabParam));
  // Back and forward (or a link) change the query: the tab follows it.
  useEffect(() => setTab(parseDetailTab(tabParam)), [tabParam]);

  // While the establishment is being deleted its query stops: the refresh that follows the delete would ask
  // for a record that is gone and flash a "not found" under the dialog.
  const [isDeleting, setIsDeleting] = useState(false);
  const detailQuery = useEstablishmentPlatformDetail(id, { enabled: !isDeleting });
  const { updateEstablishment, deleteEstablishment } = useEstablishments();

  // What the open dialogs were opened with is kept while they fade out, so their text does not blank mid-animation.
  const [editTarget, setEditTarget] = useState<PlatformDetailEstablishment | undefined>();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [changingRole, setChangingRole] = useState<AdminUser | null>(null);
  const [changeRoleOpen, setChangeRoleOpen] = useState(false);

  // Nobody changes their own role: the backend answers 403, so the panel does not offer it.
  const currentUserId = useAuthStore((state) => state.user?.id);

  const selectTab = (value: string) => {
    const next = parseDetailTab(value);
    setTab(next);
    const query = new URLSearchParams(searchParams?.toString() ?? "");
    if (next === DEFAULT_DETAIL_TAB) query.delete("tab");
    else query.set("tab", next);
    const search = query.toString();
    router.replace(search ? `${pathname}?${search}` : pathname, { scroll: false });
  };

  if (id === null || (detailQuery.isError && isNotFound(detailQuery.error))) return <NotFoundState />;

  const detail: EstablishmentPlatformDetail | undefined = detailQuery.data;
  if (!detail) {
    if (detailQuery.isError) {
      return (
        <div className="space-y-6">
          <BackLink />
          <ErrorState message="No se pudo cargar el establecimiento." onRetry={() => detailQuery.refetch()} />
        </div>
      );
    }
    return <DetailSkeleton />;
  }

  const { establishment, owner, counts, members, plan, settings, payments, activity, warnings } = detail;

  // A failure rejects: the dialog stays open for a retry (the axios interceptor already toasted the reason).
  const handleSubmit = async (data: CreateEstablishmentDto) => {
    // UpdateEstablishmentDto does not accept userOwnerId (the backend's whitelist would 400), so it is stripped.
    const { userOwnerId: _userOwnerId, ...updateData } = data;
    await updateEstablishment(establishment.id, updateData);
    setEditOpen(false);
  };

  const handleConfirmDelete = async () => {
    setIsDeleting(true);
    const deleted = await deleteEstablishment(establishment.id);
    if (deleted) {
      setDeleteOpen(false);
      router.push(ESTABLISHMENTS_PATH);
    } else {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <BackLink />

      <PageHeader
        title={establishment.name}
        subtitle={joinParts(establishment.city, `Dueño: ${getUserDisplayName(owner)}`)}
        icon={Building2}
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setEditTarget(establishment);
                setEditOpen(true);
              }}
            >
              <Pencil className="mr-2 h-4 w-4" aria-hidden="true" />
              Editar
            </Button>
            <Button
              type="button"
              variant="outline"
              className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-900/20 dark:hover:text-red-300"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />
              Eliminar
            </Button>
          </>
        }
      />

      {warnings.length > 0 && (
        <InlineNotice tone="warning" icon={AlertTriangle} className="items-center">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span>{unavailableNotice(warnings)}</span>
            <Button type="button" variant="outline" size="sm" disabled={detailQuery.isFetching} onClick={() => detailQuery.refetch()}>
              {detailQuery.isFetching ? "Reintentando…" : "Reintentar"}
            </Button>
          </div>
        </InlineNotice>
      )}

      <DetailStats counts={counts} activity={activity} />

      <Tabs value={tab} onValueChange={selectTab} className="space-y-4">
        <TabsList aria-label="Secciones del establecimiento" className={TABS_LIST_CLASS}>
          {(Object.keys(TAB_LABELS) as DetailTab[]).map((value) => (
            <TabsTrigger key={value} value={value} className={TAB_TRIGGER_CLASS}>
              {TAB_LABELS[value]}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="resumen" className="mt-0">
          <OverviewTab establishment={establishment} owner={owner} counts={counts} plan={plan} activity={activity} />
        </TabsContent>
        <TabsContent value="equipo" className="mt-0">
          <MembersTab
            members={members}
            currentUserId={currentUserId}
            onChangeRole={(user) => {
              setChangingRole(user);
              setChangeRoleOpen(true);
            }}
          />
        </TabsContent>
        <TabsContent value="suscripcion" className="mt-0">
          <EstablishmentSubscriptionTab establishmentId={establishment.id} />
        </TabsContent>
        <TabsContent value="configuracion" className="mt-0">
          <SettingsPaymentsTab establishment={establishment} settings={settings} payments={payments} />
        </TabsContent>
      </Tabs>

      <EstablishmentDialog open={editOpen} onOpenChange={setEditOpen} onSubmit={handleSubmit} establishment={editTarget} mode="edit" />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Eliminar establecimiento"
        description={`Se eliminará ${establishment.name} con sus mesas, menús, empleados y ajustes. Si ya tiene pedidos, pagos u otro historial no se puede eliminar. Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar"
        destructive
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
      />

      <ChangeRoleDialog user={changingRole} open={changeRoleOpen} onOpenChange={setChangeRoleOpen} />
    </div>
  );
}
