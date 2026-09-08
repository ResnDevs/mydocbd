import type { ReactNode } from 'react';
import { Skeleton } from './Skeleton';
import { EmptyState } from './EmptyState';

export interface Column<Row> {
  /** Stable key — also used as the mobile card's label. */
  key: string;
  header: ReactNode;
  /** Cell renderer. Return a string/number for plain text. */
  cell: (row: Row) => ReactNode;
  /** Right-align and use tabular figures. For money, counts, dates. */
  numeric?: boolean;
  /** Marks the actions column: no mobile label, never truncated. */
  action?: boolean;
  /** Header text used as the mobile card label when `header` is not a string. */
  label?: string;
  width?: string | number;
  /** Sort key handed back to `onSort`. Omit for an unsortable column. */
  sortKey?: string;
}

export interface DataTableProps<Row> {
  columns: Column<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string;
  /** Accessible name for the table, e.g. "Patients". */
  label: string;
  loading?: boolean;
  /** Rendered in place of the table body when there are no rows. */
  empty?: ReactNode;
  onRowClick?: (row: Row) => void;
  isSelected?: (row: Row) => boolean;
  /** Current sort. Pair with `onSort` to make headers clickable. */
  sort?: { key: string; dir: 'asc' | 'desc' };
  onSort?: (key: string) => void;
  className?: string;
  /** Rows shown while `loading` is true. */
  skeletonRows?: number;
}

function labelOf<Row>(col: Column<Row>): string {
  if (col.label) return col.label;
  return typeof col.header === 'string' ? col.header : col.key;
}

/**
 * The one table. Handles loading, empty, sorting, row selection and the mobile
 * card reflow (`table.responsive`, already in tokens.css) so pages stop
 * hand-rolling `<table>` markup with inline padding on every cell.
 */
export function DataTable<Row>({
  columns,
  rows,
  rowKey,
  label,
  loading,
  empty,
  onRowClick,
  isSelected,
  sort,
  onSort,
  className,
  skeletonRows = 6,
}: DataTableProps<Row>) {
  if (!loading && rows.length === 0) {
    return <>{empty ?? <EmptyState title="Nothing here yet" description="No records match the current filters." />}</>;
  }

  return (
    <div className="cc-table-wrap">
      <table className={['cc-table', 'responsive', className].filter(Boolean).join(' ')}>
        <caption className="cc-sr-only">{label}</caption>
        <thead>
          <tr>
            {columns.map((col) => {
              const sortable = Boolean(col.sortKey && onSort);
              const active = sort && col.sortKey === sort.key;
              return (
                <th
                  key={col.key}
                  scope="col"
                  style={col.width ? { width: col.width } : undefined}
                  className={[col.numeric ? 'num' : '', sortable ? 'sortable' : ''].filter(Boolean).join(' ')}
                  aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                  onClick={sortable ? () => onSort?.(col.sortKey as string) : undefined}
                >
                  {col.header}
                  {sortable && <span className="sort-ind" aria-hidden>{active ? (sort.dir === 'asc' ? '▲' : '▼') : '↕'}</span>}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {loading
            ? Array.from({ length: skeletonRows }, (_, i) => (
                <tr key={`s-${i}`}>
                  {columns.map((col) => (
                    <td key={col.key} data-label={labelOf(col)}>
                      <Skeleton width={col.numeric ? 56 : '70%'} />
                    </td>
                  ))}
                </tr>
              ))
            : rows.map((row) => {
                const selected = isSelected?.(row);
                return (
                  <tr
                    key={rowKey(row)}
                    className={[onRowClick ? 'clickable' : '', selected ? 'selected' : ''].filter(Boolean).join(' ')}
                    aria-selected={selected}
                    tabIndex={onRowClick ? 0 : undefined}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    onKeyDown={
                      onRowClick
                        ? (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onRowClick(row);
                            }
                          }
                        : undefined
                    }
                  >
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        data-label={col.action ? undefined : labelOf(col)}
                        className={[col.numeric ? 'num' : '', col.action ? 'cell-act' : ''].filter(Boolean).join(' ')}
                      >
                        {col.cell(row)}
                      </td>
                    ))}
                  </tr>
                );
              })}
        </tbody>
      </table>
    </div>
  );
}
