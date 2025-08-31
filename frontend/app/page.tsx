import { ThemeToggle } from './components/ThemeToggle'
import AppTabs from './components/AppTabs'

export default function Home() {
  return (
    <main className="min-h-screen">
      {/* Floating Theme Toggle */}
      <div className="fixed top-6 right-6 z-50">
        <div className="glass rounded-2xl p-2 border border-white/20 shadow-xl">
          <ThemeToggle />
        </div>
      </div>

      {/* Main Content */}
      <AppTabs />

      {/* Footer */}
      <footer className="relative mt-24 py-12 border-t border-slate-200/50 dark:border-slate-700/50">
        <div className="max-w-4xl mx-auto px-6 text-center space-y-4">
          <div className="flex items-center justify-center gap-2 text-slate-600 dark:text-slate-400">
            <span className="text-2xl">⚡</span>
            <span className="font-medium">Powered by CADQuery & AI</span>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-500">
            Transform your imagination into precision-engineered 3D models
          </p>
        </div>
      </footer>
    </main>
  )
}
