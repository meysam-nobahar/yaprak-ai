import { ErrorBoundary } from '@/components/Common/ErrorBoundary'
import { lazy, Suspense, useEffect } from 'react'
import type { ComponentType } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Toaster } from '@/components/ui/sonner'
import { JourneyGuard } from '@/components/Layout/JourneyGuard'
import { PageFallback } from '@/components/Layout/PageFallback'
import { RouteEffects } from '@/components/Layout/RouteEffects'

const page = <K extends string>(loader: () => Promise<Record<K, ComponentType>>, name: K) =>
  lazy(() => loader().then((m) => ({ default: m[name] })))

const UploadRoomPage = page(() => import('./pages/customer/UploadRoomPage'), 'UploadRoomPage')
const AboutPage = page(() => import('./pages/customer/AboutPage'), 'AboutPage')
const ProfilePage = page(() => import('./pages/customer/ProfilePage'), 'ProfilePage')
const AccountPage = page(() => import('./pages/customer/AccountPage'), 'AccountPage')
const StudioPage = page(() => import('./pages/customer/StudioPage'), 'StudioPage')
const ResultPage = page(() => import('./pages/customer/ResultPage'), 'ResultPage')

const RequireAuth = page(() => import('@/components/Admin/AdminLayout'), 'RequireAuth')
const LoginPage = page(() => import('./pages/admin/LoginPage'), 'LoginPage')
const DashboardPage = page(() => import('./pages/admin/DashboardPage'), 'DashboardPage')
const CustomersPage = page(() => import('./pages/admin/CustomersPage'), 'CustomersPage')
const ConversationsPage = page(() => import('./pages/admin/ConversationsPage'), 'ConversationsPage')
const ProductsPage = page(() => import('./pages/admin/ProductsPage'), 'ProductsPage')
const TaxonomyPage = page(() => import('./pages/admin/TaxonomyPage'), 'TaxonomyPage')
const FabricsPage = page(() => import('./pages/admin/FabricsPage'), 'FabricsPage')
const CollectionsPage = page(() => import('./pages/admin/CollectionsPage'), 'CollectionsPage')
const ProjectsPage = page(() => import('./pages/admin/ProjectsPage'), 'ProjectsPage')
const AssistantPage = page(() => import('./pages/admin/AssistantPage'), 'AssistantPage')
const AdminAccountPage = page(() => import('./pages/admin/AdminAccountPage'), 'AdminAccountPage')
const BookingsPage = page(() => import('./pages/admin/BookingsPage'), 'BookingsPage')
const QuotesPage = page(() => import('./pages/admin/QuotesPage'), 'QuotesPage')
const PublicQuotePage = page(() => import('./pages/PublicQuotePage'), 'PublicQuotePage')
const HealthPage = page(() => import('./pages/admin/HealthPage'), 'HealthPage')
const TermsPage = page(() => import('./pages/customer/LegalPage'), 'TermsPage')
const PrivacyPage = page(() => import('./pages/customer/LegalPage'), 'PrivacyPage')
const AdminStudioPage = page(() => import('./pages/admin/StudioPage'), 'StudioPage')
const StudioEditorPage = page(() => import('./pages/admin/StudioEditorPage'), 'StudioEditorPage')
const SettingsPage = page(() => import('./pages/admin/SettingsPage'), 'SettingsPage')

/** The next steps are fetched while the customer looks at this one, so moving forward never shows a loading screen. */
function usePreloadJourney() {
  useEffect(() => {
    if (window.location.pathname.startsWith('/admin')) return
    const load = () => {
      void import('./pages/customer/UploadRoomPage')
      void import('./pages/customer/ProfilePage')
      void import('./pages/customer/StudioPage')
      void import('./pages/customer/ResultPage')
    }
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(load)
      return () => window.cancelIdleCallback(id)
    }
    const id = setTimeout(load, 800)
    return () => clearTimeout(id)
  }, [])
}

/** A crashing page shows a recoverable message instead of a white screen, and clears when the route changes. */
function RouteBoundary({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation()
  return <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>
}

function App() {
  usePreloadJourney()
  return (
    <BrowserRouter>
      <RouteEffects />
      <RouteBoundary><Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/" element={<Navigate to="/start" replace />} />
          <Route path="/start" element={<UploadRoomPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/taste" element={<JourneyGuard needs={['photo']}><ProfilePage /></JourneyGuard>} />
          <Route path="/profile" element={<Navigate to="/taste" replace />} />
          <Route path="/account" element={<AccountPage />} />
          {/* the suggestions and the studio became one step; old links land there */}
          <Route path="/recommendations" element={<Navigate to="/studio" replace />} />
          <Route path="/studio" element={<JourneyGuard needs={['photo', 'size']}><StudioPage /></JourneyGuard>} />
          <Route path="/result" element={<JourneyGuard needs={['result']}><ResultPage /></JourneyGuard>} />

          <Route path="/q/:token" element={<PublicQuotePage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/admin/login" element={<LoginPage />} />
          <Route path="/admin" element={<RequireAuth />}>
            <Route index element={<DashboardPage />} />
            <Route path="customers" element={<CustomersPage />} />
            <Route path="conversations" element={<ConversationsPage />} />
            <Route path="products" element={<ProductsPage />} />
            <Route path="taxonomy" element={<TaxonomyPage />} />
            <Route path="fabrics" element={<FabricsPage />} />
            <Route path="collections" element={<CollectionsPage />} />
            <Route path="projects" element={<ProjectsPage />} />
            <Route path="studio" element={<AdminStudioPage />} />
            <Route path="studio/:id" element={<StudioEditorPage />} />
            <Route path="quotes" element={<QuotesPage />} />
            <Route path="bookings" element={<BookingsPage />} />
            <Route path="health" element={<HealthPage />} />
            <Route path="assistant" element={<AssistantPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="account" element={<AdminAccountPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/start" replace />} />
        </Routes>
      </Suspense></RouteBoundary>
      <Toaster />
    </BrowserRouter>
  )
}

export default App
