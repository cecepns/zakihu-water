import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from '@/hooks/useAuth';
import { AppLayout } from '@/components/layout/AppLayout';
import { LoginPage } from '@/pages/LoginPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { SalesPage } from '@/pages/SalesPage';
import { CustomersPage } from '@/pages/CustomersPage';
import { FinancesPage } from '@/pages/FinancesPage';
import { StockPage } from '@/pages/StockPage';
import { ProductionPage } from '@/pages/ProductionPage';
import { MachinesPage } from '@/pages/MachinesPage';
import { EmployeesPage } from '@/pages/EmployeesPage';
import { AttendancePage } from '@/pages/AttendancePage';
import { AttendanceHistoryPage } from '@/pages/AttendanceHistoryPage';
import { ReportsPage } from '@/pages/ReportsPage';
import { SavingsPage } from '@/pages/SavingsPage';
import { MonitoringPage } from '@/pages/MonitoringPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { WarungPage } from '@/pages/WarungPage';
import { PointsPage } from '@/pages/PointsPage';

function ProtectedRoute({ children, ownerOnly = false }) {
  const { user, isOwner } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (ownerOnly && !isOwner) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Toaster position="top-right" toastOptions={{ duration: 3500 }} />
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="absensi" element={<AttendancePage />} />
            <Route path="riwayat-absensi" element={<AttendanceHistoryPage />} />
            <Route path="penjualan" element={<SalesPage />} />
            <Route path="pelanggan" element={<CustomersPage />} />
            <Route path="warung" element={<WarungPage />} />
            <Route path="poin" element={<PointsPage />} />
            <Route path="keuangan" element={<FinancesPage />} />
            <Route path="stok-galon" element={<StockPage />} />
            <Route path="produksi" element={<ProductionPage />} />
            <Route path="mesin-ro" element={<MachinesPage />} />
            <Route
              path="karyawan"
              element={
                <ProtectedRoute ownerOnly>
                  <EmployeesPage />
                </ProtectedRoute>
              }
            />
            <Route path="laporan" element={<ReportsPage />} />
            <Route
              path="tabungan-cabang"
              element={
                <ProtectedRoute ownerOnly>
                  <SavingsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="pengawasan"
              element={
                <ProtectedRoute ownerOnly>
                  <MonitoringPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="pengaturan"
              element={
                <ProtectedRoute ownerOnly>
                  <SettingsPage />
                </ProtectedRoute>
              }
            />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
