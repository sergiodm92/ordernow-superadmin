"use client";

import { useEffect, useMemo, useState } from "react";
import { Inbox, MailOpen } from "lucide-react";
import { CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { FilterBar } from "@/components/common/FilterBar";
import { GlassCard } from "@/components/common/GlassCard";
import { PageHeader } from "@/components/common/PageHeader";
import { Pager } from "@/components/common/Pager";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useContactMessagesPage, useNewContactMessagesCount } from "../hooks/useContactMessages";
import { CONTACT_MESSAGES_PAGE_SIZE } from "../services/contactMessagesService";
import type { ContactMessagesStatusFilter } from "../types/contactMessage";
import { ContactMessageStatusFilter } from "./ContactMessageStatusFilter";
import { ContactMessagesTable } from "./ContactMessagesTable";
import { useContactMessageActions } from "./useContactMessageActions";

const SEARCH_DEBOUNCE_MS = 300;
/** What the backend accepts as `search`. */
const SEARCH_MAX_LENGTH = 100;

/** What the list says when it is empty, for the tab and the search it has. */
const emptyCopy = (status: ContactMessagesStatusFilter, search: string): { title: string; message: string } => {
  if (search) return { title: "Sin coincidencias", message: `Ningún mensaje coincide con «${search}».` };
  if (status === "NEW") return { title: "Nada por leer", message: "No hay mensajes nuevos. Cuando alguien escriba desde el formulario de contacto, aparece aquí." };
  if (status === "READ") return { title: "Sin mensajes leídos", message: "Los mensajes que abras se guardan aquí." };
  if (status === "ARCHIVED") return { title: "Sin mensajes archivados", message: "Archiva lo que ya no necesita atención para sacarlo de la bandeja." };
  return { title: "Sin mensajes", message: "Todavía nadie escribió desde el formulario de contacto." };
};

/**
 * "Mensajes de contacto": what the visitors wrote in the form of the public site. The ones nobody read yet by default,
 * newest first as the server sends them; opening one reads it, and each can be answered by mail, archived or deleted.
 */
export function ContactMessagesScreen() {
  const [status, setStatus] = useState<ContactMessagesStatusFilter>("NEW");
  const [searchText, setSearchText] = useState("");
  const [page, setPage] = useState(0);
  const search = useDebouncedValue(searchText.trim(), SEARCH_DEBOUNCE_MS);

  const query = useMemo(() => ({ page, size: CONTACT_MESSAGES_PAGE_SIZE, status, ...(search ? { search } : {}) }), [page, status, search]);
  const { data, isPending, isError, isPlaceholderData, refetch } = useContactMessagesPage(query);
  const messages = useMemo(() => data?.content ?? [], [data]);
  const totalElements = data?.totalElements ?? 0;
  const totalPages = data?.totalPages ?? 0;
  const { data: newCount } = useNewContactMessagesCount();

  const actions = useContactMessageActions();

  // A change of tab or of search changes what the pages hold: back to the first one.
  const changeStatus = (next: ContactMessagesStatusFilter) => {
    setStatus(next);
    setPage(0);
  };
  const changeSearch = (next: string) => {
    setSearchText(next);
    setPage(0);
  };

  // The list shrank under the pager (a message read or archived on the last page): step back to the last page.
  useEffect(() => {
    if (!isPlaceholderData && data && page > 0 && page >= totalPages) setPage(Math.max(totalPages - 1, 0));
  }, [data, isPlaceholderData, page, totalPages]);

  const empty = emptyCopy(status, search);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mensajes de contacto"
        subtitle="Lo que escribe la gente desde el formulario «Envianos un mensaje» del sitio. Cada persona puede mandar 2 mensajes cada 2 horas."
        icon={MailOpen}
      />

      <GlassCard>
        <CardContent className="space-y-4 p-6">
          <FilterBar
            searchValue={searchText}
            onSearchChange={changeSearch}
            searchPlaceholder="Buscar por nombre, email o asunto"
            searchMaxLength={SEARCH_MAX_LENGTH}
            childrenActive={status !== "NEW"}
            onClear={() => {
              changeStatus("NEW");
              changeSearch("");
            }}
          >
            <ContactMessageStatusFilter value={status} onChange={changeStatus} newCount={newCount} />
          </FilterBar>

          {isError ? (
            <ErrorState message="No se pudieron cargar los mensajes." onRetry={() => refetch()} />
          ) : (
            <>
              <ContactMessagesTable
                messages={messages}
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
                          Ver todos los mensajes
                        </Button>
                      )
                    }
                  />
                }
              />
              {totalElements > 0 && (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  {totalElements} {totalElements === 1 ? "mensaje" : "mensajes"} en total
                </p>
              )}
              <Pager page={page} totalPages={totalPages} onPageChange={setPage} disabled={isPlaceholderData} className="mt-0" />
            </>
          )}
        </CardContent>
      </GlassCard>

      {actions.dialogs}
    </div>
  );
}
