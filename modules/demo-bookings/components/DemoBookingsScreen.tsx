"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarCheck, Inbox } from "lucide-react";
import { CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { FilterBar } from "@/components/common/FilterBar";
import { GlassCard } from "@/components/common/GlassCard";
import { InlineNotice } from "@/components/common/InlineNotice";
import { PageHeader } from "@/components/common/PageHeader";
import { Pager } from "@/components/common/Pager";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useDemoAvailability, useDemoBookingsPage, useUpcomingDemoBookingsCount } from "../hooks/useDemoBookings";
import { DEMO_BOOKINGS_PAGE_SIZE } from "../services/demoBookingsService";
import type { DemoBookingsStatusFilter } from "../types/demoBooking";
import { DemoAvailabilityCard } from "./DemoAvailabilityCard";
import { DemoCalendarCard } from "./DemoCalendarCard";
import { DemoBookingsTable } from "./DemoBookingsTable";
import { DemoStatusFilter } from "./DemoStatusFilter";
import { useDemoBookingActions } from "./useDemoBookingActions";

const SEARCH_DEBOUNCE_MS = 300;
/** What the backend accepts as `search`. */
const SEARCH_MAX_LENGTH = 100;

const TABS_LIST_CLASS =
  "h-auto max-w-full justify-start gap-0.5 overflow-x-auto rounded-lg border border-zinc-200 bg-zinc-100 p-0.5 text-zinc-600 dark:border-zinc-700/50 dark:bg-zinc-900 dark:text-zinc-400";
const TAB_TRIGGER_CLASS =
  "rounded-md px-2.5 py-1.5 text-[13px] text-zinc-600 sm:px-3 sm:text-sm ring-offset-0 hover:text-zinc-900 focus-visible:ring-brand focus-visible:ring-offset-1 focus-visible:ring-offset-background data-[state=active]:bg-white data-[state=active]:text-brand-dark data-[state=active]:shadow-sm dark:text-zinc-400 dark:hover:text-white dark:data-[state=active]:bg-zinc-700 dark:data-[state=active]:text-brand-lighter";

/** What the list says when it is empty, for the tab and the search it has. */
const emptyCopy = (status: DemoBookingsStatusFilter, search: string): { title: string; message: string } => {
  if (search) return { title: "Sin coincidencias", message: `Ninguna demo coincide con «${search}».` };
  if (status === "SCHEDULED") return { title: "Nada por dar", message: "No hay demos agendadas. Cuando alguien elija un horario en la página de demos, aparece aquí." };
  if (status === "COMPLETED") return { title: "Sin demos hechas", message: "Las demos que marques como hechas se guardan aquí." };
  if (status === "CANCELED") return { title: "Sin demos canceladas", message: "Las demos que canceles quedan aquí, con su hora libre otra vez." };
  return { title: "Sin demos", message: "Todavía nadie agendó una demo." };
};

