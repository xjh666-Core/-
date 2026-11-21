-- ============================================================
-- 项目交付管理系统 · 第一批：系统基础数据表
-- 目标环境：MySQL 5.7.19 / InnoDB / utf8mb4
-- 说明：5.7 不执行 CHECK 约束，日期先后等规则改由 Sequelize 模型校验
-- ============================================================
SET NAMES utf8mb4;
USE project_delivery;

-- 1. 用户表
CREATE TABLE IF NOT EXISTS sys_user (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '用户ID',
  username        VARCHAR(50)     NOT NULL                COMMENT '登录账号',
  password_hash   VARCHAR(255)    NOT NULL                COMMENT '密码哈希，不存明文',
  real_name       VARCHAR(50)     NOT NULL                COMMENT '真实姓名',
  phone           VARCHAR(20)     NULL                    COMMENT '联系电话',
  email           VARCHAR(100)    NULL                    COMMENT '邮箱',
  user_type       VARCHAR(20)     NOT NULL DEFAULT 'INTERNAL' COMMENT 'INTERNAL内部员工 / CUSTOMER客户用户',
  status          TINYINT         NOT NULL DEFAULT 1      COMMENT '1启用 0停用',
  last_login_time DATETIME        NULL                    COMMENT '最后登录时间',
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_sys_user_username (username),
  KEY idx_sys_user_type_status (user_type, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='用户表';

-- 2. 部门表
CREATE TABLE IF NOT EXISTS sys_department (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '部门ID',
  department_code VARCHAR(50)     NOT NULL                COMMENT '部门编码',
  department_name VARCHAR(100)    NOT NULL                COMMENT '部门名称',
  parent_id       BIGINT UNSIGNED NULL                    COMMENT '上级部门ID，顶级为空',
  supervisor_id   BIGINT UNSIGNED NULL                    COMMENT '部门主管用户ID',
  manager_id      BIGINT UNSIGNED NULL                    COMMENT '部门经理用户ID',
  sort_order      INT             NOT NULL DEFAULT 0      COMMENT '排序号',
  status          TINYINT         NOT NULL DEFAULT 1      COMMENT '1启用 0停用',
  description     VARCHAR(500)    NULL                    COMMENT '部门说明',
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_sys_department_code (department_code),
  KEY idx_sys_department_parent (parent_id),
  CONSTRAINT fk_sys_department_parent FOREIGN KEY (parent_id) REFERENCES sys_department (id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_sys_department_supervisor FOREIGN KEY (supervisor_id) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_sys_department_manager FOREIGN KEY (manager_id) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='部门表';

-- 3. 角色表
CREATE TABLE IF NOT EXISTS sys_role (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '角色ID',
  role_code     VARCHAR(50)     NOT NULL                COMMENT '角色编码',
  role_name     VARCHAR(100)    NOT NULL                COMMENT '角色名称',
  role_category VARCHAR(50)     NULL                    COMMENT '角色分类',
  description   VARCHAR(500)    NULL                    COMMENT '角色说明',
  is_system     TINYINT         NOT NULL DEFAULT 0      COMMENT '1系统预置 0自定义',
  status        TINYINT         NOT NULL DEFAULT 1      COMMENT '1启用 0停用',
  created_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_sys_role_code (role_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='角色表';

-- 4. 权限表
CREATE TABLE IF NOT EXISTS sys_permission (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '权限ID',
  permission_code VARCHAR(100)    NOT NULL                COMMENT '权限唯一编码',
  permission_name VARCHAR(100)    NOT NULL                COMMENT '权限名称',
  permission_type VARCHAR(20)     NOT NULL DEFAULT 'MENU' COMMENT 'MENU菜单 / BUTTON按钮 / API接口',
  parent_id       BIGINT UNSIGNED NULL                    COMMENT '上级权限ID',
  route_path      VARCHAR(255)    NULL                    COMMENT '前端路由路径',
  component_path  VARCHAR(255)    NULL                    COMMENT '前端组件标识',
  api_path        VARCHAR(255)    NULL                    COMMENT '接口路径',
  http_method     VARCHAR(10)     NULL                    COMMENT '接口请求方式',
  icon            VARCHAR(100)    NULL                    COMMENT '菜单图标',
  sort_order      INT             NOT NULL DEFAULT 0      COMMENT '排序号',
  status          TINYINT         NOT NULL DEFAULT 1      COMMENT '1启用 0停用',
  description     VARCHAR(500)    NULL                    COMMENT '权限说明',
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_sys_permission_code (permission_code),
  KEY idx_sys_permission_parent (parent_id),
  CONSTRAINT fk_sys_permission_parent FOREIGN KEY (parent_id) REFERENCES sys_permission (id) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='权限表';

-- 5. 用户角色关联表
CREATE TABLE IF NOT EXISTS sys_user_role (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  user_id    BIGINT UNSIGNED NOT NULL                COMMENT '用户ID',
  role_id    BIGINT UNSIGNED NOT NULL                COMMENT '角色ID',
  created_at DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '分配时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_sys_user_role (user_id, role_id),
  KEY idx_sys_user_role_role (role_id),
  CONSTRAINT fk_sys_user_role_user FOREIGN KEY (user_id) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_sys_user_role_role FOREIGN KEY (role_id) REFERENCES sys_role (id) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='用户角色关联表';

-- 6. 角色权限关联表
CREATE TABLE IF NOT EXISTS sys_role_permission (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  role_id       BIGINT UNSIGNED NOT NULL                COMMENT '角色ID',
  permission_id BIGINT UNSIGNED NOT NULL                COMMENT '权限ID',
  created_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '授权时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_sys_role_permission (role_id, permission_id),
  KEY idx_sys_role_permission_perm (permission_id),
  CONSTRAINT fk_sys_role_permission_role FOREIGN KEY (role_id) REFERENCES sys_role (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_sys_role_permission_perm FOREIGN KEY (permission_id) REFERENCES sys_permission (id) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='角色权限关联表';

-- 7. 部门用户关联表（支持兼职部门）
CREATE TABLE IF NOT EXISTS sys_department_user (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  department_id BIGINT UNSIGNED NOT NULL                COMMENT '部门ID',
  user_id       BIGINT UNSIGNED NOT NULL                COMMENT '用户ID',
  position_name VARCHAR(100)    NULL                    COMMENT '部门岗位名称',
  is_primary    TINYINT         NOT NULL DEFAULT 0      COMMENT '1主要部门 0兼职',
  joined_at     DATE            NULL                    COMMENT '加入部门日期',
  status        TINYINT         NOT NULL DEFAULT 1      COMMENT '1有效 0无效',
  created_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_sys_department_user (department_id, user_id),
  KEY idx_sys_department_user_user (user_id),
  CONSTRAINT fk_sys_department_user_dept FOREIGN KEY (department_id) REFERENCES sys_department (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_sys_department_user_user FOREIGN KEY (user_id) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='部门用户关联表';
