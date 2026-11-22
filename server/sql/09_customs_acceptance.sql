-- ============================================================
-- 项目交付管理系统 · 第九批：报关单证与客户签收
-- 目标环境：MySQL 5.7.19 / InnoDB / utf8mb4
-- 依赖：第八批出货单
-- 内容：1) 报关单  2) 报关单证明细  3) 客户签收单
-- 说明：出货单生成时同步建报关单，关务准备单证后提交、放行；
--       报关放行且出货已确认时自动生成客户签收待办。
-- ============================================================
SET NAMES utf8mb4;
USE project_delivery;

-- 1. 报关单（一张出货单对应一张报关单）
CREATE TABLE IF NOT EXISTS customs_declaration (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '报关单ID',
  project_id        BIGINT UNSIGNED NOT NULL                COMMENT '所属项目ID',
  notice_id         BIGINT UNSIGNED NOT NULL                COMMENT '来源生产通知单',
  shipment_id       BIGINT UNSIGNED NOT NULL                COMMENT '来源出货单',
  declaration_code  VARCHAR(80)     NOT NULL                COMMENT '报关单号，如 SH01-CD01',
  customs_type      VARCHAR(30)     NOT NULL DEFAULT 'NORMAL' COMMENT 'NORMAL/EXPRESS/EXEMPT',
  customs_status    VARCHAR(30)     NOT NULL DEFAULT 'DRAFT' COMMENT 'DRAFT/SUBMITTED/RELEASED/EXEMPT/CANCELLED',
  customs_broker    VARCHAR(100)    NULL                    COMMENT '报关行 / 货代',
  port_name         VARCHAR(100)    NULL                    COMMENT '出境口岸',
  invoice_no        VARCHAR(100)    NULL                    COMMENT '商业发票号',
  currency          VARCHAR(10)     NOT NULL DEFAULT 'CNY'  COMMENT '币种 CNY/USD/EUR',
  amount            DECIMAL(18,2)   NOT NULL DEFAULT 0      COMMENT '申报金额',
  declaration_date  DATE            NULL                    COMMENT '申报日期',
  release_date      DATE            NULL                    COMMENT '放行日期',
  submitted_by      BIGINT UNSIGNED NULL                    COMMENT '递交人（关务）',
  submitted_at      DATETIME        NULL                    COMMENT '递交时间',
  released_by       BIGINT UNSIGNED NULL                    COMMENT '放行人（关务）',
  released_at       DATETIME        NULL                    COMMENT '放行时间',
  remark            VARCHAR(500)    NULL                    COMMENT '报关说明',
  created_at        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_declaration_code (declaration_code),
  UNIQUE KEY uk_declaration_shipment (shipment_id),
  KEY idx_declaration_project_status (project_id, customs_status),
  CONSTRAINT fk_declaration_project FOREIGN KEY (project_id) REFERENCES project (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_declaration_notice FOREIGN KEY (notice_id) REFERENCES production_notice (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_declaration_shipment FOREIGN KEY (shipment_id) REFERENCES shipment (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_declaration_submitter FOREIGN KEY (submitted_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_declaration_releaser FOREIGN KEY (released_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='报关单';

-- 2. 报关单证明细（商业发票、装箱单、合同、EC、核放单等）
CREATE TABLE IF NOT EXISTS customs_document (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '单证明细ID',
  declaration_id BIGINT UNSIGNED NOT NULL                COMMENT '所属报关单',
  doc_type       VARCHAR(30)     NOT NULL                COMMENT 'INVOICE/PACKING_LIST/CONTRACT/EC/RELEASE/OTHER',
  doc_name       VARCHAR(100)    NOT NULL                COMMENT '单证名称',
  doc_no         VARCHAR(100)    NULL                    COMMENT '单证编号',
  doc_status     VARCHAR(20)     NOT NULL DEFAULT 'PENDING' COMMENT 'PENDING/READY/WAIVED',
  sort_order     INT             NOT NULL DEFAULT 0      COMMENT '排序号',
  ready_by       BIGINT UNSIGNED NULL                    COMMENT '单证确认人',
  ready_at       DATETIME        NULL                    COMMENT '单证确认时间',
  remark         VARCHAR(500)    NULL                    COMMENT '单证说明',
  created_at     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  KEY idx_document_declaration (declaration_id),
  CONSTRAINT fk_document_declaration FOREIGN KEY (declaration_id) REFERENCES customs_declaration (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_document_ready FOREIGN KEY (ready_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='报关单证明细';

-- 3. 客户签收单（一张出货单对应一张签收单，报关放行且出货后生成）
CREATE TABLE IF NOT EXISTS customer_acceptance (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '客户签收单ID',
  project_id         BIGINT UNSIGNED NOT NULL                COMMENT '所属项目ID',
  notice_id          BIGINT UNSIGNED NOT NULL                COMMENT '来源生产通知单',
  shipment_id        BIGINT UNSIGNED NOT NULL                COMMENT '来源出货单',
  acceptance_code    VARCHAR(80)     NOT NULL                COMMENT '签收单号，如 SH01-AC01',
  acceptance_status  VARCHAR(30)     NOT NULL DEFAULT 'PENDING' COMMENT 'PENDING/ACCEPTED/REJECTED/CONDITIONAL',
  accepted_qty       DECIMAL(12,3)   NOT NULL DEFAULT 1      COMMENT '签收数量',
  arrival_date       DATE            NULL                    COMMENT '到货日期',
  sign_date          DATE            NULL                    COMMENT '客户签收日期',
  signer_name        VARCHAR(100)    NULL                    COMMENT '客户签收人',
  signer_title       VARCHAR(100)    NULL                    COMMENT '客户签收人职务',
  issue_count        INT             NOT NULL DEFAULT 0      COMMENT '签收问题数',
  signed_by          BIGINT UNSIGNED NULL                    COMMENT '系统登记人',
  signed_at          DATETIME        NULL                    COMMENT '登记时间',
  remark             VARCHAR(500)    NULL                    COMMENT '签收说明 / 遗留问题',
  created_at         DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at         DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_acceptance_code (acceptance_code),
  UNIQUE KEY uk_acceptance_shipment (shipment_id),
  KEY idx_acceptance_project_status (project_id, acceptance_status),
  CONSTRAINT fk_acceptance_project FOREIGN KEY (project_id) REFERENCES project (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_acceptance_notice FOREIGN KEY (notice_id) REFERENCES production_notice (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_acceptance_shipment FOREIGN KEY (shipment_id) REFERENCES shipment (id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_acceptance_signer FOREIGN KEY (signed_by) REFERENCES sys_user (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='客户签收单';
