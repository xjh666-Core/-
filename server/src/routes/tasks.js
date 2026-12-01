const express = require('express')
const { Op } = require('sequelize')
const {
  sequelize,
  Project,
  ProjectStage,
  ProjectTask,
  ProjectTaskMember,
  SysUser,
} = require('../models')
const { ok, fail } = require('../utils/response')
const { serialize } = require('../utils/serialize')

const router = express.Router()

const TASK_EDITOR_ROLES = [
  'ADMIN',
  'PROJECT_MANAGER',
  'PROJECT_ENGINEER',
  'TEST_ENGINEER',
  'SOFTWARE_ENGINEER',
]

const TASK_STATUS = ['NOT_STARTED', 'IN_PROGRESS', 'OVERDUE', 'BLOCKED', 'COMPLETED']
const TASK_PRIORITY = ['HIGH', 'MEDIUM', 'LOW']

const pad2 = (n) => String(n).padStart(2, '0')
const dayStart = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const dayEnd = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999)

function canEdit(req, task) {
  const roles = (req.roles || []).map((r) => r.role_code)
  if (roles.some((r) => TASK_EDITOR_ROLES.includes(r))) return true
  return (
    Number(task.responsible_user_id) === Number(req.user.id) ||
    Number(task.created_by) === Number(req.user.id)
  )
}

function forbidden(res) {
  return fail(res, '当前角色没有任务维护权限', 403, 403)
}

function parseDateTime(value, fallbackTime = '09:00:00') {
  if (value === undefined || value === null || value === '') return null
  const raw = String(value).trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return `${raw} ${fallbackTime}`
  return raw.replace('T', ' ').replace(/\.\d{3}Z?$/, '').replace(/Z$/, '')
}

function isDateAfter(start, end) {
  if (!start || !end) return false
  return new Date(end).getTime() < new Date(start).getTime()
}

function dueMeta(task) {
  if (!task.plannedEndAt || task.taskStatus === 'COMPLETED') {
    return { isOverdue: task.taskStatus === 'OVERDUE', daysLeft: null, dueText: '—' }
  }
  const end = dayStart(new Date(task.plannedEndAt))
  const today = dayStart()
  const daysLeft = Math.round((end.getTime() - today.getTime()) / 86400000)
  if (daysLeft < 0) {
    return {
      isOverdue: true,
      daysLeft,
      dueText: `逾期 ${Math.abs(daysLeft)} 天`,
    }
  }
  if (daysLeft === 0) return { isOverdue: false, daysLeft, dueText: '今天到期' }
  if (daysLeft <= 3) return { isOverdue: false, daysLeft, dueText: `剩 ${daysLeft} 天` }
  return { isOverdue: false, daysLeft, dueText: `${daysLeft} 天后` }
}

function mapTask(row) {
  const obj = serialize(row)
  const due = dueMeta(obj)
  return {
    ...obj,
    isOverdue: due.isOverdue,
    daysLeft: due.daysLeft,
    dueText: due.dueText,
    projectName: obj.project?.projectName || '—',
    projectCode: obj.project?.projectCode || '—',
    projectStatus: obj.project?.projectStatus || null,
    stageName: obj.stage?.stageName || '未关联阶段',
    ownerName: obj.responsible?.realName || '未指派',
  }
}

function buildWhere(req) {
  const where = { is_deleted: 0 }
  const and = []
  const { projectId, stageId, status, priority, ownerId, mine, keyword } = req.query

  if (projectId) where.project_id = Number(projectId)
  if (stageId) where.stage_id = Number(stageId)
  if (priority && TASK_PRIORITY.includes(priority)) where.priority = priority
  if (ownerId) where.responsible_user_id = Number(ownerId)
  if (String(mine) === '1') where.responsible_user_id = Number(req.user.id)

  if (keyword && String(keyword).trim()) {
    const kw = `%${String(keyword).trim()}%`
    and.push({
      [Op.or]: [
        { task_name: { [Op.like]: kw } },
        { task_code: { [Op.like]: kw } },
        { task_description: { [Op.like]: kw } },
      ],
    })
  }

  if (status && status !== 'ALL') {
    if (status === 'OVERDUE') {
      and.push({
        [Op.or]: [
          { task_status: 'OVERDUE' },
          {
            task_status: { [Op.ne]: 'COMPLETED' },
            planned_end_at: { [Op.lt]: new Date() },
          },
        ],
      })
    } else if (TASK_STATUS.includes(status)) {
      where.task_status = status
    }
  }

  if (req.query.plannedEndFrom) where.planned_end_at = { [Op.gte]: new Date(req.query.plannedEndFrom) }
  if (req.query.plannedEndTo) {
    where.planned_end_at = {
      ...(where.planned_end_at || {}),
      [Op.lte]: new Date(req.query.plannedEndTo),
    }
  }

  if (and.length) where[Op.and] = and
  return where
}

