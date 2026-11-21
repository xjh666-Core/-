import { Card, Empty, Typography, Space, Tag } from 'antd'

const { Title, Paragraph } = Typography

/**
 * 占位页：任何还没开发的菜单都先落到这里。
 * 开发步骤：
 * 1. 在 src/pages/ 下新建页面组件（如 pages/project/ProjectList.jsx）
 * 2. 在 src/router/index.jsx 中把对应路由的 Placeholder 换成新组件
 */
export default function Placeholder({ title }) {
  return (
    <div className="page-wrap">
      <div className="page-title-block">
        <Title level={4} style={{ margin: 0 }}>
          {title}
        </Title>
        <Paragraph type="secondary" style={{ margin: '6px 0 0' }}>
          页面尚未开发，当前为该模块的占位入口
        </Paragraph>
      </div>

      <Card bordered={false}>
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={
            <Space direction="vertical" size={4}>
              <span>「{title}」页面待开发</span>
              <Tag color="blue">src/pages/ 下新建组件后替换路由</Tag>
            </Space>
          }
        />
      </Card>
    </div>
  )
}
