import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { PatientAuthGuard } from './components/PatientAuthGuard';
import { DesktopPage } from './pages/DesktopPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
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
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route
                path="/"
                element={
                  <PatientAuthGuard>
                    <DesktopPage />
                  </PatientAuthGuard>
                }
              />
              <Route path="/desktop" element={<Navigate to="/" replace />} />
              <Route path="/mobile" element={<Navigate to="/" replace />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </MedicineProvider>
        </PatientProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
