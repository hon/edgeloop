import { Routes, Route, Navigate } from 'react-router-dom'
import ScannerPage from './pages/ScannerPage'
import HomePage from './pages/HomePage'
import TradingJournalPage from './pages/trading-journal/TradingJournalPage'
import TradingLedgerPage from './pages/trading-ledger/TradingLedgerPage'
import TradingHistoryPage from './pages/trading-history/TradingHistoryPage'

const RoutesConfig = () => (
  <Routes>
    <Route path="/" element={<HomePage />} />
    <Route path="/scanner" element={<ScannerPage />} />
    <Route path="/trading-journal" element={<TradingJournalPage />} />
    <Route path="/trading-journal/ledger" element={<TradingLedgerPage />} />
    <Route path="/trading-journal/list" element={<TradingHistoryPage />} />
    <Route path="*" element={<Navigate to="/scanner" replace />} />
  </Routes>
)

export default RoutesConfig
