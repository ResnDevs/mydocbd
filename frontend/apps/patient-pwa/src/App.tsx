import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { DesktopPage } from './pages/DesktopPage';
import { ToastProvider } from './context/ToastContext';
import { MedicineProvider } from './context/MedicineContext';
import { PatientProvider } from './context/PatientContext';

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <PatientProvider>
          <MedicineProvider>
            <Routes>
              <Route path="/" element={<DesktopPage />} />
              <Route path="/desktop" element={<Navigate to="/" replace />} />
              <Route path="/mobile" element={<Navigate to="/" replace />} />
              <Route path="*" element={<DesktopPage />} />
            </Routes>
          </MedicineProvider>
        </PatientProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
