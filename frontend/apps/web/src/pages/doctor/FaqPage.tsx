import { PageHeader } from '@connected-care/ui';
import { DoctorPortal } from '../../layouts/DoctorPortal';
import { usePortalT } from '../../context/PortalI18nContext';
import { FaqList } from '../shared/FaqList';
import { portalFaqs, portalFaqSubtitles } from '../shared/portalFaqContent';

export default function FaqPage() {
  const t = usePortalT();
  return (
    <DoctorPortal activePage="help" title="Help & FAQ">
      <PageHeader
        title={t('faq.title', 'Help & FAQ')}
        subtitle={t('faq.subtitle', portalFaqSubtitles.doctor)}
      />
      <FaqList items={portalFaqs.doctor} />
    </DoctorPortal>
  );
}
