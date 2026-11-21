-- ============================================================
-- 项目交付管理系统 · 第二批：客户与项目核心表
-- 目标环境：MySQL 5.7.19 / InnoDB / utf8mb4
-- 依赖：第一批表已创建
-- ============================================================
SET NAMES utf8mb4;
USE project_delivery;

-- 1. 客户信息表
CREATE TABLE IF NOT EXISTS customer (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '客户ID',
  customer_code  VARCHAR(50)     NOT NULL                COMMENT '客户编号',
  customer_name  VARCHAR(200)    NOT NULL                COMMENT '客户名称',
  customer_type  VARCHAR(30)     NULL                    COMMENT '客户类型',
  contact_person VARCHAR(50)     NULL                    COMMENT '主要联系人',
  contact_phone  VARCHAR(30)     NULL                    COMMENT '联系电话',
  contact_email  VARCHAR(100)    NULL                    COMMENT '联系邮箱',
  country        VARCHAR(80)     NULL                    COMMENT '国家或地区',
  province       VARCHAR(80)     NULL                    COMMENT '省/州',
  city           VARCHAR(80)     NULL                    COMMENT '城市',
  address        VARCHAR(500)    NULL                    COMMENT '详细地址',
  tax_number     VARCHAR(100)    NULL                    COMMENT '纳税识别号',
  status         TINYINT         NOT NULL DEFAULT 1      COMMENT '1正常 0停用',
  remark         VARCHAR(1000)   NULL                    COMMENT '备注',
  created_by     BIGINT UNSIGNED NULL                    COMMENT '创建人用户ID',
  created_at     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_customer_code (customer_code),
  KEY idx_customer_name (customer_name),
  KEY idx_customer_status (status),
  CONSTRAINT fk_customer_created_by FOREIGN KEY (created_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='客户信息表';

-- 2. 客户账号关联表
CREATE TABLE IF NOT EXISTS customer_user (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  customer_id        BIGINT UNSIGNED NOT NULL                COMMENT '客户ID',
  user_id            BIGINT UNSIGNED NOT NULL                COMMENT '客户用户账号ID',
  is_primary_contact TINYINT         NOT NULL DEFAULT 0      COMMENT '1主要联系人 0否',
  status             TINYINT         NOT NULL DEFAULT 1      COMMENT '1有效 0停用',
  created_at         DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_customer_user (customer_id, user_id),
  KEY idx_customer_user_user (user_id),
  CONSTRAINT fk_customer_user_customer FOREIGN KEY (customer_id) REFERENCES customer (id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_customer_user_user FOREIGN KEY (user_id) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='客户账号关联表';

-- 3. 项目主表
CREATE TABLE IF NOT EXISTS project (
  id                    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '项目ID',
  project_code          VARCHAR(50)     NOT NULL                COMMENT '项目编号',
  project_name          VARCHAR(200)    NOT NULL                COMMENT '项目名称',
  customer_id           BIGINT UNSIGNED NOT NULL                COMMENT '所属客户ID',
  project_manager_id    BIGINT UNSIGNED NULL                    COMMENT '项目经理用户ID',
  project_engineer_id   BIGINT UNSIGNED NULL                    COMMENT '项目工程师用户ID',
  project_type          VARCHAR(50)     NULL                    COMMENT '项目类型',
  project_status        VARCHAR(30)     NOT NULL DEFAULT 'DRAFT' COMMENT 'DRAFT/IN_PROGRESS/SUSPENDED/COMPLETED/ARCHIVED/CANCELLED',
  start_date            DATE            NULL                    COMMENT '项目开始日期',
  planned_delivery_date DATE            NULL                    COMMENT '计划交付日期',
  actual_delivery_date  DATE            NULL                    COMMENT '实际交付日期',
  contract_no           VARCHAR(100)    NULL                    COMMENT '合同编号',
  contract_amount       DECIMAL(18,2)   NULL                    COMMENT '合同金额',
  currency_code         CHAR(3)         NOT NULL DEFAULT 'CNY'  COMMENT '币种代码',
  project_description   TEXT            NULL                    COMMENT '项目描述',
  created_by            BIGINT UNSIGNED NULL                    COMMENT '创建人用户ID',
  created_at            DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at            DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  archived_at           DATETIME        NULL                    COMMENT '归档时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_project_code (project_code),
  KEY idx_project_customer (customer_id, project_status),
  KEY idx_project_manager (project_manager_id),
  KEY idx_project_engineer (project_engineer_id),
  KEY idx_project_planned_delivery (planned_delivery_date),
  CONSTRAINT fk_project_customer FOREIGN KEY (customer_id) REFERENCES customer (id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_project_manager FOREIGN KEY (project_manager_id) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_project_engineer FOREIGN KEY (project_engineer_id) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_project_created_by FOREIGN KEY (created_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='项目主表';

-- 4. 项目成员表
CREATE TABLE IF NOT EXISTS project_member (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  project_id  BIGINT UNSIGNED NOT NULL                COMMENT '项目ID',
  user_id     BIGINT UNSIGNED NOT NULL                COMMENT '内部用户ID',
  role_id     BIGINT UNSIGNED NULL                    COMMENT '项目岗位角色ID',
  member_duty VARCHAR(255)    NULL                    COMMENT '项目内职责说明',
  is_lead     TINYINT         NOT NULL DEFAULT 0      COMMENT '1项目主责成员',
  joined_at   DATETIME        NULL                    COMMENT '加入项目时间',
  left_at     DATETIME        NULL                    COMMENT '退出项目时间',
  status      TINYINT         NOT NULL DEFAULT 1      COMMENT '1参与中 0已退出',
  created_by  BIGINT UNSIGNED NULL                    COMMENT '添加成员的用户ID',
  created_at  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_project_member (project_id, user_id, role_id),
  KEY idx_project_member_user (user_id),
  CONSTRAINT fk_project_member_project FOREIGN KEY (project_id) REFERENCES project (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_project_member_user FOREIGN KEY (user_id) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_project_member_role FOREIGN KEY (role_id) REFERENCES sys_role (id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_project_member_created_by FOREIGN KEY (created_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='项目成员表';

-- 5. 客户项目访问授权表
CREATE TABLE IF NOT EXISTS project_customer_access (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  project_id       BIGINT UNSIGNED NOT NULL                COMMENT '项目ID',
  customer_user_id BIGINT UNSIGNED NOT NULL                COMMENT '客户门户用户ID',
  access_scope     VARCHAR(30)     NOT NULL DEFAULT 'STANDARD' COMMENT 'STANDARD标准对外信息 / DELIVERY_ONLY仅交付资料与验收',
  granted_by       BIGINT UNSIGNED NULL                    COMMENT '授权操作人用户ID',
  granted_at       DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '授权时间',
  expires_at       DATETIME        NULL                    COMMENT '授权到期时间',
  status           TINYINT         NOT NULL DEFAULT 1      COMMENT '1有效 0撤销',
  PRIMARY KEY (id),
  UNIQUE KEY uk_project_customer_access (project_id, customer_user_id),
  KEY idx_pca_customer_user (customer_user_id),
  CONSTRAINT fk_pca_project FOREIGN KEY (project_id) REFERENCES project (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_pca_customer_user FOREIGN KEY (customer_user_id) REFERENCES customer_user (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_pca_granted_by FOREIGN KEY (granted_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='客户项目访问授权表';
