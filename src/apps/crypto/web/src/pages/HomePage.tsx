import { Link } from 'react-router-dom'

const HomePage = () => {
  return (
    <div className="app">
      <header className="app-header">
        <h1>数字货币</h1>
        <p className="app-subtitle">加密货币市场概览</p>
      </header>
      <main className="app-main">
        <Link to="/scanner" className="nav-card">
          <h2>🔍 市场扫描</h2>
          <p>执行技术指标扫描，发现交易机会</p>
        </Link>
        <Link to="/trading-journal" className="nav-card">
          <h2>📊 交易日志</h2>
          <p>记录交易、复盘分析、跟踪统计数据</p>
        </Link>
      </main>
    </div>
  )
}

export default HomePage
