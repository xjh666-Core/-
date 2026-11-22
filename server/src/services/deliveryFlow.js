const { Shipment, CustomsDeclaration, CustomsDocument, CustomerAcceptance, ArrivalRecord } = require('../models')

const STANDARD_DOCUMENTS = [
  { doc_type: 'INVOICE', doc_name: '商业发票', sort_order: 1 },
  { doc_type: 'PACKING_LIST', doc_name: '装箱单', sort_order: 2 },
  { doc_type: 'CONTRACT', doc_name: '销售合同', sort_order: 3 },
  { doc_type: 'EC', doc_name: 'EC 单', sort_order: 4 },
  { doc_type: 'RELEASE', doc_name: '核放单', sort_order: 5 },
]

/** 出货单生成后，同步建立报关单和标准单证清单（幂等） */
async function ensureCustomsDeclaration(shipment, { transaction } = {}) {
  if (!shipment || shipment.shipment_status === 'CANCELLED') return null

  let declaration = await CustomsDeclaration.findOne({
    where: { shipment_id: shipment.id },
    transaction,
  })
  if (!declaration) {
    declaration = await CustomsDeclaration.create(
      {
        project_id: shipment.project_id,
        notice_id: shipment.notice_id,
        shipment_id: shipment.id,
        declaration_code: `${shipment.shipment_code}-CD01`,
        customs_type: 'NORMAL',
        customs_status: 'DRAFT',
        currency: 'CNY',
        amount: 0,
        remark: '出货单生成后自动建立，待关务准备报关单证',
        created_at: new Date(),
        updated_at: new Date(),
      },
      { transaction },
    )
  }

  const docCount = await CustomsDocument.count({ where: { declaration_id: declaration.id }, transaction })
  if (!docCount) {
    await CustomsDocument.bulkCreate(
      STANDARD_DOCUMENTS.map((doc) => ({
        declaration_id: declaration.id,
        doc_type: doc.doc_type,
        doc_name: doc.doc_name,
        doc_status: 'PENDING',
        sort_order: doc.sort_order,
        remark: '待关务上传 / 核对',
        created_at: new Date(),
        updated_at: new Date(),
      })),
      { transaction },
    )
  }

  return declaration
}

/** 报关已放行（或无需报关）且出货已确认后，生成客户签收待办（幂等） */
async function maybeCreateCustomerAcceptance(declaration, { transaction } = {}) {
  if (!declaration || !['RELEASED', 'EXEMPT'].includes(declaration.customs_status)) return null

  const shipment = await Shipment.findByPk(declaration.shipment_id, { transaction })
  if (!shipment || shipment.shipment_status !== 'SHIPPED') return null

  let acceptance = await CustomerAcceptance.findOne({
    where: { shipment_id: shipment.id },
    transaction,
  })
  if (acceptance) return acceptance

  return CustomerAcceptance.create(
    {
      project_id: declaration.project_id,
      notice_id: declaration.notice_id,
      shipment_id: shipment.id,
      acceptance_code: `${shipment.shipment_code}-AC01`,
      acceptance_status: 'PENDING',
      accepted_qty: shipment.packing_qty || 1,
      issue_count: 0,
      remark: '报关放行且出货完成，待客户签收',
      created_at: new Date(),
      updated_at: new Date(),
    },
    { transaction },
  )
}

/** 出货确认后建立到货现场调试记录（幂等） */
async function ensureArrivalRecord(shipment, { transaction } = {}) {
  if (!shipment || shipment.shipment_status !== 'SHIPPED') return null

  let arrival = await ArrivalRecord.findOne({ where: { shipment_id: shipment.id }, transaction })
  if (arrival) return arrival

  return ArrivalRecord.create(
    {
      project_id: shipment.project_id,
      notice_id: shipment.notice_id,
      shipment_id: shipment.id,
      arrival_code: `${shipment.shipment_code}-AR01`,
      arrival_status: 'PENDING',
      arrival_qty: shipment.packing_qty || 1,
      check_result: 'PENDING',
      debug_result: 'PENDING',
      issue_count: 0,
      remark: '出货已确认，待售后登记到货与现场调试',
      created_at: new Date(),
      updated_at: new Date(),
    },
    { transaction },
  )
}

/** 出货取消时同步取消尚未放行的报关单 */
async function cancelCustomsForShipment(shipmentId, { transaction } = {}) {
  await CustomsDeclaration.update(
    { customs_status: 'CANCELLED', updated_at: new Date() },
    { where: { shipment_id: shipmentId, customs_status: ['DRAFT', 'SUBMITTED'] }, transaction },
  )
}

module.exports = {
  STANDARD_DOCUMENTS,
  ensureCustomsDeclaration,
  maybeCreateCustomerAcceptance,
  cancelCustomsForShipment,
  ensureArrivalRecord,
}
