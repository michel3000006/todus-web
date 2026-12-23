/* eslint-disable react-refresh/only-export-components */
import { useRef, useState, useCallback, useMemo } from 'react';

interface VirtualListOptions<T> {
  items: T[];
  itemHeight: number | ((item: T, index: number) => number);
  containerHeight: number;
  overscan?: number;
  getKey: (item: T) => string;
}

interface VirtualItem<T> {
  item: T;
  index: number;
  start: number;
  end: number;
}

export function useVirtualList<T>({
  items,
  itemHeight,
  containerHeight,
  overscan = 5,
}: VirtualListOptions<T>): {
  virtualItems: VirtualItem<T>[];
  totalHeight: number;
  scrollTo: (index: number) => void;
} {
  const [scrollTop, setScrollTop] = useState(0);

  const getItemHeight = useCallback(
    (item: T, index: number) =>
      typeof itemHeight === 'function' ? itemHeight(item, index) : itemHeight,
    [itemHeight]
  );

  const totalHeight = useMemo(() => {
    let height = 0;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item) continue;
      height += getItemHeight(item, i);
    }
    return height;
  }, [items, getItemHeight]);

  const virtualItems = useMemo((): VirtualItem<T>[] => {
    const result: VirtualItem<T>[] = [];
    let start = 0;

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item) continue;
      const height = getItemHeight(item, i);
      const end = start + height;

      if (end >= scrollTop - overscan * 50 && start <= scrollTop + containerHeight + overscan * 50) {
        result.push({ item, index: i, start, end });
      }

      start = end;
      if (start > scrollTop + containerHeight + overscan * 50) break;
    }

    return result;
  }, [items, scrollTop, containerHeight, overscan, getItemHeight]);

  const scrollTo = useCallback((index: number) => {
    let offset = 0;
    for (let i = 0; i < index && i < items.length; i++) {
      const item = items[i];
      if (!item) continue;
      offset += getItemHeight(item, i);
    }
    setScrollTop(offset);
  }, [items, getItemHeight]);

  return { virtualItems, totalHeight, scrollTo };
}

interface VirtualListProps<T> {
  items: T[];
  itemHeight: number | ((item: T, index: number) => number);
  containerHeight: number;
  overscan?: number;
  getKey: (item: T) => string;
  renderItem: (item: T, index: number) => React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  onScroll?: (e: React.UIEvent<HTMLDivElement>) => void;
  scrollToBottom?: () => void;
}

export function VirtualList<T>({
  items,
  itemHeight,
  containerHeight,
  overscan = 5,
  getKey,
  renderItem,
  className,
  style,
  onScroll,
  scrollToBottom,
}: VirtualListProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const scrollToBottomRef = useRef(scrollToBottom);

  scrollToBottomRef.current = scrollToBottom;

  const { virtualItems, totalHeight } = useVirtualList({
    items,
    itemHeight,
    containerHeight,
    overscan,
    getKey,
  });

  const handleScroll = useCallback(
    (e: React.UIEvent<HTMLDivElement>) => {
      onScroll?.(e);
    },
    [onScroll]
  );

  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      if (e.deltaY > 0 && containerRef.current) {
        const { scrollTop, scrollHeight, clientHeight } = containerRef.current;
        if (scrollTop + clientHeight >= scrollHeight - 100) {
          scrollToBottomRef.current?.();
        }
      }
    },
    []
  );

  return (
    <div
      ref={containerRef}
      className={className}
      style={{ height: containerHeight, overflowY: 'auto', ...style }}
      onScroll={handleScroll}
      onWheel={handleWheel}
    >
      <div
        ref={innerRef}
        style={{ height: totalHeight, position: 'relative' }}
        role="list"
      >
        {virtualItems.map(({ item, index, start }) => (
          <div
            key={getKey(item)}
            style={{
              position: 'absolute',
              top: start,
              left: 0,
              right: 0,
            }}
          >
            {renderItem(item, index)}
          </div>
        ))}
      </div>
    </div>
  );
}