/** The demos list: the ones still to give by default (the next one first), with who, when and what they want to see. */
function DemoBookingsList() {
  const [status, setStatus] = useState<DemoBookingsStatusFilter>("SCHEDULED");
  const [searchText, setSearchText] = useState("");
  const [page, setPage] = useState(0);
  const search = useDebouncedValue(searchText.trim(), SEARCH_DEBOUNCE_MS);

  const query = useMemo(() => ({ page, size: DEMO_BOOKINGS_PAGE_SIZE, status, ...(search ? { search } : {}) }), [page, status, search]);
  const { data, isPending, isError, isPlaceholderData, refetch } = useDemoBookingsPage(query);
  const bookings = useMemo(() => data?.content ?? [], [data]);
  const totalElements = data?.totalElements ?? 0;
  const totalPages = data?.totalPages ?? 0;
  const { data: upcomingCount } = useUpcomingDemoBookingsCount();
  const { data: availability } = useDemoAvailability();

  const actions = useDemoBookingActions();

  // A change of tab or of search changes what the pages hold: back to the first one.
  const changeStatus = (next: DemoBookingsStatusFilter) => {
    setStatus(next);
    setPage(0);
  };
  const changeSearch = (next: string) => {
    setSearchText(next);
    setPage(0);
  };

  // The list shrank under the pager (a demo canceled on the last page): step back to the last page.
  useEffect(() => {
    if (!isPlaceholderData && data && page > 0 && page >= totalPages) setPage(Math.max(totalPages - 1, 0));
  }, [data, isPlaceholderData, page, totalPages]);

  const empty = emptyCopy(status, search);

  return (
    <GlassCard>
      <CardContent className="space-y-4 p-6">
        {availability && availability.windows.length === 0 && (
          <InlineNotice tone="warning" role="status">
            Todavía no cargaste tu disponibilidad, así que nadie puede agendar una demo. Hazlo en la pestaña «Disponibilidad».
          </InlineNotice>
        )}

        <FilterBar
          searchValue={searchText}
          onSearchChange={changeSearch}
          searchPlaceholder="Buscar por nombre, email o negocio"
          searchMaxLength={SEARCH_MAX_LENGTH}
          childrenActive={status !== "SCHEDULED"}
          onClear={() => {
            changeStatus("SCHEDULED");
            changeSearch("");
          }}
        >
          <DemoStatusFilter value={status} onChange={changeStatus} upcomingCount={upcomingCount} />
        </FilterBar>

        {isError ? (
          <ErrorState message="No se pudieron cargar las demos." onRetry={() => refetch()} />
        ) : (
          <>
            <DemoBookingsTable
              bookings={bookings}
              isLoading={isPending}
              onOpen={actions.open}
              actions={actions.renderActions}
              emptyState={
                <EmptyState
                  icon={Inbox}
                  title={empty.title}
                  message={empty.message}
                  action={
                    status === "ALL" || search ? undefined : (
                      <Button type="button" variant="outline" onClick={() => changeStatus("ALL")}>
                        Ver todas las demos
                      </Button>
                    )
                  }
                />
              }
            />
            {totalElements > 0 && (
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                {totalElements} {totalElements === 1 ? "demo" : "demos"} en total · horas de Argentina
              </p>
            )}
            <Pager page={page} totalPages={totalPages} onPageChange={setPage} disabled={isPlaceholderData} className="mt-0" />
          </>
        )}
      </CardContent>
      {actions.dialogs}
    </GlassCard>
  );
}

/**
 * "Demos": what the visitors booked from the demo page of the public site (as a list and on a calendar), and the days and hours the team
 * gives them in. A demo blocks its hour; each person has one (by email, device and IP) while it is not canceled.
 */
export function DemoBookingsScreen() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Demos"
        subtitle="Las demos que agenda la gente desde el sitio y las horas en que las atiendes. Cada demo bloquea su hora y cada persona puede tener una."
        icon={CalendarCheck}
      />

      <Tabs defaultValue="demos">
        <TabsList aria-label="Secciones de demos" className={TABS_LIST_CLASS}>
          <TabsTrigger value="demos" className={TAB_TRIGGER_CLASS}>
            Demos agendadas
          </TabsTrigger>
          <TabsTrigger value="calendar" className={TAB_TRIGGER_CLASS}>
            Calendario
          </TabsTrigger>
          <TabsTrigger value="availability" className={TAB_TRIGGER_CLASS}>
            Disponibilidad
          </TabsTrigger>
        </TabsList>
        <TabsContent value="demos" className="mt-4">
          <DemoBookingsList />
        </TabsContent>
        <TabsContent value="calendar" className="mt-4">
          <DemoCalendarCard />
        </TabsContent>
        <TabsContent value="availability" className="mt-4">
          <DemoAvailabilityCard />
        </TabsContent>
      </Tabs>
    </div>
  );
}