function taskInclude() {
  return [
    { model: Project, as: 'project', attributes: ['id', 'project_code', 'project_name', 'project_status'] },
    { model: ProjectStage, as: 'stage', attributes: ['id', 'stage_code', 'stage_name', 'sequence_no'] },
    { model: SysUser, as: 'responsible', attributes: ['id', 'real_name'] },
  ]
}

async function loadTask(id) {
  return ProjectTask.findByPk(id, {
    include: [
      ...taskInclude(),
      {
        model: ProjectTaskMember,
        as: 'collaborators',
        separate: true,
        order: [['id', 'ASC']],
        include: [{ model: SysUser, as: 'user', attributes: ['id', 'real_name'] }],
      },
    ],
  })
}

async function taskResponse(req, taskId, permissionTask) {
  const loaded = await loadTask(taskId)
  const payload = mapTask(loaded)
  payload.canEdit = canEdit(req, permissionTask || loaded)
  return payload
}

// ---------- 任务工作台统计 ----------
router.get('/stats', async (req, res, next) => {
  try {
    const rows = await ProjectTask.findAll({
      where: { is_deleted: 0 },
      attributes: ['id', 'project_id', 'task_status', 'progress', 'planned_end_at', 'priority'],
    })

    const stats = {
      total: rows.length,
      notStarted: 0,
      inProgress: 0,
      overdue: 0,
      blocked: 0,
      completed: 0,
      dueSoon: 0,
      highPriority: 0,
      completionRate: 0,
      projectCount: 0,
    }
    const projects = new Set()
    for (const row of rows) {
      const task = serialize(row)
      const due = dueMeta(task)
      projects.add(task.projectId)
      if (task.taskStatus === 'NOT_STARTED') stats.notStarted += 1
      if (task.taskStatus === 'IN_PROGRESS') stats.inProgress += 1
      if (task.taskStatus === 'BLOCKED') stats.blocked += 1
      if (task.taskStatus === 'COMPLETED') stats.completed += 1
      if (due.isOverdue) stats.overdue += 1
      if (!due.isOverdue && due.daysLeft !== null && due.daysLeft >= 0 && due.daysLeft <= 7) stats.dueSoon += 1
      if (task.priority === 'HIGH' && task.taskStatus !== 'COMPLETED') stats.highPriority += 1
    }
    stats.projectCount = projects.size
    stats.completionRate = rows.length ? Math.round((stats.completed / rows.length) * 1000) / 10 : 0

    ok(res, stats)
  } catch (err) {
    next(err)
  }
})

// ---------- 新建任务所需元数据 ----------
router.get('/meta', async (req, res, next) => {
  try {
    const [projects, users] = await Promise.all([
      Project.findAll({
        attributes: ['id', 'project_code', 'project_name', 'project_status'],
        include: [
          {
            model: ProjectStage,
            as: 'stages',
            separate: true,
            attributes: ['id', 'stage_code', 'stage_name', 'sequence_no', 'stage_status', 'owner_user_id'],
            order: [['sequence_no', 'ASC']],
          },
        ],
        order: [['id', 'ASC']],
      }),
      SysUser.findAll({
        where: { status: 1 },
        attributes: ['id', 'real_name', 'phone'],
        order: [['id', 'ASC']],
      }),
    ])

    const roles = (req.roles || []).map((r) => r.role_code)
    ok(res, {
      projects: projects.map((p) => serialize(p)),
      users: users.map((u) => serialize(u)),
      canCreate: roles.some((r) => TASK_EDITOR_ROLES.includes(r)),
      canEditAll: roles.some((r) => TASK_EDITOR_ROLES.includes(r)),
    })
  } catch (err) {
    next(err)
  }
})

// ---------- 任务列表 ----------
router.get('/', async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1)
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 10))
    const where = buildWhere(req)

    const { rows, count } = await ProjectTask.findAndCountAll({
      where,
      include: taskInclude(),
      order: [
        [sequelize.literal("CASE WHEN task_status = 'COMPLETED' THEN 1 ELSE 0 END"), 'ASC'],
        [sequelize.literal('CASE WHEN planned_end_at IS NULL THEN 1 ELSE 0 END'), 'ASC'],
        ['planned_end_at', 'ASC'],
        ['id', 'ASC'],
      ],
      offset: (page - 1) * pageSize,
      limit: pageSize,
      distinct: true,
    })

    ok(res, {
      list: rows.map((row) => {
        const item = mapTask(row)
        item.canEdit = canEdit(req, row)
        return item
      }),
      total: count,
      page,
      pageSize,
    })
  } catch (err) {
    next(err)
  }
})

