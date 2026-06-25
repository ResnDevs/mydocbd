import { createContext, useContext, useState, type ReactNode } from 'react';
import type { BookableDoctor } from './PatientContext';

export type SheetType = 'actions' | 'chat' | 'scan' | 'book' | 'alerts' | 'messages' | 'drugs' | 'health' | null;

interface MobileShellContextValue {
  sheet: SheetType;
  bookDoctor: BookableDoctor | null;
  openSheet: (type: SheetType) => void;
  closeSheet: () => void;
  openBook: (doctor: BookableDoctor) => void;
}

const MobileShellContext = createContext<MobileShellContextValue | null>(null);

export function MobileShellProvider({ children }: { children: ReactNode }) {
  const [sheet, setSheet] = useState<SheetType>(null);
  const [bookDoctor, setBookDoctor] = useState<BookableDoctor | null>(null);

  return (
    <MobileShellContext.Provider
      value={{
        sheet,
        bookDoctor,
        openSheet: setSheet,
        closeSheet: () => setSheet(null),
        openBook: (doctor) => {
          setBookDoctor(doctor);
          setSheet('book');
        },
      }}
    >
      {children}
    </MobileShellContext.Provider>
  );
}

export function useMobileShell() {
  const ctx = useContext(MobileShellContext);
  if (!ctx) throw new Error('useMobileShell must be used within MobileShellProvider');
  return ctx;
}
