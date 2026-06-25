import { DoctorPortal } from '../../layouts/DoctorPortal';
import { MessagesInboxPage } from '../shared/MessagesInboxPage';

export default function DoctorMessagesPage() {
  return <MessagesInboxPage portal="doctor" Layout={DoctorPortal} />;
}
