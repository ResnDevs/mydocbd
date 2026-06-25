import { useOptionalPortalT } from '../context/PortalI18nContext';

type Props = {
  page: number;
  totalPages: number;
  total: number;
  onPage: (page: number) => void;
};

export function TablePagination({ page, totalPages, total, onPage }: Props) {
  const tOpt = useOptionalPortalT();
  const t = (key: string, fallback: string) => tOpt?.(key, fallback) ?? fallback;

  if (totalPages <= 1) return null;
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: '12px 16px',
        borderTop: '1px solid var(--color-border)',
        fontSize: 13,
        flexWrap: 'wrap',
      }}
    >
      <span className="muted">
        {t('common.page', 'Page')} {page} {t('common.of', 'of')} {totalPages} · {total} {t('common.totalLabel', 'total')}
      </span>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          {t('common.previous', 'Previous')}
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={page >= totalPages}
          onClick={() => onPage(page + 1)}
        >
          {t('common.next', 'Next')}
        </button>
      </div>
    </div>
  );
}
