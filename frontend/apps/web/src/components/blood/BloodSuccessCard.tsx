import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { Card } from '@connected-care/ui';

type Props = {
  title: string;
  message: string;
  reference?: string;
  referenceLabel?: string;
  actionHref?: string;
  actionLabel?: string;
};

export function BloodSuccessCard({
  title,
  message,
  reference,
  referenceLabel = 'Reference',
  actionHref,
  actionLabel,
}: Props) {
  return (
    <Card>
      <div className="blood-success" role="status">
        <div className="blood-success-icon" aria-hidden>
          <CheckCircle2 size={28} />
        </div>
        <h2>{title}</h2>
        {reference && (
          <p>
            {referenceLabel}: <span className="blood-success-ref">{reference}</span>
          </p>
        )}
        <p style={{ color: 'var(--text-muted)', marginTop: 12 }}>{message}</p>
        {actionHref && actionLabel && (
          <Link className="btn btn-primary" to={actionHref} style={{ marginTop: 20, display: 'inline-flex' }}>
            {actionLabel}
          </Link>
        )}
      </div>
    </Card>
  );
}
