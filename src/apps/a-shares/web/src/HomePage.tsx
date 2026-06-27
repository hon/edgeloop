import { Link } from 'react-router-dom'

const HomePage = () => {
  return (
    <div className="app">
      <header className="app-header">
        <h1>A股</h1>
        <p className="app-subtitle">A股市场概览</p>
      </header>
      <main className="app-main">
        <Link to="/scanner" className="nav-card">
          <h2>🔍 市场扫描</h2>
          <p>执行技术指标扫描，发现交易机会</p>
        </Link>
      </main>
    </div>
  )
}

export default HomePage
