import { useMemo } from "react";
import Link from "next/link";
import { UserX, Users } from "lucide-react";
import { BrandChip } from "@/components/common/BrandChip";
import { EmptyState } from "@/components/common/EmptyState";
import { HEADER_ROW_CLASS, HEAD_CLASS, ROW_CLASS } from "@/components/common/dataTableStyles";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { EstablishmentMember } from "../../../types/establishment";
import type { AdminUser } from "../../../types/user";
import { memberToAdminUser } from "../../../utils/establishmentMembers";
import { phoneHref } from "../../../utils/establishmentDetail";
import { AccountStatusPill, NoValue, UserIdentity } from "../../users/userCells";
import { UserRoles } from "../../users/UserRoles";
import { DetailCard } from "./DetailCard";

const USERS_PATH = "/dashboard/users";

interface MembersTabProps {
  /** The owner first, then the active staff, as the backend sends them. */
  members: readonly EstablishmentMember[];
  /** Id of the logged-in user: nobody changes their own role. */
  currentUserId?: string | null;
  /** The role pill of a staff or owner account opens the role dialog the Users page uses. */
  onChangeRole: (user: AdminUser) => void;
}

interface MemberRowProps {
  member: EstablishmentMember;
  currentUserId?: string | null;
  onChangeRole: (user: AdminUser) => void;
}

function MemberRow({ member, currentUserId, onChangeRole }: MemberRowProps) {
  const user = useMemo(() => memberToAdminUser(member), [member]);
  const tel = phoneHref(member.phoneNumber);

  return (
    <TableRow className={ROW_CLASS}>
      <TableCell className="px-3 py-3 text-zinc-700 dark:text-zinc-300">
        <UserIdentity user={user} badges={member.isOwner ? <BrandChip className="ml-2 whitespace-nowrap align-middle">Dueño</BrandChip> : null} />
      </TableCell>
      <TableCell className="px-3 text-zinc-700 dark:text-zinc-300">
        <UserRoles user={user} currentUserId={currentUserId} onChangeRole={onChangeRole} />
      </TableCell>
      <TableCell className="whitespace-nowrap px-3 text-zinc-700 dark:text-zinc-300">
        {member.phoneNumber ? (
          tel ? (
            <a href={tel} className="rounded-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
              {member.phoneNumber}
            </a>
          ) : (
            member.phoneNumber
          )
        ) : (
          <NoValue />
        )}
      </TableCell>
      <TableCell className="px-3 text-zinc-700 dark:text-zinc-300">
        <AccountStatusPill user={user} />
      </TableCell>
    </TableRow>
  );
}

/** "Equipo": the accounts of the establishment, owner first, with the role pill that changes a role and a link to the Users page. */
export function MembersTab({ members, currentUserId, onChangeRole }: MembersTabProps) {
  const staffCount = members.filter((member) => !member.isOwner).length;

  return (
    <DetailCard
      title="Equipo"
      icon={Users}
      actions={
        <Button asChild variant="outline" size="sm">
          <Link href={USERS_PATH}>
            <Users className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Gestionar en Usuarios
          </Link>
        </Button>
      }
    >
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        El dueño y el personal activo con cuenta. La cifra «Usuarios» de arriba cuenta solo al personal ({staffCount}), no al dueño.
      </p>

      <div className="overflow-hidden rounded-lg border border-zinc-200/70 dark:border-zinc-700/50">
        <Table aria-label="Equipo del establecimiento" className="min-w-[640px]">
          <TableHeader>
            <TableRow className={HEADER_ROW_CLASS}>
              <TableHead className={HEAD_CLASS}>Miembro</TableHead>
              <TableHead className={HEAD_CLASS}>Rol</TableHead>
              <TableHead className={HEAD_CLASS}>Teléfono</TableHead>
              <TableHead className={HEAD_CLASS}>Estado</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {members.map((member) => (
              <MemberRow key={member.id} member={member} currentUserId={currentUserId} onChangeRole={onChangeRole} />
            ))}
          </TableBody>
        </Table>
      </div>

      {staffCount === 0 && (
        <EmptyState icon={UserX} title="Sin personal" message="Este local todavía no tiene personal con cuenta." className="py-6" />
      )}
    </DetailCard>
  );
}