// ---------- 任务详情 ----------
router.get('/:id', async (req, res, next) => {
  try {
    const task = await loadTask(req.params.id)
    if (!task) return fail(res, '任务不存在', 404, 404)
    const detail = mapTask(task)
    detail.canEdit = canEdit(req, task)
    detail.collaborators = (detail.collaborators || []).map((c) => ({
      ...c,
      userName: c.user?.realName || '—',
    }))
    ok(res, detail)
  } catch (err) {
    next(err)
  }
})

// ---------- 新建任务 ----------
router.post('/', async (req, res, next) => {
  try {
    const roles = (req.roles || []).map((r) => r.role_code)
    if (!roles.some((r) => TASK_EDITOR_ROLES.includes(r))) return forbidden(res)

    const {
      projectId,
      stageId,
      taskName,
      taskDescription,
      responsibleUserId,
      priority = 'MEDIUM',
      plannedStartAt,
      plannedEndAt,
      estimatedHours,
    } = req.body

    if (!projectId) return fail(res, '请选择所属项目', 400, 400)
    if (!String(taskName || '').trim()) return fail(res, '请填写任务名称', 400, 400)
    if (!TASK_PRIORITY.includes(priority)) return fail(res, '任务优先级不合法', 400, 400)

    const project = await Project.findByPk(projectId, { attributes: ['id', 'project_code', 'project_name'] })
    if (!project) return fail(res, '所属项目不存在', 404, 404)

    let stage = null
    if (stageId) {
      stage = await ProjectStage.findOne({ where: { id: stageId, project_id: projectId } })
      if (!stage) return fail(res, '所选阶段不属于该项目', 400, 400)
    }

    const startAt = parseDateTime(plannedStartAt, '09:00:00')
    const endAt = parseDateTime(plannedEndAt, '18:00:00')

    const siblings = await ProjectTask.findAll({
      where: { project_id: projectId, is_deleted: 0 },
      attributes: ['task_code', 'sort_order'],
    })
    const maxSeq = siblings.reduce((max, row) => {
      const matched = String(row.task_code || '').match(/T-(\d+)$/)
      return Math.max(max, matched ? Number(matched[1]) : 0)
    }, 0)
    const seq = maxSeq + 1
    const maxSort = siblings.reduce((max, row) => Math.max(max, Number(row.sort_order) || 0), 0)
    const taskCode = `${project.project_code}-T-${pad2(seq)}`

    const created = await ProjectTask.create({
      project_id: Number(projectId),
      stage_id: stage ? stage.id : null,
      task_code: taskCode,
      task_name: String(taskName).trim(),
      task_description: taskDescription || null,
      responsible_user_id: responsibleUserId || null,
      priority,
      task_status: 'NOT_STARTED',
      progress: 0,
      planned_start_at: startAt,
      planned_end_at: endAt,
      estimated_hours: estimatedHours != null ? estimatedHours : null,
      sort_order: maxSort + 1,
      is_deleted: 0,
      created_by: req.user.id,
      created_at: new Date(),
      updated_at: new Date(),
    })

    ok(res, await taskResponse(req, created.id, created), `任务 ${taskCode} 已创建`)
  } catch (err) {
    next(err)
  }
})

