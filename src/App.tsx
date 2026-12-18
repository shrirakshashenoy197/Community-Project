/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { ConfirmDialog } from './components/ConfirmDialog';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { ToastContainer } from './components/ToastContainer';
import { AuthProvider } from './context/AuthContext';
import { LibraryProvider, useLibrary } from './context/LibraryContext';
import { AboutPage } from './pages/AboutPage';
import { AdminPage } from './pages/AdminPage';
import { BookDetailsPage } from './pages/BookDetailsPage';
import { BookExchangePage } from './pages/BookExchangePage';
import { CataloguePage } from './pages/CataloguePage';
import { DashboardPage } from './pages/DashboardPage';
import { IssueReturnPage } from './pages/IssueReturnPage';
import { LibraryAccessionListPage } from './pages/LibraryAccessionListPage';
import { ReportsPage } from './pages/ReportsPage';
import { StudentsPage } from './pages/StudentsPage';

const ActivePageRouter: React.FC = () => {
  const { activePage } = useLibrary();

  switch (activePage) {
    case 'dashboard':
      return <DashboardPage />;
    case 'catalogue':
      return <CataloguePage />;
    case 'accession-register':
      return <LibraryAccessionListPage />;
    case 'book-details':
      return <BookDetailsPage />;
    case 'issue-return':
      return <IssueReturnPage />;
    case 'exchange':
      return <BookExchangePage />;
    case 'students':
      return <StudentsPage />;
    case 'admin':
      return <AdminPage />;
    case 'reports':
      return <ReportsPage />;
    case 'about':
      return <AboutPage />;
    default:
      return <DashboardPage />;
  }
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <LibraryProvider>
          <Layout>
            <ActivePageRouter />
          </Layout>
          <ToastContainer />
          <ConfirmDialog />
        </LibraryProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
