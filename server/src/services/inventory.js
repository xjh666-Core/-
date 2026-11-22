const { StockIn, StockInItem, MaterialIssue, MaterialIssueItem } = require('../models')

const num = (v) => Number(v || 0)
const round3 = (v) => Math.round(Number(v || 0) * 1000) / 1000
const materialKey = (row) => String(row.material_code || row.material_name || '').trim()

/** 已确认入库 - 已确认领用 = 当前结存（按项目 + 物料编码汇总） */
async function inventoryOf(projectId) {
  const inRows = await StockInItem.findAll({
    include: [
      {
        model: StockIn,
        as: 'stockIn',
        attributes: [],
        required: true,
        where: { project_id: projectId, stock_in_status: 'CONFIRMED' },
      },
    ],
  })
  const outRows = await MaterialIssueItem.findAll({
    include: [
      {
        model: MaterialIssue,
        as: 'issue',
        attributes: [],
        required: true,
        where: { project_id: projectId, issue_status: 'CONFIRMED' },
      },
    ],
  })
  const map = new Map()
  const touch = (row) => {
    const key = materialKey(row)
    if (!map.has(key)) {
      map.set(key, {
        materialCode: row.material_code || '',
        materialName: row.material_name,
        specModel: row.spec_model || '',
        unit: row.unit || '',
        inQty: 0,
        outQty: 0,
        balanceQty: 0,
      })
    }
    return map.get(key)
  }
  for (const row of inRows) touch(row).inQty += num(row.quantity)
  for (const row of outRows) touch(row).outQty += num(row.issued_qty)
  return Array.from(map.values())
    .map((rec) => ({
      ...rec,
      inQty: round3(rec.inQty),
      outQty: round3(rec.outQty),
      balanceQty: round3(rec.inQty - rec.outQty),
    }))
    .sort((a, b) => a.materialCode.localeCompare(b.materialCode))
}

module.exports = { inventoryOf, materialKey }