// ---------- 编辑任务 ----------
router.put('/:id', async (req, res, next) => {
  try {
    const task = await ProjectTask.findByPk(req.params.id)
    if (!task || task.is_deleted) return fail(res, '任务不存在', 404, 404)
    if (!canEdit(req, task)) return forbidden(res)

    const {
      taskName,
      taskDescription,
      stageId,
      responsibleUserId,
      priority,
      plannedStartAt,
      plannedEndAt,
      estimatedHours,
      taskStatus,
    } = req.body

    if (taskName !== undefined && !String(taskName).trim()) return fail(res, '任务名称不能为空', 400, 400)
    if (priority !== undefined && !TASK_PRIORITY.includes(priority)) return fail(res, '任务优先级不合法', 400, 400)
    if (taskStatus !== undefined && !TASK_STATUS.includes(taskStatus)) return fail(res, '任务状态不合法', 400, 400)

    if (stageId !== undefined) {
      if (stageId === null) {
        task.stage_id = null
      } else {
        const stage = await ProjectStage.findOne({ where: { id: stageId, project_id: task.project_id } })
        if (!stage) return fail(res, '所选阶段不属于该项目', 400, 400)
        task.stage_id = stage.id
      }
    }

    const startAt = plannedStartAt !== undefined ? parseDateTime(plannedStartAt, '09:00:00') : task.planned_start_at
    const endAt = plannedEndAt !== undefined ? parseDateTime(plannedEndAt, '18:00:00') : task.planned_end_at

    if (taskName !== undefined) task.task_name = String(taskName).trim()
    if (taskDescription !== undefined) task.task_description = taskDescription || null
    if (responsibleUserId !== undefined) task.responsible_user_id = responsibleUserId || null
    if (priority !== undefined) task.priority = priority
    if (plannedStartAt !== undefined) task.planned_start_at = startAt
    if (plannedEndAt !== undefined) task.planned_end_at = endAt
    if (estimatedHours !== undefined) task.estimated_hours = estimatedHours
    if (taskStatus !== undefined) {
      task.task_status = taskStatus
      if (taskStatus === 'COMPLETED') {
        task.progress = 100
        if (!task.actual_end_at) task.actual_end_at = new Date()
      } else if (taskStatus === 'IN_PROGRESS' && Number(task.progress) === 100) {
        task.progress = 90
        task.actual_end_at = null
      }
    }
    task.updated_at = new Date()
    await task.save()

    ok(res, await taskResponse(req, task.id, task), '任务已更新')
  } catch (err) {
    next(err)
  }
})

// ---------- 任务动作：开始 / 更新进度 / 完成 / 重新打开 / 受阻 ----------
router.post('/:id/action', async (req, res, next) => {
  try {
    const task = await ProjectTask.findByPk(req.params.id)
    if (!task || task.is_deleted) return fail(res, '任务不存在', 404, 404)
    if (!canEdit(req, task)) return forbidden(res)

    const action = req.body?.action
    const now = new Date()
    let progress = req.body?.progress
    if (progress !== undefined) {
      progress = Number(progress)
      if (Number.isNaN(progress) || progress < 0 || progress > 100) {
        return fail(res, '进度必须是 0-100 的数字', 400, 400)
      }
    }

    if (action === 'start') {
      if (task.task_status === 'COMPLETED') return fail(res, '已完成任务不能重新开始，请先重新打开', 409, 409)
      task.task_status = 'IN_PROGRESS'
      if (!task.actual_start_at) task.actual_start_at = now
      if (Number(task.progress) === 0) task.progress = 10
    } else if (action === 'progress') {
      if (progress === undefined) return fail(res, '请填写任务进度', 400, 400)
      task.progress = progress
      if (progress === 100) {
        task.task_status = 'COMPLETED'
        if (!task.actual_start_at) task.actual_start_at = now
        task.actual_end_at = now
      } else if (progress > 0) {
        task.task_status = 'IN_PROGRESS'
        if (!task.actual_start_at) task.actual_start_at = now
        task.actual_end_at = null
      } else {
        task.task_status = 'NOT_STARTED'
        task.actual_start_at = null
        task.actual_end_at = null
      }
    } else if (action === 'complete') {
      if (task.task_status === 'COMPLETED') return fail(res, '任务已完成，无需重复操作', 409, 409)
      task.task_status = 'COMPLETED'
      task.progress = 100
      if (!task.actual_start_at) task.actual_start_at = now
      task.actual_end_at = now
    } else if (action === 'reopen') {
      if (task.task_status !== 'COMPLETED') return fail(res, '只有已完成任务可以重新打开', 409, 409)
      task.task_status = 'IN_PROGRESS'
      task.progress = Math.min(Number(task.progress) || 100, 90)
      task.actual_end_at = null
    } else if (action === 'block') {
      if (task.task_status === 'COMPLETED') return fail(res, '已完成任务不能标记为受阻', 409, 409)
      task.task_status = 'BLOCKED'
    } else {
      return fail(res, '不支持的任务动作', 400, 400)
    }

    task.updated_at = now
    await task.save()

    const messages = {
      start: '任务已开始',
      progress: '任务进度已更新',
      complete: '任务已完成',
      reopen: '任务已重新打开',
      block: '任务已标记为受阻',
    }
    ok(res, await taskResponse(req, task.id, task), messages[action])
  } catch (err) {
    next(err)
  }
})

// ---------- 删除任务 ----------
router.delete('/:id', async (req, res, next) => {
  try {
    const task = await ProjectTask.findByPk(req.params.id)
    if (!task || task.is_deleted) return fail(res, '任务不存在', 404, 404)
    if (!canEdit(req, task)) return forbidden(res)

    task.is_deleted = 1
    task.updated_at = new Date()
    await task.save()

    ok(res, null, '任务已删除')
  } catch (err) {
    next(err)
  }
})

module.exports = router
