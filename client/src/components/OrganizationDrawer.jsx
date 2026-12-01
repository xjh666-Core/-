import { Button, Drawer, Empty, Spin } from 'antd'
import {
  ApartmentOutlined,
  CloseOutlined,
  NodeIndexOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons'

function initialOf(name) {
  return (name || '员').slice(0, 1)
}

export default function OrganizationDrawer({ open, onClose, data, loading }) {
  const root = data?.root
  const departments = data?.departments || []

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width="min(1060px, 100vw)"
      closable={false}
      rootClassName="org-drawer"
      title={
        <div className="org-drawer-title">
          <span className="org-drawer-mark">
            <NodeIndexOutlined />
          </span>
          <div>
            <strong>组织架构</strong>
            <em>Organisation / 树状视图</em>
          </div>
        </div>
      }
      extra={
        <Button type="text" className="org-drawer-close" onClick={onClose}>
          <CloseOutlined />
          关闭
        </Button>
      }
    >
      {loading ? (
        <div className="org-drawer-loading">
          <Spin size="large" />
          <span>正在加载组织架构…</span>
        </div>
      ) : !root ? (
        <div className="org-drawer-loading">
          <Empty description="未获取到组织数据" />
        </div>
      ) : (
        <div className="org-drawer-body">
          <div className="org-summary">
            <div className="org-summary-copy">
              <span>ORGANIZATION MAP</span>
              <h2>{root.name}</h2>
              <p>{root.subtitle} · 从中心到部门再到每一位在岗成员</p>
            </div>
            <div className="org-summary-metrics">
              <div>
                <strong>{root.departmentCount}</strong>
                <span>组织部门</span>
              </div>
              <div>
                <strong>{root.memberCount}</strong>
                <span>在岗成员</span>
              </div>
              <div className="is-mine">
                <strong>{data.currentDepartmentName || '未归属'}</strong>
                <span>我的部门</span>
              </div>
            </div>
          </div>

          <div className="org-breadcrumb">
            <div>
              <span>组织架构</span>
              <i>/</i>
              <span>{root.name}</span>
              {data.currentDepartmentName && (
                <>
                  <i>/</i>
                  <strong>{data.currentDepartmentName}</strong>
                </>
              )}
            </div>
            <div className="org-legend">
              <span className="org-legend-dot" />
              蓝色标记为我的组织位置
              <span className="org-view-pill">
                <NodeIndexOutlined />
                树状视图
              </span>
            </div>
          </div>

          <div className="org-canvas-viewport">
            <div className="org-canvas">
              <div className="org-root-card">
                <span className="org-root-icon">
                  <ApartmentOutlined />
                </span>
                <div className="org-root-copy">
                  <strong>{root.name}</strong>
                  <span>{root.subtitle}</span>
                </div>
                <span className="org-count-badge">
                  <TeamOutlined />
                  {root.memberCount}
                </span>
              </div>

              <div className="org-tree">
                {departments.map((department) => (
                  <div
                    key={department.id}
                    className={`org-branch${department.isCurrent ? ' is-current' : ''}`}
                  >
                    <div className="org-dept-card">
                      <div className="org-dept-head">
                        <span className="org-dept-icon">
                          <ApartmentOutlined />
                        </span>
                        <div>
                          <strong>
                            {department.name}
                            {department.isCurrent && <em className="org-me-badge">我的部门</em>}
                          </strong>
                          <span>
                            {department.code} · {department.memberCount} 人
                          </span>
                        </div>
                      </div>
                      <div className={`org-manager${department.manager ? '' : ' is-empty'}`}>
                        {department.manager ? (
                          <>
                            <span className="org-manager-avatar">
                              {initialOf(department.manager.realName)}
                            </span>
                            <span>主管</span>
                            <strong>{department.manager.realName}</strong>
                          </>
                        ) : (
                          <span>主管未配置</span>
                        )}
                      </div>
                    </div>

                    <div className="org-member-column">
                      {department.members.length === 0 ? (
                        <div className="org-vacant">暂无在岗成员</div>
                      ) : (
                        department.members.map((member) => (
                          <div
                            key={`${department.id}-${member.id}`}
                            className={`org-person${member.isCurrent ? ' is-current' : ''}`}
                          >
                            <span className="org-person-avatar">
                              {member.isCurrent ? <UserOutlined /> : initialOf(member.realName)}
                            </span>
                            <div className="org-person-copy">
                              <strong>
                                {member.realName}
                                {member.isCurrent && <em className="org-me-badge">我</em>}
                              </strong>
                              <span>
                                {member.positionName}
                                {member.isPrimary ? ' · 主岗' : ''}
                              </span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="org-drawer-foot">
            <span>
              组织数据来自部门与岗位关系，当前共 {root.departmentCount} 个部门、{root.memberCount} 名成员。
            </span>
            <Button onClick={onClose}>返回个人中心</Button>
          </div>
        </div>
      )}
    </Drawer>
  )
}
