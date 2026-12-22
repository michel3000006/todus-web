import { forwardRef, type HTMLAttributes, type ReactNode } from 'react';

export const List = forwardRef<HTMLUListElement, HTMLAttributes<HTMLUListElement>>(
  ({ className, children, ...props }, ref) => (
    <ul ref={ref} className={`flex flex-col ${className}`} {...props}>
      {children}
    </ul>
  )
);
List.displayName = 'List';

export const ListItem = forwardRef<HTMLLIElement, HTMLAttributes<HTMLLIElement>>(
  ({ className, children, ...props }, ref) => (
    <li
      ref={ref}
      className={`flex items-center gap-3 px-3 py-2.5 ${className}`}
      {...props}
    >
      {children}
    </li>
  )
);
ListItem.displayName = 'ListItem';

export type ListItemContentProps = HTMLAttributes<HTMLDivElement> & {
  before?: ReactNode;
  after?: ReactNode;
};

export const ListItemContent = forwardRef<HTMLDivElement, ListItemContentProps>(
  ({ className, children, before, after, ...props }, ref) => (
    <div ref={ref} className={`flex-1 min-w-0 flex flex-col gap-0.5 ${className}`} {...props}>
      {before}
      {children}
      {after}
    </div>
  )
);
ListItemContent.displayName = 'ListItemContent';

export type ListItemLeadingProps = HTMLAttributes<HTMLDivElement>;

export const ListItemLeading = forwardRef<HTMLDivElement, ListItemLeadingProps>(
  ({ className, children, ...props }, ref) => (
    <div ref={ref} className={`flex-shrink-0 ${className}`} {...props}>
      {children}
    </div>
  )
);
ListItemLeading.displayName = 'ListItemLeading';

export type ListItemTrailingProps = HTMLAttributes<HTMLDivElement>;

export const ListItemTrailing = forwardRef<HTMLDivElement, ListItemTrailingProps>(
  ({ className, children, ...props }, ref) => (
    <div ref={ref} className={`flex-shrink-0 ml-auto ${className}`} {...props}>
      {children}
    </div>
  )
);
ListItemTrailing.displayName = 'ListItemTrailing';