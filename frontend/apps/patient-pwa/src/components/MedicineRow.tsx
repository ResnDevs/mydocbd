import { useMedicines } from '@/context/MedicineContext';
import { Icon } from './Icon';

interface MedicineRowProps {
  med: {
    id: string;
    name: string;
    generic?: string;
    strength?: string;
    manufacturer?: string;
    priceBdt?: number | null;
    when: string;
  };
}

export function MedicineRow({ med }: MedicineRowProps) {
  const { taken, toggleTaken } = useMedicines();
  const isTaken = taken[med.id];

  return (
    <div className="med-row">
      <div className="med-pic" style={{ background: 'var(--tint-primary)', color: 'var(--color-primary)' }}>
        <Icon name="pill" size={22} />
      </div>
      <div className="med-info">
        <div className="med-name">
          {med.name}
          {med.strength && (
            <span style={{ fontWeight: 600, color: 'var(--color-heading)', fontSize: 13 }}> {med.strength}</span>
          )}
          {med.generic && (
            <span style={{ fontWeight: 500, color: 'var(--color-muted)', fontSize: 13 }}> · {med.generic}</span>
          )}
        </div>
        <div className="med-when">
          {med.when}
          {med.manufacturer && <span> · {med.manufacturer}</span>}
          {med.priceBdt != null && <span> · ৳{med.priceBdt}</span>}
        </div>
      </div>
      <button
        type="button"
        className={`take-btn${isTaken ? ' taken' : ''}`}
        onClick={(e) => {
          e.stopPropagation();
          toggleTaken(med.id);
        }}
        aria-label="Mark taken"
        disabled={isTaken}
      >
        <Icon name="check" size={20} />
      </button>
    </div>
  );
}
