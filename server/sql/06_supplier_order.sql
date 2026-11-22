-- ============================================================
-- 项目交付管理系统 · 第六批：供应商档案与采购订单
-- 目标环境：MySQL 5.7.19 / InnoDB / utf8mb4
-- 依赖：第五批 BOM 与采购申请
-- 内容：1) 供应商档案  2) 采购订单  3) 采购订单明细
--       并为 purchase_requisition 增加 ordered_at（转订单时间）
-- 说明：采购申请审批通过后，按物料建议供应商自动拆单生成采购订单，
--       采购申请状态置为 ORDERED；采购订单再走 下单 → 收货 流程
-- ============================================================
SET NAMES utf8mb4;
USE project_delivery;

-- 0. 采购申请补转订单时间
ALTER TABLE purchase_requisition
  ADD COLUMN ordered_at DATETIME NULL COMMENT '转采购订单时间' AFTER approved_at;

-- 1. 供应商档案
CREATE TABLE IF NOT EXISTS supplier (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '供应商ID',
  supplier_code  VARCHAR(30)     NOT NULL                COMMENT '供应商编码，如 SUP-001',
  supplier_name  VARCHAR(200)    NOT NULL                COMMENT '供应商名称',
  short_name     VARCHAR(80)     NULL                    COMMENT '简称',
  category       VARCHAR(30)     NOT NULL DEFAULT 'OTHER' COMMENT 'MECHANICAL/ELECTRICAL/ELECTRONIC/STANDARD/MACHINED/OTHER',
  contact_name   VARCHAR(50)     NULL                    COMMENT '联系人',
  contact_phone  VARCHAR(30)     NULL                    COMMENT '联系电话',
  email          VARCHAR(100)    NULL                    COMMENT '邮箱',
  address        VARCHAR(200)    NULL                    COMMENT '地址',
  tax_no         VARCHAR(50)     NULL                    COMMENT '纳税人识别号',
  credit_level   VARCHAR(20)     NULL                    COMMENT '信用等级 A/B/C',
  supplier_status VARCHAR(20)    NOT NULL DEFAULT 'ACTIVE' COMMENT 'ACTIVE/INACTIVE',
  remark         VARCHAR(500)    NULL                    COMMENT '备注',
  created_at     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_supplier_code (supplier_code),
  UNIQUE KEY uk_supplier_name (supplier_name),
  KEY idx_supplier_status (supplier_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='供应商档案表';

-- 2. 采购订单
CREATE TABLE IF NOT EXISTS purchase_order (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '采购订单ID',
  project_id     BIGINT UNSIGNED NOT NULL                COMMENT '所属项目ID',
  requisition_id BIGINT UNSIGNED NULL                    COMMENT '来源采购申请',
  supplier_id    BIGINT UNSIGNED NULL                    COMMENT '供应商档案（按名称匹配不到时为空）',
  supplier_name  VARCHAR(200)    NOT NULL                COMMENT '供应商名称快照',
  po_code        VARCHAR(60)     NOT NULL                COMMENT '采购订单编号，如 PR01-PO1',
  po_status      VARCHAR(30)     NOT NULL DEFAULT 'DRAFT' COMMENT 'DRAFT/ISSUED/PARTIAL/RECEIVED/CANCELLED',
  order_date     DATE            NULL                    COMMENT '下单日期',
  expected_date  DATE            NULL                    COMMENT '预计到货日期',
  total_amount   DECIMAL(18,2)   NOT NULL DEFAULT 0      COMMENT '订单金额合计',
  currency_code  CHAR(3)         NOT NULL DEFAULT 'CNY'  COMMENT '币种',
  created_by     BIGINT UNSIGNED NULL                    COMMENT '创建人',
  issued_by      BIGINT UNSIGNED NULL                    COMMENT '下单人',
  issued_at      DATETIME        NULL                    COMMENT '下单时间',
  received_at    DATETIME        NULL                    COMMENT '收货完成时间',
  remark         TEXT            NULL                    COMMENT '备注',
  created_at     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_po_code (po_code),
  UNIQUE KEY uk_po_req_supplier (requisition_id, supplier_name),
  KEY idx_po_project_status (project_id, po_status),
  KEY idx_po_supplier (supplier_id),
  CONSTRAINT fk_po_project FOREIGN KEY (project_id) REFERENCES project (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_po_req FOREIGN KEY (requisition_id) REFERENCES purchase_requisition (id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_po_supplier FOREIGN KEY (supplier_id) REFERENCES supplier (id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_po_created_by FOREIGN KEY (created_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_po_issued_by FOREIGN KEY (issued_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='采购订单表';

-- 3. 采购订单明细
CREATE TABLE IF NOT EXISTS purchase_order_item (
  id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '订单明细ID',
  order_id            BIGINT UNSIGNED NOT NULL                COMMENT '所属采购订单',
  requisition_item_id BIGINT UNSIGNED NULL                    COMMENT '来源采购申请明细',
  bom_item_id         BIGINT UNSIGNED NULL                    COMMENT '来源BOM明细',
  material_code       VARCHAR(80)     NULL                    COMMENT '物料编码',
  material_name       VARCHAR(200)    NOT NULL                COMMENT '物料名称',
  spec_model          VARCHAR(200)    NULL                    COMMENT '规格型号',
  quantity            DECIMAL(12,3)   NOT NULL DEFAULT 0      COMMENT '订单数量',
  unit                VARCHAR(20)     NULL                    COMMENT '单位',
  unit_price          DECIMAL(18,4)   NOT NULL DEFAULT 0      COMMENT '采购单价',
  amount              DECIMAL(18,2)   NOT NULL DEFAULT 0      COMMENT '金额小计',
  received_qty        DECIMAL(12,3)   NOT NULL DEFAULT 0      COMMENT '已收货数量',
  remark              VARCHAR(500)    NULL                    COMMENT '备注',
  sort_order          INT             NOT NULL DEFAULT 0      COMMENT '排序',
  created_at          DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (id),
  KEY idx_po_item_order (order_id, sort_order),
  CONSTRAINT fk_po_item_order FOREIGN KEY (order_id) REFERENCES purchase_order (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_po_item_req FOREIGN KEY (requisition_item_id) REFERENCES purchase_requisition_item (id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_po_item_bom FOREIGN KEY (bom_item_id) REFERENCES project_bom_item (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='采购订单明细表';
