import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { forwardRef, type AnchorHTMLAttributes } from "react";

vi.setConfig({ testTimeout: 30_000 });

vi.mock("next/link", () => ({
  default: forwardRef<HTMLAnchorElement, AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }>(({ href, children, ...props }, ref) => (
    <a ref={ref} href={href} {...props}>
      {children}
    </a>
  )),
}));

const service = vi.hoisted(() => ({ getAdminUnread: vi.fn(), getAdminInbox: vi.fn() }));
vi.mock("@/modules/support-chat/services/supportChatService", () => service);

import { MessagesSquare } from "lucide-react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SidebarProvider } from "@/contexts/SidebarContext";
import { SupportChatNavButton } from "@/modules/support-chat/components/SupportChatNavButton";

const renderButton = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SidebarProvider>
        <TooltipProvider>
          <SupportChatNavButton label="Chat con restaurantes" href="/dashboard/chat" icon={MessagesSquare} isActive={false} />
        </TooltipProvider>
      </SidebarProvider>
    </QueryClientProvider>
  );
};

beforeEach(() => vi.clearAllMocks());

describe("SupportChatNavButton", () => {
  it("el badge cuenta CONVERSACIONES con mensajes sin leer y lo dice con palabras para lectores de pantalla", async () => {
    service.getAdminUnread.mockResolvedValue(3);
    renderButton();

    const link = await screen.findByRole("link", { name: /Chat con restaurantes/ });
    expect(link).toHaveAttribute("href", "/dashboard/chat");
    expect(await screen.findByText("3")).toBeInTheDocument();
    expect(link).toHaveTextContent("3 conversaciones sin leer");
  });

  it("una sola conversación, en singular", async () => {
    service.getAdminUnread.mockResolvedValue(1);
    renderButton();
    expect(await screen.findByText("conversación sin leer")).toBeInTheDocument();
  });

  it("con cero no hay badge: nunca se dibuja un '0'", async () => {
    service.getAdminUnread.mockResolvedValue(0);
    renderButton();

    await screen.findByRole("link", { name: "Chat con restaurantes" });
    await vi.waitFor(() => expect(service.getAdminUnread).toHaveBeenCalled());
    expect(screen.queryByText("0")).not.toBeInTheDocument();
    expect(screen.queryByText(/sin leer/)).not.toBeInTheDocument();
  });

  it("de 100 en adelante muestra 99+", async () => {
    service.getAdminUnread.mockResolvedValue(140);
    renderButton();
    expect(await screen.findByText("99+")).toBeInTheDocument();
  });
});
