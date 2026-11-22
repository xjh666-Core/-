-- ============================================================
-- 项目交付管理系统 · 第十批：到货现场调试、正式验收批次、开票与回款
-- 目标环境：MySQL 5.7.19 / InnoDB / utf8mb4
-- 依赖：第八批出货单、第九批客户签收
-- 内容：1) 到货现场调试  2) 正式验收批次  3) 开票记录  4) 回款记录
-- 说明：出货确认后自动建立到货记录；正式验收按批次登记；
--       开票与回款独立登记，财务汇总由接口按合同金额计算。
-- ============================================================
SET NAMES utf8mb4;
USE project_delivery;

-- 1. 到货现场调试（一张出货单对应一条到货记录）
CREATE TABLE IF NOT EXISTS arrival_record (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '到货记录ID',
  project_id        BIGINT UNSIGNED NOT NULL                COMMENT '所属项目ID',
  notice_id         BIGINT UNSIGNED NOT NULL                COMMENT '来源生产通知单',
  shipment_id       BIGINT UNSIGNED NOT NULL                COMMENT '来源出货单',
  arrival_code      VARCHAR(80)     NOT NULL                COMMENT '到货单号，如 SH01-AR01',
  arrival_status    VARCHAR(30)     NOT NULL DEFAULT 'PENDING' COMMENT 'PENDING/ARRIVED/DEBUGGING/COMPLETED/EXCEPTION',
  arrival_date      DATE            NULL                    COMMENT '实际到货日期',
  arrival_qty       DECIMAL(12,3)   NOT NULL DEFAULT 1      COMMENT '到货数量',
  check_result      VARCHAR(20)     NOT NULL DEFAULT 'PENDING' COMMENT '开箱检查 PENDING/PASS/FAIL',
  site_owner_id     BIGINT UNSIGNED NULL                    COMMENT '现场负责人（售后 / 工程师）',
  debug_start_date  DATE            NULL                    COMMENT '现场调试开始日期',
  debug_end_date    DATE            NULL                    COMMENT '现场调试结束日期',
  debug_result      VARCHAR(20)     NOT NULL DEFAULT 'PENDING' COMMENT '现场调试 PENDING/PASS/FAIL',
  issue_count       INT             NOT NULL DEFAULT 0      COMMENT '现场遗留问题数',
  report_no         VARCHAR(100)    NULL                    COMMENT '现场服务报告编号',
  completed_by      BIGINT UNSIGNED NULL                    COMMENT '调试完成登记人',
  completed_at      DATETIME        NULL                    COMMENT '调试完成登记时间',
  remark            VARCHAR(500)    NULL                    COMMENT '到货 / 开箱 / 调试说明',
  created_at        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_arrival_code (arrival_code),
  UNIQUE KEY uk_arrival_shipment (shipment_id),
  KEY idx_arrival_project_status (project_id, arrival_status),
  CONSTRAINT fk_arrival_project FOREIGN KEY (project_id) REFERENCES project (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_arrival_notice FOREIGN KEY (notice_id) REFERENCES production_notice (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_arrival_shipment FOREIGN KEY (shipment_id) REFERENCES shipment (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_arrival_site_owner FOREIGN KEY (site_owner_id) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_arrival_completer FOREIGN KEY (completed_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='到货现场调试记录';

-- 2. 正式验收批次（一个项目 / 出货单可有多轮预验收、终验收、整改复验）
CREATE TABLE IF NOT EXISTS acceptance_batch (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '验收批次ID',
  project_id        BIGINT UNSIGNED NOT NULL                COMMENT '所属项目ID',
  notice_id         BIGINT UNSIGNED NOT NULL                COMMENT '来源生产通知单',
  shipment_id       BIGINT UNSIGNED NOT NULL                COMMENT '来源出货单',
  batch_code        VARCHAR(80)     NOT NULL                COMMENT '批次编号，如 PRJ-001-AB01',
  batch_type        VARCHAR(30)     NOT NULL DEFAULT 'FINAL' COMMENT 'PRE 预验收/FINAL 终验收/REWORK 整改复验',
  batch_status      VARCHAR(30)     NOT NULL DEFAULT 'PENDING' COMMENT 'PENDING/PASSED/FAILED/CANCELLED',
  planned_date      DATE            NULL                    COMMENT '计划验收日期',
  actual_date       DATE            NULL                    COMMENT '实际验收日期',
  acceptance_qty    DECIMAL(12,3)   NOT NULL DEFAULT 1      COMMENT '验收数量',
  customer_signer   VARCHAR(100)    NULL                    COMMENT '客户验收人',
  customer_title    VARCHAR(100)    NULL                    COMMENT '客户验收人职务',
  issue_count       INT             NOT NULL DEFAULT 0      COMMENT '验收遗留问题数',
  report_no         VARCHAR(100)    NULL                    COMMENT '验收报告编号',
  result_summary    VARCHAR(500)    NULL                    COMMENT '验收结论 / 整改要求',
  created_by        BIGINT UNSIGNED NULL                    COMMENT '批次创建人',
  confirmed_by      BIGINT UNSIGNED NULL                    COMMENT '结果登记人',
  confirmed_at      DATETIME        NULL                    COMMENT '结果登记时间',
  remark            VARCHAR(500)    NULL                    COMMENT '验收安排说明',
  created_at        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_batch_code (batch_code),
  KEY idx_batch_project_status (project_id, batch_status),
  KEY idx_batch_shipment (shipment_id),
  CONSTRAINT fk_batch_project FOREIGN KEY (project_id) REFERENCES project (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_batch_notice FOREIGN KEY (notice_id) REFERENCES production_notice (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_batch_shipment FOREIGN KEY (shipment_id) REFERENCES shipment (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_batch_creator FOREIGN KEY (created_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_batch_confirmer FOREIGN KEY (confirmed_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='正式验收批次';

-- 3. 开票记录（一张项目可开多张票，金额为价税合计）
CREATE TABLE IF NOT EXISTS project_invoice (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '开票记录ID',
  project_id        BIGINT UNSIGNED NOT NULL                COMMENT '所属项目ID',
  batch_id          BIGINT UNSIGNED NULL                    COMMENT '来源验收批次',
  invoice_code      VARCHAR(80)     NOT NULL                COMMENT '内部开票编号，如 PRJ-001-IV01',
  invoice_no        VARCHAR(100)    NULL                    COMMENT '税务发票号码',
  invoice_type      VARCHAR(30)     NOT NULL DEFAULT 'VAT_SPECIAL' COMMENT 'VAT_SPECIAL 专票/VAT_NORMAL 普票/EXPORT 出口发票',
  invoice_status    VARCHAR(30)     NOT NULL DEFAULT 'DRAFT' COMMENT 'DRAFT/ISSUED/CANCELLED',
  currency          CHAR(3)         NOT NULL DEFAULT 'CNY'  COMMENT '币种',
  amount            DECIMAL(18,2)   NOT NULL DEFAULT 0      COMMENT '价税合计金额',
  tax_rate          DECIMAL(5,2)    NOT NULL DEFAULT 13.00  COMMENT '税率（%）',
  net_amount        DECIMAL(18,2)   NOT NULL DEFAULT 0      COMMENT '不含税金额',
  tax_amount        DECIMAL(18,2)   NOT NULL DEFAULT 0      COMMENT '税额',
  invoice_date      DATE            NULL                    COMMENT '开票日期',
  issued_by         BIGINT UNSIGNED NULL                    COMMENT '开票登记人',
  issued_at         DATETIME        NULL                    COMMENT '开票登记时间',
  created_by        BIGINT UNSIGNED NULL                    COMMENT '创建人',
  remark            VARCHAR(500)    NULL                    COMMENT '开票说明 / 冲红原因',
  created_at        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_invoice_code (invoice_code),
  UNIQUE KEY uk_invoice_no (invoice_no),
  KEY idx_invoice_project_status (project_id, invoice_status),
  CONSTRAINT fk_invoice_project FOREIGN KEY (project_id) REFERENCES project (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_invoice_batch FOREIGN KEY (batch_id) REFERENCES acceptance_batch (id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_invoice_creator FOREIGN KEY (created_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_invoice_issuer FOREIGN KEY (issued_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='项目开票记录';

-- 4. 回款记录（可关联发票，也支持预收款）
CREATE TABLE IF NOT EXISTS payment_receipt (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '回款记录ID',
  project_id        BIGINT UNSIGNED NOT NULL                COMMENT '所属项目ID',
  invoice_id        BIGINT UNSIGNED NULL                    COMMENT '关联发票（预收款可为空）',
  receipt_code      VARCHAR(80)     NOT NULL                COMMENT '回款单号，如 PRJ-001-RC01',
  receipt_type      VARCHAR(30)     NOT NULL DEFAULT 'PROGRESS' COMMENT 'PREPAY 预收/PROGRESS 进度款/FINAL 尾款/OTHER 其他',
  receipt_status    VARCHAR(30)     NOT NULL DEFAULT 'CONFIRMED' COMMENT 'CONFIRMED/CANCELLED',
  amount            DECIMAL(18,2)   NOT NULL DEFAULT 0      COMMENT '回款金额',
  received_date     DATE            NULL                    COMMENT '到账日期',
  payment_method    VARCHAR(30)     NOT NULL DEFAULT 'BANK' COMMENT 'BANK 银行转账/ACCEPTANCE 承兑/OTHER 其他',
  bank_ref          VARCHAR(100)    NULL                    COMMENT '银行流水号 / 回单号',
  recorded_by       BIGINT UNSIGNED NULL                    COMMENT '登记人',
  recorded_at       DATETIME        NULL                    COMMENT '登记时间',
  remark            VARCHAR(500)    NULL                    COMMENT '回款说明 / 冲销原因',
  created_at        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_receipt_code (receipt_code),
  KEY idx_receipt_project_status (project_id, receipt_status),
  KEY idx_receipt_invoice (invoice_id),
  CONSTRAINT fk_receipt_project FOREIGN KEY (project_id) REFERENCES project (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_receipt_invoice FOREIGN KEY (invoice_id) REFERENCES project_invoice (id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_receipt_recorder FOREIGN KEY (recorded_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='项目回款记录';
