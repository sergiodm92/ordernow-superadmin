import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getApiErrorStatus } from "@/modules/admin/utils/apiError";
import {
  deleteContactMessageService,
  getContactMessagesPageService,
  getNewContactMessagesCountService,
  updateContactMessageStatusService,
} from "../services/contactMessagesService";
import type { ContactMessagesQuery, ContactMessageStatus } from "../types/contactMessage";

/** Prefix of every query of the inbox: a change of status moves a message between tabs and changes the badge, so it refreshes all. */
export const CONTACT_MESSAGES_QUERY_KEY = "admin-contact-messages";

/** How often the sidebar asks how many messages are new. It also asks when the window gets the focus back. */
export const NEW_MESSAGES_POLL_MS = 60_000;

/** One page of the messages (0-based). The previous page stays on screen while the next loads. */
export const useContactMessagesPage = (query: ContactMessagesQuery) =>
  useQuery({
    queryKey: [CONTACT_MESSAGES_QUERY_KEY, "page", query],
    queryFn: () => getContactMessagesPageService(query),
    placeholderData: keepPreviousData,
  });

/** A failure asking again will not fix: a backend without the route (404) or a session it refuses (401, 403). */
const isLastingFailure = (error: unknown): boolean => {
  const status = getApiErrorStatus(error);
  return status === 401 || status === 403 || status === 404;
};

/**
 * How many messages are new (the sidebar badge and the "Nuevos (N)" tab). Every minute and on window focus, never in
 * a hidden tab, and it stops for good on a failure asking again will not fix.
 */
export const useNewContactMessagesCount = () =>
  useQuery({
    queryKey: [CONTACT_MESSAGES_QUERY_KEY, "new-count"],
    queryFn: getNewContactMessagesCountService,
    refetchInterval: (query) => (isLastingFailure(query.state.error) ? false : NEW_MESSAGES_POLL_MS),
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: (query) => !isLastingFailure(query.state.error),
  });

/** Refreshes every list and the counter, on success AND on failure: a 404 means another admin already deleted it. */
const useRefreshInbox = () => {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: [CONTACT_MESSAGES_QUERY_KEY] });
};

export const useUpdateContactMessageStatus = () => {
  const refresh = useRefreshInbox();
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: ContactMessageStatus }) => updateContactMessageStatusService(id, status),
    onSettled: refresh,
  });
};

export const useDeleteContactMessage = () => {
  const refresh = useRefreshInbox();
  return useMutation({ mutationFn: (id: number) => deleteContactMessageService(id), onSettled: refresh });
};
