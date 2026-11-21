-- ============================================================
-- 项目交付管理系统 · 第三批：项目阶段、任务与问题表
-- 目标环境：MySQL 5.7.19 / InnoDB / utf8mb4
-- 依赖：第一、二批表已创建
-- 说明：阶段/任务/问题之间使用 (id, project_id) 组合外键，
--       保证跨表数据同属一个项目，避免把任务挂到别的项目的阶段上
-- ============================================================
SET NAMES utf8mb4;
USE project_delivery;

-- 1. 项目阶段表
CREATE TABLE IF NOT EXISTS project_stage (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '阶段ID',
  project_id         BIGINT UNSIGNED NOT NULL                COMMENT '所属项目ID',
  stage_code         VARCHAR(50)     NOT NULL                COMMENT '阶段编码，如 DESIGN、PURCHASE、ASSEMBLY',
  stage_name         VARCHAR(100)    NOT NULL                COMMENT '阶段名称',
  sequence_no        INT             NOT NULL DEFAULT 0      COMMENT '阶段排序号',
  stage_description  VARCHAR(1000)   NULL                    COMMENT '阶段说明',
  owner_user_id      BIGINT UNSIGNED NULL                    COMMENT '阶段负责人用户ID',
  planned_start_date DATE            NULL                    COMMENT '计划开始日期',
  planned_end_date   DATE            NULL                    COMMENT '计划结束日期',
  actual_start_date  DATE            NULL                    COMMENT '实际开始日期',
  actual_end_date    DATE            NULL                    COMMENT '实际结束日期',
  progress           DECIMAL(5,2)    NOT NULL DEFAULT 0      COMMENT '阶段完成百分比 0-100',
  stage_status       VARCHAR(30)     NOT NULL DEFAULT 'NOT_STARTED' COMMENT 'NOT_STARTED/IN_PROGRESS/BLOCKED/COMPLETED/CANCELLED',
  is_milestone       TINYINT         NOT NULL DEFAULT 0      COMMENT '1关键里程碑',
  created_by         BIGINT UNSIGNED NULL                    COMMENT '创建人用户ID',
  created_at         DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at         DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_project_stage_code (project_id, stage_code),
  UNIQUE KEY uk_project_stage_id_project (id, project_id),
  KEY idx_project_stage_project (project_id, sequence_no),
  KEY idx_project_stage_owner (owner_user_id),
  CONSTRAINT fk_project_stage_project FOREIGN KEY (project_id) REFERENCES project (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_project_stage_owner FOREIGN KEY (owner_user_id) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_project_stage_created_by FOREIGN KEY (created_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='项目阶段表';

-- 2. 项目任务表
CREATE TABLE IF NOT EXISTS project_task (
  id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '任务ID',
  project_id          BIGINT UNSIGNED NOT NULL                COMMENT '所属项目ID',
  stage_id            BIGINT UNSIGNED NULL                    COMMENT '所属阶段ID，空表示项目级任务',
  task_code           VARCHAR(50)     NULL                    COMMENT '项目内任务编号',
  task_name           VARCHAR(200)    NOT NULL                COMMENT '任务名称',
  task_description    TEXT            NULL                    COMMENT '任务描述',
  parent_task_id      BIGINT UNSIGNED NULL                    COMMENT '父任务ID，用于子任务',
  responsible_user_id BIGINT UNSIGNED NULL                    COMMENT '主负责人用户ID',
  priority            VARCHAR(20)     NOT NULL DEFAULT 'MEDIUM' COMMENT 'LOW/MEDIUM/HIGH/URGENT',
  task_status         VARCHAR(30)     NOT NULL DEFAULT 'NOT_STARTED' COMMENT 'NOT_STARTED/IN_PROGRESS/PENDING_ACCEPTANCE/BLOCKED/COMPLETED/CANCELLED',
  progress            DECIMAL(5,2)    NOT NULL DEFAULT 0      COMMENT '完成百分比 0-100',
  planned_start_at    DATETIME        NULL                    COMMENT '计划开始时间',
  planned_end_at      DATETIME        NULL                    COMMENT '计划结束时间',
  actual_start_at     DATETIME        NULL                    COMMENT '实际开始时间',
  actual_end_at       DATETIME        NULL                    COMMENT '实际结束时间',
  estimated_hours     DECIMAL(10,2)   NULL                    COMMENT '预计工时',
  actual_hours        DECIMAL(10,2)   NULL                    COMMENT '实际工时',
  sort_order          INT             NOT NULL DEFAULT 0      COMMENT '同级任务排序',
  is_deleted          TINYINT         NOT NULL DEFAULT 0      COMMENT '1已删除 0正常',
  created_by          BIGINT UNSIGNED NULL                    COMMENT '创建人用户ID',
  created_at          DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at          DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_project_task_code (project_id, task_code),
  UNIQUE KEY uk_project_task_id_project (id, project_id),
  KEY idx_project_task_project (project_id, task_status),
  KEY idx_project_task_stage (stage_id),
  KEY idx_project_task_responsible (responsible_user_id),
  KEY idx_project_task_parent (parent_task_id),
  KEY idx_project_task_planned_end (planned_end_at),
  CONSTRAINT fk_project_task_project FOREIGN KEY (project_id) REFERENCES project (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_project_task_stage FOREIGN KEY (stage_id, project_id) REFERENCES project_stage (id, project_id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_project_task_parent FOREIGN KEY (parent_task_id) REFERENCES project_task (id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_project_task_responsible FOREIGN KEY (responsible_user_id) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_project_task_created_by FOREIGN KEY (created_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='项目任务表';

-- 3. 任务协作人员表
CREATE TABLE IF NOT EXISTS project_task_member (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  task_id     BIGINT UNSIGNED NOT NULL                COMMENT '任务ID',
  user_id     BIGINT UNSIGNED NOT NULL                COMMENT '协作人员用户ID',
  member_role VARCHAR(50)     NULL                    COMMENT '任务内分工：执行/复核/协助',
  joined_at   DATETIME        NULL                    COMMENT '加入时间',
  status      TINYINT         NOT NULL DEFAULT 1      COMMENT '1参与中 0已退出',
  created_by  BIGINT UNSIGNED NULL                    COMMENT '添加人用户ID',
  created_at  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_project_task_member (task_id, user_id),
  KEY idx_project_task_member_user (user_id),
  CONSTRAINT fk_ptm_task FOREIGN KEY (task_id) REFERENCES project_task (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_ptm_user FOREIGN KEY (user_id) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_ptm_created_by FOREIGN KEY (created_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='任务协作人员表';

-- 4. 项目问题表
CREATE TABLE IF NOT EXISTS project_issue (
  id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '问题ID',
  project_id          BIGINT UNSIGNED NOT NULL                COMMENT '所属项目ID',
  stage_id            BIGINT UNSIGNED NULL                    COMMENT '关联项目阶段ID',
  task_id             BIGINT UNSIGNED NULL                    COMMENT '关联任务ID',
  issue_code          VARCHAR(50)     NULL                    COMMENT '项目内问题编号',
  issue_title         VARCHAR(200)    NOT NULL                COMMENT '问题标题',
  issue_description   TEXT            NULL                    COMMENT '问题描述',
  issue_type          VARCHAR(30)     NOT NULL DEFAULT 'GENERAL' COMMENT 'RISK/QUALITY/MATERIAL/TECHNICAL/DELIVERY/SITE/GENERAL',
  severity            VARCHAR(20)     NOT NULL DEFAULT 'MEDIUM' COMMENT 'LOW/MEDIUM/HIGH/CRITICAL',
  issue_status        VARCHAR(30)     NOT NULL DEFAULT 'OPEN' COMMENT 'OPEN/ASSIGNED/PROCESSING/PENDING_VERIFY/RESOLVED/CLOSED/REJECTED',
  reporter_user_id    BIGINT UNSIGNED NULL                    COMMENT '问题提出人用户ID',
  owner_user_id       BIGINT UNSIGNED NULL                    COMMENT '当前处理责任人用户ID',
  discovered_at       DATETIME        NULL                    COMMENT '发现时间',
  expected_resolve_at DATETIME        NULL                    COMMENT '计划解决时间',
  resolved_at         DATETIME        NULL                    COMMENT '实际解决时间',
  resolution          TEXT            NULL                    COMMENT '处理方案及结果',
  customer_visible    TINYINT         NOT NULL DEFAULT 0      COMMENT '1允许客户查看 0仅内部',
  created_at          DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at          DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_project_issue_code (project_id, issue_code),
  KEY idx_project_issue_project (project_id, issue_status),
  KEY idx_project_issue_owner (owner_user_id),
  CONSTRAINT fk_project_issue_project FOREIGN KEY (project_id) REFERENCES project (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_project_issue_stage FOREIGN KEY (stage_id, project_id) REFERENCES project_stage (id, project_id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_project_issue_task FOREIGN KEY (task_id, project_id) REFERENCES project_task (id, project_id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_project_issue_reporter FOREIGN KEY (reporter_user_id) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_project_issue_owner FOREIGN KEY (owner_user_id) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='项目问题表';

-- 5. 阶段变更记录表（只追加，不覆盖）
CREATE TABLE IF NOT EXISTS project_stage_history (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '记录ID',
  project_id    BIGINT UNSIGNED NOT NULL                COMMENT '所属项目ID',
  stage_id      BIGINT UNSIGNED NOT NULL                COMMENT '阶段ID',
  old_status    VARCHAR(30)     NULL                    COMMENT '变更前状态',
  new_status    VARCHAR(30)     NULL                    COMMENT '变更后状态',
  old_progress  DECIMAL(5,2)    NULL                    COMMENT '变更前进度',
  new_progress  DECIMAL(5,2)    NULL                    COMMENT '变更后进度',
  change_reason VARCHAR(1000)   NULL                    COMMENT '变更原因或说明',
  changed_by    BIGINT UNSIGNED NULL                    COMMENT '操作人用户ID',
  changed_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '变更时间',
  PRIMARY KEY (id),
  KEY idx_psh_stage (stage_id, changed_at),
  KEY idx_psh_project (project_id),
  CONSTRAINT fk_psh_project FOREIGN KEY (project_id) REFERENCES project (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_psh_stage FOREIGN KEY (stage_id) REFERENCES project_stage (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_psh_changed_by FOREIGN KEY (changed_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='阶段变更记录表';
