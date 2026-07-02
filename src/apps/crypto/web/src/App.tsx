import { BrowserRouter } from 'react-router-dom'
import Sidebar from './components/Sidebar'
import RoutesConfig from './RoutesConfig'

const App = () => (
  <BrowserRouter>
    <div className="app-layout">
      <Sidebar />
      <main className="app-content">
        <RoutesConfig />
      </main>
    </div>
  </BrowserRouter>
)

export default App
