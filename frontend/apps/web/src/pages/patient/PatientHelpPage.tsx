import { Link } from 'react-router-dom';
import { PageHeader } from '@connected-care/ui';
import { PatientPortal } from '../../layouts/PatientPortal';
import { FaqList } from '../shared/FaqList';
import { portalFaqs, portalFaqSubtitles } from '../shared/portalFaqContent';

export function PatientHelpRoute() {
  return (
    <PatientPortal activePage="help" title="Help & FAQ">
      <PageHeader title="Help & FAQ" subtitle={portalFaqSubtitles.patient} />
      <FaqList items={portalFaqs.patient} />
      <p style={{ marginTop: 20, fontSize: 13 }}>
        <Link to="/patient/desktop">← Back to home</Link>
      </p>
    </PatientPortal>
  );
}
