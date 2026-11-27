import { Navigate, Route, Routes } from 'react-router-dom'
import { adminNavItems, driverTabs, parentTabs } from './config/navigation'
import { RoleGuard } from './features/auth/RoleGuard'
import { AdminLayout } from './layouts/AdminLayout'
import { MobileLayout } from './layouts/MobileLayout'
import AdminOverviewPage from './pages/admin/AdminOverviewPage'
import DriverHomePage from './pages/driver/DriverHomePage'
import FoundationPage from './pages/FoundationPage'
import LoginPage from './pages/LoginPage'
import ModulePlaceholderPage from './pages/ModulePlaceholderPage'
import ParentHomePage from './pages/parent/ParentHomePage'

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
        {adminNavItems
          .filter((item) => item.to !== '/admin')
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
        {driverTabs
          .filter((tab) => tab.to !== '/driver')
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
        {parentTabs
          .filter((tab) => tab.to !== '/parent')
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
