import { PageHeader } from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { usePortalT } from '../../context/PortalI18nContext';
import { FaqList } from '../shared/FaqList';
import { portalFaqs, portalFaqSubtitles } from '../shared/portalFaqContent';

export default function AdminFaqPage() {
  const t = usePortalT();
  return (
    <AdminPortal activePage="help" title="Help & FAQ">
      <PageHeader
        title={t('faq.title', 'Help & FAQ')}
        subtitle={t('faq.subtitle', portalFaqSubtitles.admin)}
      />
      <FaqList items={portalFaqs.admin} />
    </AdminPortal>
  );
}
