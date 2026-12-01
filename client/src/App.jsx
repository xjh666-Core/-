import { BrowserRouter } from 'react-router-dom'
import { App as AntdApp } from 'antd'
import AppRoutes from './router'

export default function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AntdApp>
        <AppRoutes />
      </AntdApp>
    </BrowserRouter>
  )
}
