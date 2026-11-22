-- ============================================================
-- 项目交付管理系统 · 第五批：BOM 与采购申请
-- 目标环境：MySQL 5.7.19 / InnoDB / utf8mb4
-- 依赖：第一至第四批表已创建
-- 内容：1) 项目 BOM  2) BOM 明细  3) 采购申请  4) 采购申请明细
-- 说明：BOM 由设计工程师编制、DCC/PM 发布；采购申请从已发布 BOM 勾选生成，
--       提交后进入审批中心，通过后由采购下单（ORDERED 状态）
-- ============================================================
SET NAMES utf8mb4;
USE project_delivery;

-- 1. 项目 BOM 主表
CREATE TABLE IF NOT EXISTS project_bom (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT 'BOM ID',
  project_id    BIGINT UNSIGNED NOT NULL                COMMENT '所属项目ID',
  bom_code      VARCHAR(50)     NOT NULL                COMMENT 'BOM 编号，如 PRJ-202611-001-BOM01',
  bom_type      VARCHAR(30)     NOT NULL DEFAULT 'MECHANICAL' COMMENT 'MECHANICAL/ELECTRICAL/ELECTRONIC',
  version       INT             NOT NULL DEFAULT 1      COMMENT '版本号，设计变更时递增',
  bom_status    VARCHAR(30)     NOT NULL DEFAULT 'DRAFT' COMMENT 'DRAFT/RELEASED/ARCHIVED',
  item_count    INT             NOT NULL DEFAULT 0      COMMENT '明细行数',
  total_amount  DECIMAL(18,2)   NOT NULL DEFAULT 0      COMMENT '物料估算金额合计',
  prepared_by   BIGINT UNSIGNED NULL                    COMMENT '编制人（ME/EE）',
  released_by   BIGINT UNSIGNED NULL                    COMMENT '发布人（PM/DCC）',
  released_at   DATETIME        NULL                    COMMENT '发布时间',
  remark        VARCHAR(500)    NULL                    COMMENT '备注：设计变更说明等',
  created_by    BIGINT UNSIGNED NULL                    COMMENT '创建人',
  created_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_bom_code (bom_code),
  UNIQUE KEY uk_bom_project_type_version (project_id, bom_type, version),
  KEY idx_bom_project_status (project_id, bom_status),
  CONSTRAINT fk_bom_project FOREIGN KEY (project_id) REFERENCES project (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_bom_prepared_by FOREIGN KEY (prepared_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_bom_released_by FOREIGN KEY (released_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='项目BOM表';

-- 2. BOM 明细
CREATE TABLE IF NOT EXISTS project_bom_item (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '明细ID',
  bom_id         BIGINT UNSIGNED NOT NULL                COMMENT '所属BOM',
  material_code  VARCHAR(80)     NULL                    COMMENT '物料编码',
  material_name  VARCHAR(200)    NOT NULL                COMMENT '物料名称',
  spec_model     VARCHAR(200)    NULL                    COMMENT '规格型号',
  quantity       DECIMAL(12,3)   NOT NULL DEFAULT 0      COMMENT '数量',
  unit           VARCHAR(20)     NULL                    COMMENT '单位',
  material_type  VARCHAR(30)     NOT NULL DEFAULT 'PURCHASED' COMMENT 'STANDARD/MACHINED/PURCHASED/OUTSOURCE',
  supplier_name  VARCHAR(200)    NULL                    COMMENT '建议供应商',
  unit_price     DECIMAL(18,4)   NOT NULL DEFAULT 0      COMMENT '参考单价',
  amount         DECIMAL(18,2)   NOT NULL DEFAULT 0      COMMENT '金额小计',
  lead_time_days INT             NULL                    COMMENT '采购周期（天）',
  is_long_lead   TINYINT         NOT NULL DEFAULT 0      COMMENT '是否长交期物料',
  remark         VARCHAR(500)    NULL                    COMMENT '备注',
  sort_order     INT             NOT NULL DEFAULT 0      COMMENT '排序',
  created_at     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (id),
  KEY idx_bom_item_bom (bom_id, sort_order),
  KEY idx_bom_item_code (material_code),
  CONSTRAINT fk_bom_item_bom FOREIGN KEY (bom_id) REFERENCES project_bom (id) ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='BOM明细表';

-- 3. 采购申请主表
CREATE TABLE IF NOT EXISTS purchase_requisition (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '采购申请ID',
  project_id    BIGINT UNSIGNED NOT NULL                COMMENT '所属项目ID',
  req_code      VARCHAR(50)     NOT NULL                COMMENT '申请编号，如 PRJ-202611-001-PR01',
  version       INT             NOT NULL DEFAULT 1      COMMENT '版本号',
  req_status    VARCHAR(30)     NOT NULL DEFAULT 'DRAFT' COMMENT 'DRAFT/SUBMITTED/APPROVED/REJECTED/ORDERED/CANCELLED',
  requested_by  BIGINT UNSIGNED NULL                    COMMENT '申请人（采购/物控）',
  submitted_by  BIGINT UNSIGNED NULL                    COMMENT '提交人',
  submitted_at  DATETIME        NULL                    COMMENT '提交时间',
  approved_by   BIGINT UNSIGNED NULL                    COMMENT '审批人（项目经理）',
  approved_at   DATETIME        NULL                    COMMENT '审批时间',
  required_date DATE            NULL                    COMMENT '要求到货日期',
  total_amount  DECIMAL(18,2)   NOT NULL DEFAULT 0      COMMENT '申请金额合计（估算）',
  currency_code CHAR(3)         NOT NULL DEFAULT 'CNY'  COMMENT '币种',
  remark        TEXT            NULL                    COMMENT '备注',
  created_by    BIGINT UNSIGNED NULL                    COMMENT '创建人',
  created_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_req_code (req_code),
  UNIQUE KEY uk_req_project_version (project_id, version),
  KEY idx_req_project_status (project_id, req_status),
  KEY idx_req_requested_by (requested_by),
  CONSTRAINT fk_req_project FOREIGN KEY (project_id) REFERENCES project (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_req_requested_by FOREIGN KEY (requested_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_req_approved_by FOREIGN KEY (approved_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='采购申请表';

-- 4. 采购申请明细
CREATE TABLE IF NOT EXISTS purchase_requisition_item (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '明细ID',
  requisition_id BIGINT UNSIGNED NOT NULL                COMMENT '所属采购申请',
  bom_item_id    BIGINT UNSIGNED NULL                    COMMENT '来源BOM明细',
  material_code  VARCHAR(80)     NULL                    COMMENT '物料编码',
  material_name  VARCHAR(200)    NOT NULL                COMMENT '物料名称',
  spec_model     VARCHAR(200)    NULL                    COMMENT '规格型号',
  quantity       DECIMAL(12,3)   NOT NULL DEFAULT 0      COMMENT '申请数量',
  unit           VARCHAR(20)     NULL                    COMMENT '单位',
  unit_price     DECIMAL(18,4)   NOT NULL DEFAULT 0      COMMENT '参考单价',
  amount         DECIMAL(18,2)   NOT NULL DEFAULT 0      COMMENT '金额小计',
  supplier_name  VARCHAR(200)    NULL                    COMMENT '建议供应商',
  required_date  DATE            NULL                    COMMENT '要求到货日期',
  remark         VARCHAR(500)    NULL                    COMMENT '备注',
  sort_order     INT             NOT NULL DEFAULT 0      COMMENT '排序',
  created_at     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (id),
  KEY idx_req_item_req (requisition_id, sort_order),
  CONSTRAINT fk_req_item_req FOREIGN KEY (requisition_id) REFERENCES purchase_requisition (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_req_item_bom FOREIGN KEY (bom_item_id) REFERENCES project_bom_item (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='采购申请明细表';
