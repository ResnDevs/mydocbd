import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { PatientAuthGuard } from './components/PatientAuthGuard';
import { PatientHomeRoute } from './pages/PatientHomeRoute';
import { HelpPage } from './pages/HelpPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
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
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route
                path="/help"
                element={
                  <PatientAuthGuard>
                    <HelpPage />
                  </PatientAuthGuard>
                }
              />
              <Route
                path="/"
                element={
                  <PatientAuthGuard>
                    <PatientHomeRoute />
                  </PatientAuthGuard>
                }
              />
              <Route
                path="/:screen"
                element={
                  <PatientAuthGuard>
                    <PatientHomeRoute />
                  </PatientAuthGuard>
                }
              />
              <Route path="/desktop" element={<Navigate to="/" replace />} />
              <Route path="/mobile" element={<Navigate to="/" replace />} />
              <Route path="/patient/desktop/*" element={<Navigate to="/" replace />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </MedicineProvider>
        </PatientProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
