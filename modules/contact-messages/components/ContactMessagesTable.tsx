"use client";

import type { ReactNode } from "react";
import { BreakableEmail } from "@/components/common/BreakableEmail";
import { DataTable, type DataTableColumn } from "@/components/common/DataTable";
import { StatusPill } from "@/components/common/StatusPill";
import { formatDateTime } from "@/modules/admin/utils/establishmentDetail";
import type { ContactMessage } from "../types/contactMessage";
import { contactMessageStatusLabel, contactMessageStatusTone } from "../utils/contactMessageLabels";

const MUTED = "text-xs text-zinc-500 dark:text-zinc-400";

const COLUMNS: DataTableColumn<ContactMessage>[] = [
  { key: "createdAt", label: "Recibido el", className: "whitespace-nowrap", render: (message) => formatDateTime(message.createdAt) },
  {
    key: "sender",
    label: "De",
    render: (message) => (
      <div className="space-y-0.5">
        <p className={message.status === "NEW" ? "font-semibold text-zinc-900 dark:text-white" : "font-medium text-zinc-900 dark:text-white"}>
          {message.name}
        </p>
        <p className={MUTED}>
          <BreakableEmail email={message.email} />
        </p>
      </div>
    ),
  },
  {
    key: "subject",
    label: "Asunto",
    render: (message) => (
      <div className="max-w-[24rem] space-y-0.5">
        <p className={`line-clamp-1 [overflow-wrap:anywhere] ${message.status === "NEW" ? "font-semibold" : ""}`} title={message.subject}>
          {message.subject}
        </p>
        <p className={`line-clamp-1 ${MUTED} [overflow-wrap:anywhere]`}>{message.message}</p>
      </div>
    ),
  },
  {
    key: "status",
    label: "Estado",
    render: (message) => <StatusPill tone={contactMessageStatusTone(message.status)}>{contactMessageStatusLabel(message.status)}</StatusPill>,
  },
];

interface ContactMessagesTableProps {
  messages: ContactMessage[];
  isLoading?: boolean;
  emptyState: ReactNode;
  /** Opens a message (a click or Enter on its row). */
  onOpen: (message: ContactMessage) => void;
  /** The buttons of a row (see `useContactMessageActions`). */
  actions: (message: ContactMessage) => ReactNode;
}

/** The messages in the order the server gives them (newest first): the list is never sorted here. */
export const ContactMessagesTable = ({ messages, isLoading, emptyState, onOpen, actions }: ContactMessagesTableProps) => (
  <DataTable
    data={messages}
    columns={COLUMNS}
    rowKey={(message) => message.id}
    isLoading={isLoading}
    emptyState={emptyState}
    onRowClick={onOpen}
    rowLabel={(message) => `Ver el mensaje de ${message.name}: ${message.subject}`}
    actions={actions}
  />
);
