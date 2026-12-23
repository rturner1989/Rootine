import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MotionConfig } from 'motion/react'
import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { shouldRetryQuery } from './api/queryRetry'
import MinWidthNotice from './components/MinWidthNotice'
import ProtectedRoute from './components/ProtectedRoute'
import Spinner from './components/ui/Spinner'
import { AddPlantProvider } from './context/AddPlantContext'
import { AddSpaceProvider } from './context/AddSpaceContext'
import { AuthProvider } from './context/AuthContext'
import { NotificationsProvider } from './context/NotificationsContext'
import { SearchDialogProvider } from './context/SearchDialogContext'
import { ToastProvider } from './context/ToastContext'
import AppLayout from './layouts/AppLayout'
import AuthLayout from './layouts/AuthLayout'
import OnboardingLayout from './layouts/OnboardingLayout'
import { Encyclopedia, House, Journal, Me, Plant, SpeciesDetail, Today } from './pages/appPages'

const NotFound = lazy(() => import('./pages/NotFound'))
const Login = lazy(() => import('./pages/auth/Login'))
const Register = lazy(() => import('./pages/auth/Register'))
const ForgotPassword = lazy(() => import('./pages/auth/ForgotPassword'))
const ResetPassword = lazy(() => import('./pages/auth/ResetPassword'))
const Welcome = lazy(() => import('./pages/Welcome'))

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 1000 * 60 * 2, retry: shouldRetryQuery },
  },
})

function RouteFallback() {
  return (
    <div className="flex items-center justify-center min-h-dvh">
      <Spinner />
    </div>
  )
}

function ProtectedAppLayout() {
  return (
    <ProtectedRoute>
      <AppLayout />
    </ProtectedRoute>
  )
}

// Reduced motion is applied once here: under the OS setting Motion snaps
// every transform, size and layout animation and keeps opacity fades. A
// component reads useReducedMotionConfig only when a snap would still show,
// like an exit that jumps before it fades (utils/motion.ts fadeOnly).
export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <MinWidthNotice />
        <ToastProvider>
          <AuthProvider>
            <NotificationsProvider>
              <AddPlantProvider>
                <AddSpaceProvider>
                  <SearchDialogProvider>
                    <BrowserRouter>
                      <Suspense fallback={<RouteFallback />}>
                        <Routes>
                          <Route element={<AuthLayout />}>
                            <Route path="/login" element={<Login />} />
                            <Route path="/register" element={<Register />} />
                            <Route path="/forgot-password" element={<ForgotPassword />} />
                            <Route path="/reset-password/:token" element={<ResetPassword />} />
                          </Route>

                          <Route element={<OnboardingLayout />}>
                            <Route
                              path="/welcome/:step?"
                              element={
                                <ProtectedRoute requireOnboarded={false}>
                                  <Welcome />
                                </ProtectedRoute>
                              }
                            />
                          </Route>

                          <Route element={<ProtectedAppLayout />}>
                            <Route index element={<Today />} />

                            <Route path="house" element={<House />} />
                            <Route path="plants/:id" element={<Plant />} />
                            <Route path="journal" element={<Journal />} />
                            <Route path="encyclopedia" element={<Encyclopedia />} />
                            <Route path="encyclopedia/species/:id" element={<SpeciesDetail />} />
                            <Route path="me" element={<Me />} />
                          </Route>

                          <Route path="*" element={<NotFound />} />
                        </Routes>
                      </Suspense>
                    </BrowserRouter>
                  </SearchDialogProvider>
                </AddSpaceProvider>
              </AddPlantProvider>
            </NotificationsProvider>
          </AuthProvider>
        </ToastProvider>
      </MotionConfig>
    </QueryClientProvider>
  )
}
