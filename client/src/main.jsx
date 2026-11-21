import React from 'react'
import ReactDOM from 'react-dom/client'
import { ConfigProvider, App as AntdApp } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import dayjs from 'dayjs'
import 'dayjs/locale/zh-cn'
import App from './App'
import './styles/global.css'

dayjs.locale('zh-cn')

// 全局主题：主色、圆角、深色侧边栏
ReactDOM.createRoot(document.getElementById('root')).render(
  <ConfigProvider
    locale={zhCN}
    theme={{
      token: {
        colorPrimary: '#2f6bff',
        borderRadius: 8,
        fontSize: 14,
        colorBgLayout: '#f0f4fa',
      },
      components: {
        Layout: { headerBg: '#ffffff', siderBg: '#0a1c33' },
        Menu: {
          darkItemBg: 'transparent',
          darkSubMenuItemBg: 'transparent',
          darkItemSelectedBg: '#1b5ede',
          darkItemColor: 'rgba(226,236,255,0.72)',
          darkItemSelectedColor: '#ffffff',
          itemHeight: 46,
        },
        Card: { borderRadiusLG: 12 },
        Table: { headerBg: '#f7f9fc', headerColor: '#1f2d3d' },
      },
    }}
  >
    <AntdApp>
      <App />
    </AntdApp>
  </ConfigProvider>,
)
