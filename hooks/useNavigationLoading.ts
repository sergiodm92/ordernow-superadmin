'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

export const useNavigationLoading = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('Cargando...');
  const pathname = usePathname();
  const [previousPathname, setPreviousPathname] = useState(pathname);

  const showLoading = (message: string = 'Cargando...') => {
    setIsLoading(true);
    setLoadingMessage(message);
  };

  const hideLoading = () => {
    setIsLoading(false);
  };

  useEffect(() => {
    let timeoutId: NodeJS.Timeout;

    const handleStart = (targetPath: string) => {
      timeoutId = setTimeout(() => {
        setIsLoading(true);
        setLoadingMessage(getLoadingMessage(targetPath));
      }, 150);
    };

    const handleComplete = () => {
      clearTimeout(timeoutId);
      setIsLoading(false);
    };

    const handleLinkClick = (e: MouseEvent) => {
      // Only a plain left click navigates this tab. A Ctrl/Cmd/Shift/Alt click, a middle click or a
      // target="_blank" link opens somewhere else (or downloads) and leaves this page where it is:
      // the overlay would stay stuck on top of it.
      // `e.defaultPrevented` is NOT checked: Next's <Link> calls preventDefault() itself and then
      // navigates on the client, so it is true for exactly the navigations this overlay is for.
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;

      const target = e.target as HTMLElement;
      const link = target.closest('a');

      if (!link || !link.href || link.hasAttribute('download')) return;
      if (link.target && link.target !== '_self') return;

      if (!link.href.startsWith('mailto:') && !link.href.startsWith('tel:') && !link.href.startsWith('#')) {
        try {
          const url = new URL(link.href);
          const currentUrl = new URL(window.location.href);

          if (url.origin === currentUrl.origin && url.pathname !== currentUrl.pathname) {
            handleStart(url.pathname);
          }
        } catch (error) {
          // Ignorar errores de URL inválidas
        }
      }
    };

    if (pathname !== previousPathname) {
      handleComplete();
      setPreviousPathname(pathname);
    }

    document.addEventListener('click', handleLinkClick);

    return () => {
      clearTimeout(timeoutId);
      document.removeEventListener('click', handleLinkClick);
      handleComplete();
    };
  }, [pathname, previousPathname]);

  const getLoadingMessage = (path: string): string => {
    // Exact match: every section lives under /dashboard, so a prefix check would hide all the others
    if (path.replace(/\/$/, '') === '/dashboard') return 'Cargando dashboard...';
    if (path.includes('/users')) return 'Cargando usuarios...';
    if (path.includes('/establishments')) return 'Cargando establecimientos...';
    if (path.includes('/roles')) return 'Cargando roles...';
    if (path.includes('/permissions')) return 'Cargando permisos...';
    if (path.includes('/plans')) return 'Cargando planes...';
    if (path.includes('/notifications')) return 'Cargando notificaciones...';
    if (path.includes('/settings')) return 'Cargando configuración...';
    return 'Cargando página...';
  };

  return { isLoading, loadingMessage, showLoading, hideLoading };
};
