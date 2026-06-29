import { Routes, Route, Navigate } from 'react-router-dom'
import ScannerPage from './pages/ScannerPage'
import HomePage from './pages/HomePage'

const RoutesConfig = () => (
  <Routes>
    <Route path="/" element={<HomePage />} />
    <Route path="/scanner" element={<ScannerPage />} />
    <Route path="*" element={<Navigate to="/scanner" replace />} />
  </Routes>
)

export default RoutesConfig
