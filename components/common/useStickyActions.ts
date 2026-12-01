import * as React from 'react';

/**
 * Is a table wider than its box (so its actions column must stick to the right edge), and is there
 * still content hidden on the right (so that column's left edge gets a shadow)? Measured on the
 * scroller `ui/table`'s `Table` renders around the `<table>`.
 *
 * Attach `tableRef` to the `Table`. `remeasureKey` is anything that changes when the rows do (the data,
 * a loading flag...): the table is re-measured when it changes. Does nothing while `enabled` is false.
 */
export function useStickyActions(enabled: boolean, remeasureKey: unknown) {
  const tableRef = React.useRef<HTMLTableElement>(null);
  const [overflow, setOverflow] = React.useState({ overflowing: false, hiddenOnRight: false });

  React.useEffect(() => {
    const scroller = tableRef.current?.parentElement;
    if (!enabled || !scroller) return;
    const measure = () => {
      const overflowing = scroller.scrollWidth > scroller.clientWidth + 1;
      const hiddenOnRight = overflowing && scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 1;
      setOverflow((previous) =>
        previous.overflowing === overflowing && previous.hiddenOnRight === hiddenOnRight
          ? previous
          : { overflowing, hiddenOnRight }
      );
    };
    measure();
    scroller.addEventListener('scroll', measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    if (tableRef.current) observer.observe(tableRef.current);
    return () => {
      scroller.removeEventListener('scroll', measure);
      observer.disconnect();
    };
  }, [enabled, remeasureKey]);

  return { tableRef, stickyActions: overflow.overflowing, shadowOnLeft: overflow.hiddenOnRight };
}
