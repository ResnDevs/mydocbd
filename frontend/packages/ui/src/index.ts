export { PortalLayout, Badge, Card, KpiTile, PageHeader } from './layouts/PortalLayout';
export type { PortalLayoutProps, Density } from './layouts/PortalLayout';
export {
  Modal,
  ModalField,
  ModalSection,
  ModalRow,
  ModalFooter,
  AddActionButton,
} from './components/Modal';
export type { ModalProps, ModalSize } from './components/Modal';
export { ToastProvider, ModalProvider, useToast, useModal } from './providers/ToastModal';
export { doctorNav, assistantNav, adminNav, backendNav, labNav, platformAdminNav, orgNav, portalConfigs, portalHelpHref, mobileBottomNav } from './nav-config';
export { isAndroidApp } from './lib/android-app';
export { getNavIcon } from './icons';

/* ---------- Primitives (Phase 1) ----------
 * Use these instead of hand-rolled markup with inline styles. Everything below
 * takes its spacing, height and colour from the tokens in theme/tokens.css, so
 * a density or theme change moves the whole product at once. */
export { Button, LinkButton, IconButton } from './components/Button';
export type { ButtonProps, LinkButtonProps, IconButtonProps, ButtonVariant, ButtonSize } from './components/Button';

export { Field, Input, Textarea, Select } from './components/Field';
export type { FieldProps, InputProps, TextareaProps, SelectProps, ControlProps } from './components/Field';

export { Stack, Row, Grid, Spacer, Toolbar, SectionTitle } from './components/Layout';
export type { StackProps, RowProps, GridProps, ToolbarProps } from './components/Layout';

export { Tabs, TabPanel } from './components/Tabs';
export type { TabsProps, TabPanelProps, TabItem } from './components/Tabs';

export { DataTable } from './components/DataTable';
export type { DataTableProps, Column } from './components/DataTable';

export { Drawer } from './components/Drawer';
export type { DrawerProps, DrawerSize } from './components/Drawer';

export { EmptyState, ErrorState } from './components/EmptyState';
export type { EmptyStateProps, ErrorStateProps } from './components/EmptyState';

export { Skeleton, SkeletonList } from './components/Skeleton';
export type { SkeletonProps, SkeletonListProps } from './components/Skeleton';

export { StatTile } from './components/StatTile';
export type { StatTileProps } from './components/StatTile';

export { useDialogA11y } from './hooks/useDialogA11y';
