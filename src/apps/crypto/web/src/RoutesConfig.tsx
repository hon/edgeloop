import { Routes, Route, Navigate } from 'react-router-dom'
import ScannerPage from './pages/ScannerPage'
import HomePage from './pages/HomePage'
import TradingJournalPage from './pages/trading-journal/TradingJournalPage'
import TradingLedgerPage from './pages/trading-ledger/TradingLedgerPage'
import TradingHistoryPage from './pages/trading-history/TradingHistoryPage'
import StrategyListPage from './pages/strategies/StrategyListPage'
import StrategyCreatePage from './pages/strategies/StrategyCreatePage'
import StrategyEditPage from './pages/strategies/StrategyEditPage'
import PretradeTemplateListPage from './pages/pretrade-check/PretradeTemplateListPage'
import PretradeTemplateCreatePage from './pages/pretrade-check/PretradeTemplateCreatePage'
import PretradeCheckListPage from './pages/pretrade-check/PretradeCheckListPage'
import PretradeCheckDetailPage from './pages/pretrade-check/PretradeCheckDetailPage'
import PretradeCheckFormPage from './pages/pretrade-check/PretradeCheckFormPage'
import SummaryTemplateListPage from './pages/summary/SummaryTemplateListPage'
import SummaryTemplateEditorPage from './pages/summary/SummaryTemplateEditorPage'
import RoundTripSummaryFormPage from './pages/summary/RoundTripSummaryFormPage'
import SummaryListPage from './pages/summary/SummaryListPage'
import SummaryDetailPage from './pages/summary/SummaryDetailPage'

const RoutesConfig = () => (
  <Routes>
    <Route path="/" element={<HomePage />} />
    <Route path="/scanner" element={<ScannerPage />} />
    <Route path="/trading-journal" element={<TradingJournalPage />} />
    <Route path="/trading-journal/ledger" element={<TradingLedgerPage />} />
    <Route path="/trading-journal/list" element={<TradingHistoryPage />} />
    <Route path="/strategies" element={<StrategyListPage />} />
    <Route path="/strategies/create" element={<StrategyCreatePage />} />
    <Route path="/strategies/:id/edit" element={<StrategyEditPage />} />
    <Route path="/pretrade-check/templates" element={<PretradeTemplateListPage />} />
    <Route path="/pretrade-check/templates/create" element={<PretradeTemplateCreatePage />} />
    <Route path="/pretrade-check/templates/:id/edit" element={<PretradeTemplateCreatePage />} />
    <Route path="/pretrade-check/checks/create" element={<PretradeCheckFormPage />} />
    <Route path="/pretrade-check/checks/:id/edit" element={<PretradeCheckFormPage />} />
    <Route path="/pretrade-check/checks" element={<PretradeCheckListPage />} />
    <Route path="/pretrade-check/checks/:id" element={<PretradeCheckDetailPage />} />
    <Route path="/summary/templates" element={<SummaryTemplateListPage />} />
    <Route path="/summary/templates/create" element={<SummaryTemplateEditorPage />} />
    <Route path="/summary/templates/:id/edit" element={<SummaryTemplateEditorPage />} />
    <Route path="/summary/create" element={<RoundTripSummaryFormPage />} />
    <Route path="/summary/:id/edit" element={<RoundTripSummaryFormPage />} />
    <Route path="/summary" element={<SummaryListPage />} />
    <Route path="/summary/:id" element={<SummaryDetailPage />} />
    <Route path="*" element={<Navigate to="/scanner" replace />} />
  </Routes>
)

export default RoutesConfig
