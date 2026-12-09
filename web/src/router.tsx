import { createRootRoute, createRoute, createRouter, Outlet, redirect } from '@tanstack/react-router'
import { LandingLayout } from './components/LandingLayout'
import { AppLayout } from './components/AppLayout'
import { AdminLayout } from './components/AdminLayout'
import { LandingPage } from './routes/Landing'
import { AppEarnPage } from './routes/AppEarn'
import { AppConvertPage } from './routes/AppConvert'
import { AppStakePage } from './routes/AppStake'
import { AppPortfolioPage } from './routes/AppPortfolio'
import { AdminLoginPage } from './routes/AdminLogin'
import { AdminAssetsPage } from './routes/AdminAssets'
import { AdminNetworksPage } from './routes/AdminNetworks'
import { AdminVaultsPage } from './routes/AdminVaults'
import { AdminPagesPage } from './routes/AdminPages'
import { AdminPageEditPage } from './routes/AdminPageEdit'
import { NotFound } from './routes/NotFound'
import { AboutPage, TermsPage } from './routes/About'
import { fetchMe, queryClient } from './api'

const rootRoute = createRootRoute({ component: Outlet, notFoundComponent: NotFound })

const landing = createRoute({ getParentRoute: () => rootRoute, id: 'landing', component: LandingLayout })
const home = createRoute({ getParentRoute: () => landing, path: '/', component: LandingPage })
const about = createRoute({ getParentRoute: () => landing, path: '/about', component: AboutPage })
const terms = createRoute({ getParentRoute: () => landing, path: '/terms', component: TermsPage })

const app = createRoute({ getParentRoute: () => rootRoute, path: '/app', component: AppLayout })
const appIndex = createRoute({ getParentRoute: () => app, path: '/', beforeLoad: () => { throw redirect({ to: '/app/earn' }) } })
const earn = createRoute({ getParentRoute: () => app, path: '/earn', component: AppEarnPage })
const convert = createRoute({ getParentRoute: () => app, path: '/convert', component: AppConvertPage })
const stake = createRoute({ getParentRoute: () => app, path: '/stake', component: AppStakePage })
const portfolio = createRoute({ getParentRoute: () => app, path: '/portfolio', component: AppPortfolioPage })

const adminLogin = createRoute({ getParentRoute: () => rootRoute, path: '/admin', component: AdminLoginPage })
const adminArea = createRoute({
  getParentRoute: () => rootRoute, id: 'admin-area', component: AdminLayout,
  // Only signed-in admins get past here; the API checks the session cookie again on every call.
  beforeLoad: async () => {
    try { await queryClient.ensureQueryData({ queryKey: ['admin', 'me'], queryFn: fetchMe }) }
    catch { throw redirect({ to: '/admin' }) }
  },
})
const adminAssets = createRoute({ getParentRoute: () => adminArea, path: '/admin/assets', component: AdminAssetsPage })
const adminNetworks = createRoute({ getParentRoute: () => adminArea, path: '/admin/networks', component: AdminNetworksPage })
const adminVaults = createRoute({ getParentRoute: () => adminArea, path: '/admin/vaults', component: AdminVaultsPage })
const adminPages = createRoute({ getParentRoute: () => adminArea, path: '/admin/pages', component: AdminPagesPage })
const adminPageEdit = createRoute({ getParentRoute: () => adminArea, path: '/admin/pages/$pageId', component: AdminPageEditPage })

const routeTree = rootRoute.addChildren([
  landing.addChildren([home, about, terms]),
  app.addChildren([appIndex, earn, convert, stake, portfolio]),
  adminLogin,
  adminArea.addChildren([adminPages, adminPageEdit, adminAssets, adminNetworks, adminVaults]),
])

export const router = createRouter({ routeTree, defaultPreload: 'intent', scrollRestoration: true })

declare module '@tanstack/react-router' {
  interface Register { router: typeof router }
}
