import { useChamberId } from '../hooks/clinical';

/** Active-chamber dropdown for doctors who run more than one chamber.
 *  Hidden for solo (single-chamber) doctors so their portal stays simple. */
export function ChamberSwitcher() {
  const { chambers, chamberId, setChamberId } = useChamberId();
  if (chambers.length <= 1) return null;
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '10px 16px',
        marginBottom: 16,
        background: 'var(--color-surface, #fff)',
        border: '1px solid var(--color-border)',
        borderRadius: 12,
      }}
    >
      <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-muted)' }}>Active chamber</span>
      <select
        className="input"
        style={{ maxWidth: 280, fontWeight: 600 }}
        value={chamberId ?? ''}
        onChange={(e) => setChamberId(e.target.value)}
        aria-label="Switch active chamber"
      >
        {chambers.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
            {c.city ? ` · ${c.city}` : ''}
          </option>
        ))}
      </select>
      <span style={{ fontSize: 12, color: 'var(--color-muted)', marginLeft: 'auto' }}>
        {chambers.length} chambers
      </span>
    </div>
  );
}
