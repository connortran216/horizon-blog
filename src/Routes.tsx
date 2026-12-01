import { lazy, Suspense } from 'react'
import { Routes as RouterRoutes, Route } from 'react-router-dom'
import { LoadingScreen } from './core'
import ProtectedRoute from './components/ProtectedRoute'

const Home = lazy(() => import('./pages/Home'))
const Blog = lazy(() => import('./pages/Blog'))
const Contact = lazy(() => import('./pages/Contact'))
const About = lazy(() => import('./pages/About'))
const Write = lazy(() => import('./pages/Write'))
const Cv = lazy(() => import('./pages/Cv'))
const Login = lazy(() => import('./pages/Login'))
const Register = lazy(() => import('./pages/Register'))
const LoginCallback = lazy(() => import('./features/auth/pages/LoginCallbackPage'))
const OAuthAuthorize = lazy(() => import('./pages/OAuthAuthorize'))
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'))
const ResetPassword = lazy(() => import('./pages/ResetPassword'))
const VerifyEmail = lazy(() => import('./pages/VerifyEmail'))
const AuthorArchive = lazy(() => import('./pages/AuthorArchive'))
const Tag = lazy(() => import('./pages/Tag'))
const Topic = lazy(() => import('./pages/Topic'))
const BlogEditor = lazy(() => import('./pages/BlogEditor'))
const ImportPost = lazy(() => import('./pages/ImportPost'))
const PublishBlog = lazy(() => import('./pages/PublishBlog'))
const Published = lazy(() => import('./pages/Published'))
const Profile = lazy(() => import('./pages/Profile'))
const BlogDetail = lazy(() => import('./pages/BlogDetail'))
const ProfileBlogDetail = lazy(() => import('./pages/ProfileBlogDetail'))
const Analytics = lazy(() => import('./pages/Analytics'))
const BlogAnalytics = lazy(() => import('./pages/BlogAnalytics'))
const Notifications = lazy(() => import('./pages/Notifications'))
const McpConnections = lazy(() => import('./pages/McpConnections'))
const Series = lazy(() => import('./pages/Series'))
const SeriesIndex = lazy(() => import('./pages/SeriesIndex'))
const ManageSeries = lazy(() => import('./pages/ManageSeries'))
const NotFound = lazy(() => import('./features/errors/pages/NotFoundPage'))
const AccessManagement = lazy(
  () => import('./features/access-management/pages/AccessManagementPage'),
)
const TopicAdmin = lazy(() => import('./pages/TopicAdmin'))

const Routes = () => {
  return (
    <Suspense
      fallback={
        <LoadingScreen
          label="Loading page"
          description="Preparing the next reading surface."
          minH="50vh"
        />
      }
    >
      <RouterRoutes>
        <Route path="/" element={<Home />} />
        <Route path="/blog" element={<Blog />} />
        <Route path="/blog/:id" element={<BlogDetail />} />
        <Route path="/series" element={<SeriesIndex />} />
        <Route path="/series/:slug" element={<Series />} />
        <Route path="/authors/:authorName" element={<AuthorArchive />} />
        <Route path="/tags/:tag" element={<Tag />} />
        <Route path="/topics/:topic" element={<Topic />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/about" element={<About />} />
        <Route path="/write" element={<Write />} />
        <Route path="/cv" element={<Cv />} />
        <Route path="/login" element={<Login />} />
        <Route path="/login/callback" element={<LoginCallback />} />
        <Route path="/oauth/authorize" element={<OAuthAuthorize />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route
          path="/blog-editor"
          element={
            <ProtectedRoute requiredPermission="content:manage:own">
              <BlogEditor />
            </ProtectedRoute>
          }
        />
        <Route
          path="/blog-editor/import"
          element={
            <ProtectedRoute requiredPermission="content:manage:own">
              <ImportPost />
            </ProtectedRoute>
          }
        />
        <Route
          path="/blog-editor/publish"
          element={
            <ProtectedRoute requiredPermission="content:manage:own">
              <PublishBlog />
            </ProtectedRoute>
          }
        />
        <Route
          path="/blog-editor/published"
          element={
            <ProtectedRoute requiredPermission="content:manage:own">
              <Published />
            </ProtectedRoute>
          }
        />
        <Route
          path="/series/manage"
          element={
            <ProtectedRoute requiredPermission="content:manage:own">
              <ManageSeries />
            </ProtectedRoute>
          }
        />
        {/*
          Profile is self-service: every signed-in person, member included, has
          a profile to manage, so the gate here is authentication and nothing
          more. The authoring controls inside it are gated one by one on
          `content:manage:own` (see `ProfileHeaderCard`), which is where a
          member's missing permission is supposed to show.
        */}
        <Route
          path="/profile/:username"
          element={
            <ProtectedRoute>
              <Profile />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile/:username/ai-agents"
          element={
            <ProtectedRoute>
              <McpConnections />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile/:username/blog/:id"
          element={
            <ProtectedRoute>
              <ProfileBlogDetail />
            </ProtectedRoute>
          }
        />
        <Route
          path="/analytics"
          element={
            <ProtectedRoute requiredPermission="analytics:read:own">
              <Analytics />
            </ProtectedRoute>
          }
        />
        <Route
          path="/analytics/blog/:id"
          element={
            <ProtectedRoute requiredPermission="analytics:read:own">
              <BlogAnalytics />
            </ProtectedRoute>
          }
        />
        <Route
          path="/notifications"
          element={
            <ProtectedRoute>
              <Notifications />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/access"
          element={
            <ProtectedRoute requiredPermission="roles:assign">
              <AccessManagement />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/topics"
          element={
            <ProtectedRoute requiredPermission="taxonomy:manage">
              <TopicAdmin />
            </ProtectedRoute>
          }
        />
        {/*
          Last, and a real route rather than a redirect: an unknown address kept
          matching nothing at all, which rendered an empty `main` between the
          navbar and the footer. A redirect to the home page would hide the same
          problem by pretending the reader asked for something else.
        */}
        <Route path="*" element={<NotFound />} />
      </RouterRoutes>
    </Suspense>
  )
}

export default Routes
