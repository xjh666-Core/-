-- ============================================================
-- 项目交付管理系统 · 第四批：成本与生产交付单据
-- 目标环境：MySQL 5.7.19 / InnoDB / utf8mb4
-- 依赖：第一、二、三批表已创建
-- 内容：1) CA 成本分析  2) 成本明细  3) 生产通知单
-- 说明：按实际流程补充「PA 出 CA 报价」「PM 排生产通知单」两个关键单据
-- ============================================================
SET NAMES utf8mb4;
USE project_delivery;

-- 1. CA 成本分析表（PA 编制，内容由工程师提供、价格取采购最近成交价）
CREATE TABLE IF NOT EXISTS project_cost_analysis (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '成本分析ID',
  project_id    BIGINT UNSIGNED NOT NULL                COMMENT '所属项目ID',
  cost_code     VARCHAR(50)     NOT NULL                COMMENT '成本分析编号，如 PRJ-202611-001-CA01',
  version       INT             NOT NULL DEFAULT 1      COMMENT '版本号，报价多次报价时递增',
  cost_status   VARCHAR(30)     NOT NULL DEFAULT 'DRAFT' COMMENT 'DRAFT/SUBMITTED/APPROVED/REJECTED/ARCHIVED',
  total_amount  DECIMAL(18,2)   NOT NULL DEFAULT 0      COMMENT '成本合计（含税/不含税口径在备注说明）',
  currency_code CHAR(3)         NOT NULL DEFAULT 'CNY'  COMMENT '币种',
  prepared_by   BIGINT UNSIGNED NULL                    COMMENT '编制人（PA项目工程师）',
  submitted_by  BIGINT UNSIGNED NULL                    COMMENT '提交人',
  submitted_at  DATETIME        NULL                    COMMENT '提交时间',
  approved_by   BIGINT UNSIGNED NULL                    COMMENT '审批人（商务/管理层）',
  approved_at   DATETIME        NULL                    COMMENT '审批时间',
  valid_from    DATE            NULL                    COMMENT '报价有效期起',
  valid_to      DATE            NULL                    COMMENT '报价有效期止',
  remark        TEXT            NULL                    COMMENT '备注：取价口径、议价说明等',
  created_by    BIGINT UNSIGNED NULL                    COMMENT '创建人',
  created_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_cost_code (cost_code),
  UNIQUE KEY uk_cost_project_version (project_id, version),
  KEY idx_cost_project_status (project_id, cost_status),
  KEY idx_cost_prepared_by (prepared_by),
  CONSTRAINT fk_cost_project FOREIGN KEY (project_id) REFERENCES project (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_cost_prepared_by FOREIGN KEY (prepared_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_cost_approved_by FOREIGN KEY (approved_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='CA成本分析表';

-- 2. 成本明细表（每条对应一个物料/加工/人工项，记录取价来源）
CREATE TABLE IF NOT EXISTS project_cost_item (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '明细ID',
  cost_analysis_id BIGINT UNSIGNED NOT NULL                COMMENT '所属成本分析ID',
  item_category    VARCHAR(30)     NOT NULL DEFAULT 'MATERIAL' COMMENT 'MATERIAL/PROCESS/LABOR/TRAVEL/OUTSOURCE/OTHER',
  item_name        VARCHAR(200)    NOT NULL                COMMENT '项目名称，如伺服电机、机加工件',
  spec_model       VARCHAR(200)    NULL                    COMMENT '规格型号',
  quantity         DECIMAL(12,3)   NOT NULL DEFAULT 0      COMMENT '数量',
  unit             VARCHAR(20)     NULL                    COMMENT '单位',
  unit_price       DECIMAL(18,4)   NOT NULL DEFAULT 0      COMMENT '单价',
  amount           DECIMAL(18,2)   NOT NULL DEFAULT 0      COMMENT '金额 = 数量 × 单价',
  price_source     VARCHAR(30)     NOT NULL DEFAULT 'LATEST_PURCHASE' COMMENT 'LATEST_PURCHASE 最近采购价 / QUOTE 供应商报价 / ESTIMATE 工程师估算',
  supplier_name    VARCHAR(200)    NULL                    COMMENT '参考供应商',
  last_purchase_at DATE            NULL                    COMMENT '最近一次采购日期',
  remark           VARCHAR(500)    NULL                    COMMENT '备注',
  sort_order       INT             NOT NULL DEFAULT 0      COMMENT '排序',
  created_at       DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (id),
  KEY idx_cost_item_analysis (cost_analysis_id, sort_order),
  CONSTRAINT fk_cost_item_analysis FOREIGN KEY (cost_analysis_id) REFERENCES project_cost_analysis (id) ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='CA成本明细表';

-- 3. 生产通知单（PM 开完启动会排单，交后端计划排产）
CREATE TABLE IF NOT EXISTS production_notice (
  id                        BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '通知单ID',
  project_id                BIGINT UNSIGNED NOT NULL                COMMENT '所属项目ID',
  notice_no                 VARCHAR(50)     NOT NULL                COMMENT '通知单编号，如 PRJ-202611-001-PN01',
  version                   INT             NOT NULL DEFAULT 1      COMMENT '版本号，改单时递增',
  notice_status             VARCHAR(30)     NOT NULL DEFAULT 'DRAFT' COMMENT 'DRAFT/RELEASED/IN_PROGRESS/COMPLETED/CANCELLED',
  plan_owner_user_id        BIGINT UNSIGNED NULL                    COMMENT '后端计划员',
  issued_by                 BIGINT UNSIGNED NULL                    COMMENT '签发人（PM/PA）',
  issued_at                 DATETIME        NULL                    COMMENT '签发时间',
  planned_kickoff_date      DATE            NULL                    COMMENT '启动会日期',
  planned_assembly_start    DATE            NULL                    COMMENT '计划装配开始',
  planned_assembly_end      DATE            NULL                    COMMENT '计划装配完成',
  planned_debug_start       DATE            NULL                    COMMENT '计划调试开始',
  planned_debug_end         DATE            NULL                    COMMENT '计划调试完成',
  planned_delivery_date     DATE            NULL                    COMMENT '计划交付日期',
  packaging_required        TINYINT         NOT NULL DEFAULT 1      COMMENT '1需要包材木箱 0不需要',
  notice_content            TEXT            NULL                    COMMENT '通知单内容：机型、数量、工位、特殊要求',
  remark                    VARCHAR(500)    NULL                    COMMENT '备注',
  created_by                BIGINT UNSIGNED NULL                    COMMENT '创建人',
  created_at                DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at                DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_notice_no (notice_no),
  UNIQUE KEY uk_notice_project_version (project_id, version),
  KEY idx_notice_project_status (project_id, notice_status),
  KEY idx_notice_plan_owner (plan_owner_user_id),
  CONSTRAINT fk_notice_project FOREIGN KEY (project_id) REFERENCES project (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_notice_plan_owner FOREIGN KEY (plan_owner_user_id) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_notice_issued_by FOREIGN KEY (issued_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='生产通知单';

-- 完成提示
SELECT '第四批表创建完成' AS result;
