/**
 * Core module exports
 * Central export point for all core functionality
 */

// Types
export * from './types/common.types'
export * from './types/blog.types'
export * from './types/topic.types'
export * from './types/auth.types'
export * from './types/profile.types'
export * from './authorization/authorization'

// Services
export * from './services/api.service'
export * from './services/auth.service'
export * from './services/profile.service'

// DI Container
export * from './di/container'

// Utils
export * from './utils/blog.utils'
export * from './utils/error.utils'
export * from './utils/heading.utils'
export * from './utils/markdown-preview.utils'
export * from './utils/public-post-code.mjs'
export * from './utils/public-author-code.mjs'
export * from './utils/public-tag-path.mjs'
export * from './utils/public-topic-path.mjs'
export * from './utils/post-language.mjs'
export * from './utils/language-priority'
export * from './utils/language-priority.storage'

// Components
export * from './components/ErrorBoundary'

// Animations
export * from '../components/core/animations/MotionWrapper'
export * from '../components/core/animations/AnimatedButton'
export * from '../components/core/animations/AnimatedCard'
export * from '../components/core/animations/Glassmorphism'
export * from '../components/core/animations/LoadingState'
export * from '../components/core/animations/ShimmerLoader'
export * from '../components/core/animations/BlogDetailAnimations'
export * from '../components/core/animations/Accessibility'
