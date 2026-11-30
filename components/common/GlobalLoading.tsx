'use client';

import { useNavigationLoading } from '@/hooks/useNavigationLoading';
import { useLoadingStore } from '@/store/loading';
import { useEffect, useState, useRef } from 'react';

const GlobalLoading = () => {
  const { isLoading: navLoading, loadingMessage: navMessage } = useNavigationLoading();
  const { isLoading: globalLoading, loadingMessage: globalMessage } = useLoadingStore();

  const isLoading = navLoading || globalLoading;
  const loadingMessage = globalLoading ? globalMessage : navMessage;
  const [progress, setProgress] = useState(0);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }

    if (isLoading) {
      setProgress(0);
      intervalRef.current = setInterval(() => {
        setProgress(prev => {
          if (prev >= 90) return prev;
          return prev + Math.random() * 15;
        });
      }, 200);
    } else {
      setProgress(100);
      timeoutRef.current = setTimeout(() => setProgress(0), 300);
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [isLoading]);

  if (!isLoading) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-background/90 backdrop-blur-md"
    >
      {/* Top progress bar */}
      <div className="fixed left-0 right-0 top-0 h-1 bg-border">
        <div
          className="h-full bg-gradient-to-r from-brand to-brand-secondary transition-[width] duration-200 ease-out-custom"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Spinner ring */}
      <div className="relative mb-6">
        <div className="h-14 w-14 rounded-full border-[3px] border-border" />
        <div className="absolute inset-0 h-14 w-14 animate-spin rounded-full border-[3px] border-transparent border-t-brand [animation-duration:0.6s]" />
      </div>

      <p className="mb-1 text-base font-medium text-foreground">{loadingMessage}</p>
      <p className="text-sm text-muted-foreground">Por favor espera un momento</p>
    </div>
  );
};

export default GlobalLoading;
export { GlobalLoading };
