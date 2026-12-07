import { Navigate, Route, Routes } from 'react-router-dom'
import { adminNavItems, driverTabs, parentTabs } from './config/navigation'
import { RoleGuard } from './features/auth/RoleGuard'
import { AdminLayout } from './layouts/AdminLayout'
import { MobileLayout } from './layouts/MobileLayout'
import AdminAssignmentsPage from './pages/admin/AdminAssignmentsPage'
import AdminBoardingPage from './pages/admin/AdminBoardingPage'
import AdminDriversPage from './pages/admin/AdminDriversPage'
import AdminFingerprintPage from './pages/admin/AdminFingerprintPage'
import AdminFleetPage from './pages/admin/AdminFleetPage'
import AdminGuardiansPage from './pages/admin/AdminGuardiansPage'
import AdminLiveMapPage from './pages/admin/AdminLiveMapPage'
import AdminNotificationsPage from './pages/admin/AdminNotificationsPage'
import AdminOverviewPage from './pages/admin/AdminOverviewPage'
import AdminReportsPage from './pages/admin/AdminReportsPage'
import AdminRoutesPage from './pages/admin/AdminRoutesPage'
import AdminSafetyPage from './pages/admin/AdminSafetyPage'
import AdminStudentsPage from './pages/admin/AdminStudentsPage'
import AdminTripsPage from './pages/admin/AdminTripsPage'
import DriverHomePage from './pages/driver/DriverHomePage'
import DriverHistoryPage from './pages/driver/DriverHistoryPage'
import DriverIncidentsPage from './pages/driver/DriverIncidentsPage'
import DriverPassengersPage from './pages/driver/DriverPassengersPage'
import DriverTripPage from './pages/driver/DriverTripPage'
import FoundationPage from './pages/FoundationPage'
import LoginPage from './pages/LoginPage'
import ModulePlaceholderPage from './pages/ModulePlaceholderPage'
import ParentBusMapPage from './pages/parent/ParentBusMapPage'
import ParentChildrenPage from './pages/parent/ParentChildrenPage'
import ParentHomePage from './pages/parent/ParentHomePage'
import ParentHistoryPage from './pages/parent/ParentHistoryPage'
import ParentNotificationsPage from './pages/parent/ParentNotificationsPage'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<FoundationPage />} />
      <Route path="/login" element={<LoginPage />} />

      <Route
        path="/admin"
        element={
          <RoleGuard role="admin">
            <AdminLayout />
          </RoleGuard>
        }
      >
        <Route index element={<AdminOverviewPage />} />
        <Route path="students" element={<AdminStudentsPage />} />
        <Route path="guardians" element={<AdminGuardiansPage />} />
        <Route path="fingerprint" element={<AdminFingerprintPage />} />
        <Route path="fleet" element={<AdminFleetPage />} />
        <Route path="drivers" element={<AdminDriversPage />} />
        <Route path="routes" element={<AdminRoutesPage />} />
        <Route path="assignments" element={<AdminAssignmentsPage />} />
        <Route path="trips" element={<AdminTripsPage />} />
        <Route path="boarding" element={<AdminBoardingPage />} />
        <Route path="live-map" element={<AdminLiveMapPage />} />
        <Route path="safety" element={<AdminSafetyPage />} />
        <Route path="notifications" element={<AdminNotificationsPage />} />
        <Route path="reports" element={<AdminReportsPage />} />
        {adminNavItems
          .filter(
            (item) =>
              item.to !== '/admin' &&
              item.to !== '/admin/students' &&
              item.to !== '/admin/guardians' &&
              item.to !== '/admin/fingerprint' &&
              item.to !== '/admin/fleet' &&
              item.to !== '/admin/drivers' &&
              item.to !== '/admin/routes' &&
              item.to !== '/admin/assignments' &&
              item.to !== '/admin/trips' &&
              item.to !== '/admin/boarding' &&
              item.to !== '/admin/live-map' &&
              item.to !== '/admin/safety' &&
              item.to !== '/admin/notifications' &&
              item.to !== '/admin/reports',
          )
          .map((item) => (
            <Route
              key={item.to}
              path={item.to.replace('/admin/', '')}
              element={
                <ModulePlaceholderPage
                  moduleKey={item.moduleKey}
                  title={item.label}
                  homeTo="/admin"
                />
              }
            />
          ))}
      </Route>

      <Route
        path="/driver"
        element={
          <RoleGuard role="driver">
            <MobileLayout role="driver" tabs={driverTabs} />
          </RoleGuard>
        }
      >
        <Route index element={<DriverHomePage />} />
        <Route path="trip" element={<DriverTripPage />} />
        <Route path="passengers" element={<DriverPassengersPage />} />
        <Route path="incidents" element={<DriverIncidentsPage />} />
        <Route path="history" element={<DriverHistoryPage />} />
        {driverTabs
          .filter(
            (tab) =>
              tab.to !== '/driver' &&
              tab.to !== '/driver/trip' &&
              tab.to !== '/driver/passengers' &&
              tab.to !== '/driver/incidents' &&
              tab.to !== '/driver/history',
          )
          .map((tab) => (
            <Route
              key={tab.to}
              path={tab.to.replace('/driver/', '')}
              element={
                <ModulePlaceholderPage
                  moduleKey={tab.moduleKey}
                  title={tab.label}
                  homeTo="/driver"
                />
              }
            />
          ))}
      </Route>

      <Route
        path="/parent"
        element={
          <RoleGuard role="parent">
            <MobileLayout role="parent" tabs={parentTabs} />
          </RoleGuard>
        }
      >
        <Route index element={<ParentHomePage />} />
        <Route path="children" element={<ParentChildrenPage />} />
        <Route path="map" element={<ParentBusMapPage />} />
        <Route path="notifications" element={<ParentNotificationsPage />} />
        <Route path="history" element={<ParentHistoryPage />} />
        {parentTabs
          .filter(
            (tab) =>
              tab.to !== '/parent' &&
              tab.to !== '/parent/children' &&
              tab.to !== '/parent/map' &&
              tab.to !== '/parent/notifications' &&
              tab.to !== '/parent/history',
          )
          .map((tab) => (
            <Route
              key={tab.to}
              path={tab.to.replace('/parent/', '')}
              element={
                <ModulePlaceholderPage
                  moduleKey={tab.moduleKey}
                  title={tab.label}
                  homeTo="/parent"
                />
              }
            />
          ))}
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
