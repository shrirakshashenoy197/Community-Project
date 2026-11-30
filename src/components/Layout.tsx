import React, { useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  BookMarked,
  BookOpen,
  FileText,
  Home,
  Info,
  Library,
  Menu,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { NavPage } from '../types/library';

interface NavItem {
  id: NavPage;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Home / Dashboard', icon: Home },
  { id: 'catalogue', label: 'Book Catalogue', icon: BookOpen },
  { id: 'book-details', label: 'Book Details', icon: FileText },
  { id: 'issue-return', label: 'Issue & Return', icon: BookMarked },
  { id: 'exchange', label: 'Book Exchange', icon: ArrowLeftRight },
  { id: 'students', label: 'Students / Members', icon: Users },
  { id: 'admin', label: 'Admin Dashboard', icon: ShieldCheck },
  { id: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
  { id: 'about', label: 'About the Library', icon: Info },
];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    activePage,
    navigateTo,
    isDemoAdmin,
    setDemoAdmin,
    catalogueSearch,
    setCatalogueSearch,
  } = useLibrary();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((item) => item.id === activePage) || NAV_ITEMS[0];

  const handleNavClick = (page: NavPage) => {
    navigateTo(page);
    setMobileMenuOpen(false);
  };

  const handleQuickSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigateTo('catalogue', { search: catalogueSearch });
  };

  return (
    <div className="flex min-h-screen bg-[#FAF8F4] text-[#102036]">
      {/* Desktop Sidebar */}
      <aside className="hidden print:hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-[#0B1A33] lg:bg-[#0F2342] lg:text-slate-100">
        <div className="border-b border-white/10 px-5 py-5">
          <button
            type="button"
            onClick={() => handleNavClick('dashboard')}
            className="flex w-full items-start gap-3 text-left focus-visible:outline-2 focus-visible:outline-[#2DD4BF]"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0D7377] text-white">
              <Library className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="font-serif text-base font-bold leading-tight text-white">
                St. Dominic&apos;s
              </p>
              <p className="text-xs font-medium text-teal-200">Digital Library</p>
              <p className="mt-0.5 text-[11px] text-slate-300">Bantwal, Karnataka</p>
            </div>
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-150 whitespace-nowrap ${
                  active
                    ? 'bg-[#0D7377] text-white shadow-sm'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4">
          <div className="rounded-lg border border-white/15 bg-white/5 p-3">
            <p className="text-xs font-medium text-slate-200">
              {isDemoAdmin ? 'Librarian / Admin View' : 'Student / Reader View'}
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-slate-300">
              Demo access switch for school presentation
            </p>
            <button
              type="button"
              onClick={() => setDemoAdmin(!isDemoAdmin)}
              className={`mt-2.5 w-full rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                isDemoAdmin
                  ? 'bg-white text-[#0F2342] hover:bg-slate-100'
                  : 'bg-[#0D7377] text-white hover:bg-[#0F888D]'
              }`}
            >
              {isDemoAdmin ? 'Exit Demo Admin' : 'Enable Demo Admin'}
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden print:hidden">
          <div
            className="fixed inset-0 bg-[#0F2342]/50 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-[#0F2342] text-slate-100 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0D7377] text-white">
                  <Library className="h-4 w-4" />
                </div>
                <div>
                  <p className="font-serif text-sm font-bold text-white">St. Dominic&apos;s</p>
                  <p className="text-[11px] text-teal-200">Digital Library</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-md p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Mobile navigation">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#0D7377] text-white'
                        : 'text-slate-200 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="border-t border-white/10 p-4">
              <button
                type="button"
                onClick={() => {
                  setDemoAdmin(!isDemoAdmin);
                  setMobileMenuOpen(false);
                }}
                className="w-full rounded-lg bg-[#0D7377] px-4 py-2 text-xs font-medium text-white hover:bg-[#0F888D]"
              >
                {isDemoAdmin ? 'Exit Demo Admin Mode' : 'Enable Demo Admin Mode'}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 border-b border-[#E6E1D6] bg-white/95 backdrop-blur-sm print:hidden">
          <div className="flex h-14 items-center justify-between gap-4 px-4 sm:px-6 lg:h-16 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E6E1D6] bg-white text-[#0F2342] hover:bg-[#FAF8F4] lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate font-serif text-base font-bold text-[#0F2342] sm:text-lg">
                  {currentNav.label}
                </h1>
              </div>
            </div>

            <form
              onSubmit={handleQuickSearchSubmit}
              className="hidden max-w-sm flex-1 md:flex"
            >
              <div className="relative w-full">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={catalogueSearch}
                  onChange={(e) => setCatalogueSearch(e.target.value)}
                  placeholder="Search book title, author, DDC, or accession..."
                  aria-label="Quick search library catalogue"
                  className="w-full rounded-lg border border-[#DCD6C8] bg-[#FAF8F4] py-1.5 pl-9 pr-3 text-sm text-[#102036] placeholder:text-slate-400 focus:border-[#0D7377] focus:bg-white focus:outline-none"
                />
              </div>
            </form>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => navigateTo('admin')}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isDemoAdmin
                    ? 'border-[#0D7377] bg-[#EEF6F6] text-[#0D7377]'
                    : 'border-[#DCD6C8] bg-white text-[#0F2342] hover:bg-[#FAF8F4]'
                }`}
              >
                {isDemoAdmin ? 'Librarian Mode Active' : 'Admin Desk'}
              </button>
            </div>
          </div>
        </header>

        {/* Page Viewport */}
        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 lg:px-8 print:max-w-none print:p-0">
          {children}
        </main>

        {/* Quiet Institutional Footer */}
        <footer className="border-t border-[#E6E1D6] bg-white px-4 py-4 text-xs text-slate-500 sm:px-6 lg:px-8 print:hidden">
          <div className="mx-auto flex max-w-[1280px] flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">
            <p>
              St. Dominic&apos;s Digital Library · St. Dominic&apos;s School, Bantwal, Karnataka · Discover. Read. Share.
            </p>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => navigateTo('about')}
                className="font-medium text-[#0D7377] hover:underline"
              >
                About Digitization
              </button>
              <button
                type="button"
                onClick={() => navigateTo('catalogue')}
                className="font-medium text-[#0F2342] hover:underline"
              >
                Browse Catalogue
              </button>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};
