-- ============================================================
-- 项目交付管理系统 · 第七批：来料检验与出入库
-- 目标环境：MySQL 5.7.19 / InnoDB / utf8mb4
-- 依赖：第六批供应商与采购订单
-- 内容：1) 来料检验单  2) 来料检验明细
--       3) 外购入库单  4) 外购入库明细
--       5) 领料单      6) 领料明细
-- 说明：采购订单收货后自动生成 IQC 待检单，品质判定合格 / 让步接收后
--       生成待确认入库单；仓库确认入库形成库存；领料单按已发布 BOM 生成，
--       仓库确认出库时校验可用库存。
-- ============================================================
SET NAMES utf8mb4;
USE project_delivery;

-- 1. 来料检验单（IQC）
CREATE TABLE IF NOT EXISTS incoming_inspection (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '检验单ID',
  project_id        BIGINT UNSIGNED NOT NULL                COMMENT '所属项目ID',
  po_id             BIGINT UNSIGNED NOT NULL                COMMENT '来源采购订单',
  inspection_code   VARCHAR(70)     NOT NULL                COMMENT '检验编号，如 PO1-IQC01',
  inspection_status VARCHAR(30)     NOT NULL DEFAULT 'PENDING' COMMENT 'PENDING/PASSED/FAILED/CONCESSION',
  disposition       VARCHAR(30)     NULL                    COMMENT 'RETURN/REPLACE/CONCESSION',
  total_qty         DECIMAL(12,3)   NOT NULL DEFAULT 0      COMMENT '本次送检数量',
  pass_qty          DECIMAL(12,3)   NOT NULL DEFAULT 0      COMMENT '合格数量',
  ng_qty            DECIMAL(12,3)   NOT NULL DEFAULT 0      COMMENT '不合格数量',
  inspector_id      BIGINT UNSIGNED NULL                    COMMENT '检验人（品质）',
  received_at       DATETIME        NULL                    COMMENT '收料时间',
  inspected_at      DATETIME        NULL                    COMMENT '检验完成时间',
  remark            VARCHAR(500)    NULL                    COMMENT '检验说明',
  created_at        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_iqc_code (inspection_code),
  KEY idx_iqc_project_status (project_id, inspection_status),
  KEY idx_iqc_po (po_id),
  CONSTRAINT fk_iqc_project FOREIGN KEY (project_id) REFERENCES project (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_iqc_po FOREIGN KEY (po_id) REFERENCES purchase_order (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_iqc_inspector FOREIGN KEY (inspector_id) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='来料检验单';

-- 2. 来料检验明细
CREATE TABLE IF NOT EXISTS incoming_inspection_item (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '检验明细ID',
  inspection_id BIGINT UNSIGNED NOT NULL                COMMENT '所属检验单',
  po_item_id    BIGINT UNSIGNED NULL                    COMMENT '来源采购订单明细',
  material_code VARCHAR(80)     NULL                    COMMENT '物料编码',
  material_name VARCHAR(200)    NOT NULL                COMMENT '物料名称',
  spec_model    VARCHAR(200)    NULL                    COMMENT '规格型号',
  unit          VARCHAR(20)     NULL                    COMMENT '单位',
  received_qty  DECIMAL(12,3)   NOT NULL DEFAULT 0      COMMENT '本次到货数量',
  pass_qty      DECIMAL(12,3)   NOT NULL DEFAULT 0      COMMENT '合格数量',
  ng_qty        DECIMAL(12,3)   NOT NULL DEFAULT 0      COMMENT '不合格数量',
  unit_price    DECIMAL(18,4)   NOT NULL DEFAULT 0      COMMENT '采购单价',
  result        VARCHAR(20)     NOT NULL DEFAULT 'PENDING' COMMENT 'PENDING/PASS/FAIL/CONCESSION',
  remark        VARCHAR(500)    NULL                    COMMENT '不合格描述',
  sort_order    INT             NOT NULL DEFAULT 0      COMMENT '排序',
  created_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (id),
  KEY idx_iqc_item_inspection (inspection_id, sort_order),
  CONSTRAINT fk_iqc_item_inspection FOREIGN KEY (inspection_id) REFERENCES incoming_inspection (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_iqc_item_po_item FOREIGN KEY (po_item_id) REFERENCES purchase_order_item (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='来料检验明细';

-- 3. 外购入库单
CREATE TABLE IF NOT EXISTS stock_in (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '入库单ID',
  project_id    BIGINT UNSIGNED NOT NULL                COMMENT '所属项目ID',
  po_id         BIGINT UNSIGNED NOT NULL                COMMENT '来源采购订单',
  inspection_id BIGINT UNSIGNED NULL                    COMMENT '来源检验单',
  stock_in_code VARCHAR(70)     NOT NULL                COMMENT '入库单号，如 PO1-IN01',
  warehouse     VARCHAR(50)     NOT NULL DEFAULT 'MAIN' COMMENT '仓库',
  stock_in_status VARCHAR(30)   NOT NULL DEFAULT 'DRAFT' COMMENT 'DRAFT/CONFIRMED/CANCELLED',
  total_qty     DECIMAL(12,3)   NOT NULL DEFAULT 0      COMMENT '入库数量合计',
  total_amount  DECIMAL(18,2)   NOT NULL DEFAULT 0      COMMENT '入库金额合计',
  confirmed_by  BIGINT UNSIGNED NULL                    COMMENT '仓库确认人',
  confirmed_at  DATETIME        NULL                    COMMENT '确认入库时间',
  remark        VARCHAR(500)    NULL                    COMMENT '备注',
  created_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_stock_in_code (stock_in_code),
  KEY idx_stock_in_project_status (project_id, stock_in_status),
  KEY idx_stock_in_po (po_id),
  CONSTRAINT fk_stock_in_project FOREIGN KEY (project_id) REFERENCES project (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_stock_in_po FOREIGN KEY (po_id) REFERENCES purchase_order (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_stock_in_inspection FOREIGN KEY (inspection_id) REFERENCES incoming_inspection (id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_stock_in_confirmed_by FOREIGN KEY (confirmed_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='外购入库单';

-- 4. 外购入库明细
CREATE TABLE IF NOT EXISTS stock_in_item (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '入库明细ID',
  stock_in_id   BIGINT UNSIGNED NOT NULL                COMMENT '所属入库单',
  po_item_id    BIGINT UNSIGNED NULL                    COMMENT '来源采购订单明细',
  material_code VARCHAR(80)     NULL                    COMMENT '物料编码',
  material_name VARCHAR(200)    NOT NULL                COMMENT '物料名称',
  spec_model    VARCHAR(200)    NULL                    COMMENT '规格型号',
  unit          VARCHAR(20)     NULL                    COMMENT '单位',
  quantity      DECIMAL(12,3)   NOT NULL DEFAULT 0      COMMENT '入库数量',
  unit_price    DECIMAL(18,4)   NOT NULL DEFAULT 0      COMMENT '采购单价',
  amount        DECIMAL(18,2)   NOT NULL DEFAULT 0      COMMENT '金额小计',
  sort_order    INT             NOT NULL DEFAULT 0      COMMENT '排序',
  created_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (id),
  KEY idx_stock_in_item_doc (stock_in_id, sort_order),
  KEY idx_stock_in_item_code (material_code),
  CONSTRAINT fk_stock_in_item_doc FOREIGN KEY (stock_in_id) REFERENCES stock_in (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_stock_in_item_po_item FOREIGN KEY (po_item_id) REFERENCES purchase_order_item (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='外购入库明细';

-- 5. 领料单
CREATE TABLE IF NOT EXISTS material_issue (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '领料单ID',
  project_id    BIGINT UNSIGNED NOT NULL                COMMENT '所属项目ID',
  bom_id        BIGINT UNSIGNED NULL                    COMMENT '来源 BOM',
  issue_code    VARCHAR(60)     NOT NULL                COMMENT '领料单号，如 PRJ-202611-001-MI01',
  issue_type    VARCHAR(30)     NOT NULL DEFAULT 'PRODUCTION' COMMENT 'PRODUCTION/OTHER',
  issue_status  VARCHAR(30)     NOT NULL DEFAULT 'DRAFT' COMMENT 'DRAFT/CONFIRMED/CANCELLED',
  requested_by  BIGINT UNSIGNED NULL                    COMMENT '领料申请人',
  confirmed_by  BIGINT UNSIGNED NULL                    COMMENT '仓库发料人',
  confirmed_at  DATETIME        NULL                    COMMENT '确认出库时间',
  total_qty     DECIMAL(12,3)   NOT NULL DEFAULT 0      COMMENT '领料数量合计',
  remark        VARCHAR(500)    NULL                    COMMENT '备注',
  created_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_issue_code (issue_code),
  KEY idx_issue_project_status (project_id, issue_status),
  CONSTRAINT fk_issue_project FOREIGN KEY (project_id) REFERENCES project (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_issue_bom FOREIGN KEY (bom_id) REFERENCES project_bom (id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_issue_requested_by FOREIGN KEY (requested_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_issue_confirmed_by FOREIGN KEY (confirmed_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='领料单';

-- 6. 领料明细
CREATE TABLE IF NOT EXISTS material_issue_item (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '领料明细ID',
  issue_id      BIGINT UNSIGNED NOT NULL                COMMENT '所属领料单',
  bom_item_id   BIGINT UNSIGNED NULL                    COMMENT '来源 BOM 明细',
  material_code VARCHAR(80)     NULL                    COMMENT '物料编码',
  material_name VARCHAR(200)    NOT NULL                COMMENT '物料名称',
  spec_model    VARCHAR(200)    NULL                    COMMENT '规格型号',
  unit          VARCHAR(20)     NULL                    COMMENT '单位',
  required_qty  DECIMAL(12,3)   NOT NULL DEFAULT 0      COMMENT 'BOM 需求量',
  issued_qty    DECIMAL(12,3)   NOT NULL DEFAULT 0      COMMENT '本次领料数量',
  unit_price    DECIMAL(18,4)   NOT NULL DEFAULT 0      COMMENT '参考单价',
  amount        DECIMAL(18,2)   NOT NULL DEFAULT 0      COMMENT '金额小计',
  sort_order    INT             NOT NULL DEFAULT 0      COMMENT '排序',
  created_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (id),
  KEY idx_issue_item_doc (issue_id, sort_order),
  KEY idx_issue_item_code (material_code),
  CONSTRAINT fk_issue_item_doc FOREIGN KEY (issue_id) REFERENCES material_issue (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_issue_item_bom FOREIGN KEY (bom_item_id) REFERENCES project_bom_item (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='领料明细';
