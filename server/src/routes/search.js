const express = require('express')
const { Op } = require('sequelize')
const { Project, ProjectTask, ProjectIssue, Customer, SysUser } = require('../models')
const { ok } = require('../utils/response')
const { hasPermission } = require('../utils/permissions')

const router = express.Router()

const PROJECT_STATUS = {
  DRAFT: '草稿',
  PENDING: '待启动',
  IN_PROGRESS: '进行中',
  PAUSED: '已暂停',
  COMPLETED: '已完成',
  CLOSED: '已关闭',
}

const TASK_STATUS = {
  NOT_STARTED: '未开始',
  IN_PROGRESS: '进行中',
  COMPLETED: '已完成',
  BLOCKED: '受阻',
  CANCELLED: '已取消',
}

const ISSUE_STATUS = {
  OPEN: '待指派',
  ASSIGNED: '已指派',
  PROCESSING: '处理中',
  PENDING_VERIFY: '待验证',
  CLOSED: '已关闭',
}

/**
 * 顶栏全局搜索
 * 按当前账号拥有的菜单权限返回项目、任务、问题、客户四类结果。
 */
router.get('/', async (req, res, next) => {
  try {
    const keyword = String(req.query.keyword || '').trim()
    if (keyword.length < 1) {
      return ok(res, { keyword: '', total: 0, groups: [] })
    }

    const like = `%${keyword}%`
    const [canProject, canTask] = await Promise.all([
      hasPermission(req, 'menu:project'),
      hasPermission(req, 'menu:task'),
    ])

    const groups = []
    let total = 0

    if (canProject) {
      const projects = await Project.findAll({
        where: {
          [Op.or]: [
            { project_code: { [Op.like]: like } },
            { project_name: { [Op.like]: like } },
            { contract_no: { [Op.like]: like } },
          ],
        },
        attributes: ['id', 'project_code', 'project_name', 'project_status', 'planned_delivery_date'],
        include: [{ model: Customer, as: 'customer', attributes: ['id', 'customer_name'], required: false }],
        order: [['updated_at', 'DESC']],
        limit: 5,
      })

      const items = projects.map((p) => ({
        key: `project-${p.id}`,
        type: 'project',
        typeName: '项目',
        title: p.project_name,
        subtitle: `${p.project_code} · ${p.customer?.customer_name || '客户待维护'}`,
        tag: PROJECT_STATUS[p.project_status] || p.project_status,
        path: `/project/${p.id}`,
      }))
      total += items.length
      if (items.length) groups.push({ key: 'projects', title: '项目', items })

      const customers = await Customer.findAll({
        where: {
          [Op.or]: [
            { customer_name: { [Op.like]: like } },
            { customer_code: { [Op.like]: like } },
            { contact_person: { [Op.like]: like } },
          ],
        },
        attributes: ['id', 'customer_code', 'customer_name', 'contact_person', 'contact_phone'],
        order: [['id', 'ASC']],
        limit: 4,
      })
      const customerItems = customers.map((c) => ({
        key: `customer-${c.id}`,
        type: 'customer',
        typeName: '客户',
        title: c.customer_name,
        subtitle: `${c.customer_code} · ${c.contact_person || '联系人未维护'}${c.contact_phone ? ` · ${c.contact_phone}` : ''}`,
        tag: '客户档案',
        path: `/project?keyword=${encodeURIComponent(c.customer_name)}`,
      }))
      total += customerItems.length
      if (customerItems.length) groups.push({ key: 'customers', title: '客户', items: customerItems })
    }

    if (canTask) {
      const tasks = await ProjectTask.findAll({
        where: {
          is_deleted: 0,
          [Op.or]: [
            { task_name: { [Op.like]: like } },
            { task_code: { [Op.like]: like } },
          ],
        },
        attributes: ['id', 'project_id', 'task_code', 'task_name', 'task_status', 'planned_end_at', 'responsible_user_id'],
        include: [
          { model: Project, as: 'project', attributes: ['id', 'project_code', 'project_name'], required: false },
          { model: SysUser, as: 'responsible', attributes: ['id', 'real_name'], required: false },
        ],
        order: [['updated_at', 'DESC']],
        limit: 5,
      })

      const items = tasks.map((t) => ({
        key: `task-${t.id}`,
        type: 'task',
        typeName: '任务',
        title: t.task_name,
        subtitle: `${t.project?.project_name || '未知项目'} · ${t.responsible?.real_name || '未指派'}`,
        tag: TASK_STATUS[t.task_status] || t.task_status,
        path: `/project/${t.project_id}?tab=tasks`,
      }))
      total += items.length
      if (items.length) groups.push({ key: 'tasks', title: '任务', items })
    }

    if (canProject) {
      const issues = await ProjectIssue.findAll({
        where: {
          [Op.or]: [
            { issue_title: { [Op.like]: like } },
            { issue_code: { [Op.like]: like } },
          ],
        },
        attributes: ['id', 'project_id', 'issue_code', 'issue_title', 'issue_status', 'owner_user_id'],
        include: [
          { model: Project, as: 'project', attributes: ['id', 'project_code', 'project_name'], required: false },
          { model: SysUser, as: 'owner', attributes: ['id', 'real_name'], required: false },
        ],
        order: [['updated_at', 'DESC']],
        limit: 5,
      })

      const items = issues.map((i) => ({
        key: `issue-${i.id}`,
        type: 'issue',
        typeName: '问题',
        title: i.issue_title,
        subtitle: `${i.project?.project_name || '未知项目'} · ${i.owner?.real_name || '待指派'}`,
        tag: ISSUE_STATUS[i.issue_status] || i.issue_status,
        path: `/project/${i.project_id}?tab=issues`,
      }))
      total += items.length
      if (items.length) groups.push({ key: 'issues', title: '问题', items })
    }

    ok(res, { keyword, total, groups })
  } catch (err) {
    next(err)
  }
})

module.exports = router
