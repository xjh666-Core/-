-- ============================================================
-- 项目交付管理系统 · 第八批：生产执行、OQC 与出货
-- 目标环境：MySQL 5.7.19 / InnoDB / utf8mb4
-- 依赖：第四批生产通知单、第七批仓储
-- 内容：1) 生产执行单  2) OQC 出货检验单  3) 出货单
-- 说明：生产通知单下发后自动生成生产执行单，按“装配 → 调试 → OQC
--       → 出货”推进；OQC 合格生成待出货单，出货确认后回写通知单完成。
-- ============================================================
SET NAMES utf8mb4;
USE project_delivery;

-- 1. 生产执行单（一张通知单对应一次生产执行）
CREATE TABLE IF NOT EXISTS production_execution (
  id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '执行单ID',
  project_id          BIGINT UNSIGNED NOT NULL                COMMENT '所属项目ID',
  notice_id           BIGINT UNSIGNED NOT NULL                COMMENT '来源生产通知单',
  execution_code      VARCHAR(70)     NOT NULL                COMMENT '执行单号，如 PN01-EX01',
  production_status   VARCHAR(30)     NOT NULL DEFAULT 'WAITING' COMMENT 'WAITING/ASSEMBLING/DEBUGGING/OQC/READY/SHIPPED/CANCELLED',
  assembly_qty        DECIMAL(12,3)   NOT NULL DEFAULT 1      COMMENT '装配数量',
  assembly_owner_id   BIGINT UNSIGNED NULL                    COMMENT '装配负责人',
  debug_owner_id      BIGINT UNSIGNED NULL                    COMMENT '调试负责人',
  assembly_start_date DATE            NULL                    COMMENT '实际装配开始日期',
  assembly_end_date   DATE            NULL                    COMMENT '实际装配完成日期',
  debug_start_date    DATE            NULL                    COMMENT '实际调试开始日期',
  debug_end_date      DATE            NULL                    COMMENT '实际调试完成日期',
  debug_result        VARCHAR(20)     NOT NULL DEFAULT 'PENDING' COMMENT 'PENDING/PASS/FAIL',
  issue_count         INT             NOT NULL DEFAULT 0      COMMENT '调试问题数',
  remark              VARCHAR(500)    NULL                    COMMENT '装配调试说明',
  created_by          BIGINT UNSIGNED NULL                    COMMENT '创建人',
  created_at          DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at          DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_execution_code (execution_code),
  UNIQUE KEY uk_execution_notice (notice_id),
  KEY idx_execution_project_status (project_id, production_status),
  CONSTRAINT fk_execution_project FOREIGN KEY (project_id) REFERENCES project (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_execution_notice FOREIGN KEY (notice_id) REFERENCES production_notice (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_execution_assembly_owner FOREIGN KEY (assembly_owner_id) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_execution_debug_owner FOREIGN KEY (debug_owner_id) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_execution_creator FOREIGN KEY (created_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='生产执行单';

-- 2. OQC 出货检验单
CREATE TABLE IF NOT EXISTS oqc_inspection (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT 'OQC检验单ID',
  project_id      BIGINT UNSIGNED NOT NULL                COMMENT '所属项目ID',
  notice_id       BIGINT UNSIGNED NOT NULL                COMMENT '来源生产通知单',
  execution_id    BIGINT UNSIGNED NOT NULL                COMMENT '来源生产执行单',
  oqc_code        VARCHAR(70)     NOT NULL                COMMENT 'OQC单号，如 PN01-OQC01',
  oqc_status      VARCHAR(30)     NOT NULL DEFAULT 'PENDING' COMMENT 'PENDING/PASSED/FAILED/CONCESSION',
  disposition     VARCHAR(30)     NULL                    COMMENT 'REWORK/RETURN/CONCESSION',
  inspection_qty  DECIMAL(12,3)   NOT NULL DEFAULT 1      COMMENT '送检数量',
  pass_qty        DECIMAL(12,3)   NOT NULL DEFAULT 0      COMMENT '合格数量',
  ng_qty          DECIMAL(12,3)   NOT NULL DEFAULT 0      COMMENT '不合格数量',
  inspector_id    BIGINT UNSIGNED NULL                    COMMENT 'OQC检验人（品质）',
  inspected_at    DATETIME        NULL                    COMMENT '检验完成时间',
  remark          VARCHAR(500)    NULL                    COMMENT '检验说明 / 不合格描述',
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_oqc_code (oqc_code),
  KEY idx_oqc_project_status (project_id, oqc_status),
  KEY idx_oqc_execution (execution_id),
  CONSTRAINT fk_oqc_project FOREIGN KEY (project_id) REFERENCES project (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_oqc_notice FOREIGN KEY (notice_id) REFERENCES production_notice (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_oqc_execution FOREIGN KEY (execution_id) REFERENCES production_execution (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_oqc_inspector FOREIGN KEY (inspector_id) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='OQC出货检验单';

-- 3. 出货单（OQC 合格后生成，仓库/关务确认出货）
CREATE TABLE IF NOT EXISTS shipment (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '出货单ID',
  project_id      BIGINT UNSIGNED NOT NULL                COMMENT '所属项目ID',
  notice_id       BIGINT UNSIGNED NOT NULL                COMMENT '来源生产通知单',
  oqc_id          BIGINT UNSIGNED NOT NULL                COMMENT '来源OQC检验单',
  shipment_code   VARCHAR(70)     NOT NULL                COMMENT '出货单号，如 PN01-SH01',
  shipment_status VARCHAR(30)     NOT NULL DEFAULT 'DRAFT' COMMENT 'DRAFT/SHIPPED/CANCELLED',
  packing_qty     DECIMAL(12,3)   NOT NULL DEFAULT 1      COMMENT '出货数量',
  package_count   INT             NOT NULL DEFAULT 1      COMMENT '包装件数',
  gross_weight    DECIMAL(12,3)   NULL                    COMMENT '毛重（kg）',
  destination     VARCHAR(200)    NULL                    COMMENT '出货地点 / 目的地',
  carrier         VARCHAR(100)    NULL                    COMMENT '承运商',
  tracking_no     VARCHAR(100)    NULL                    COMMENT '运单号',
  etd             DATE            NULL                    COMMENT '预计出货日期 ETD',
  ship_date       DATE            NULL                    COMMENT '实际出货日期',
  confirmed_by    BIGINT UNSIGNED NULL                    COMMENT '出货确认人',
  confirmed_at    DATETIME        NULL                    COMMENT '出货确认时间',
  remark          VARCHAR(500)    NULL                    COMMENT '包装与出货说明',
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_shipment_code (shipment_code),
  KEY idx_shipment_project_status (project_id, shipment_status),
  KEY idx_shipment_oqc (oqc_id),
  CONSTRAINT fk_shipment_project FOREIGN KEY (project_id) REFERENCES project (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_shipment_notice FOREIGN KEY (notice_id) REFERENCES production_notice (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_shipment_oqc FOREIGN KEY (oqc_id) REFERENCES oqc_inspection (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_shipment_confirmer FOREIGN KEY (confirmed_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='出货单';
