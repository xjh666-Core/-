const XLSX = require('xlsx');
const path = require('path');

const filePath = 'C:\\Users\\熊嘉豪\\Desktop\\珠海交付组项目状态表-20261201 (1).xlsx';

try {
    const workbook = XLSX.readFile(filePath);
    const sheetNames = workbook.SheetNames;
    console.log('Sheet Names:', sheetNames);

    // 读取“在制项目”工作表
    const targetSheetName = '在制项目';
    const worksheet = workbook.Sheets[targetSheetName];
    if (!worksheet) {
        console.error(`Sheet "${targetSheetName}" not found.`);
        process.exit(1);
    }
    const data = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

    // 提取字段并转换为 JSON
    const headers = data[0];
    const projects = [];
    let currentProjectCode = '';

    for (let i = 1; i < data.length; i++) {
        const row = data[i];
        if (!row || row.length === 0) continue;

        // 如果项目代号有值，更新当前项目代号
        if (row[1]) {
            currentProjectCode = row[1];
        }

        // 只处理“计划”行，或者通过其他方式合并数据
        const planActual = row[9];
        if (planActual === '计划') {
            const project = {
                project_code: currentProjectCode,
                project_name: row[2],
                project_no: row[3],
                quantity: row[4],
                shipping_location: row[5],
                shipping_country: row[6],
                pa: row[7],
                pm: row[8],
                project_status: row[18],
                progress_status: row[19],
                risk_level: row[20],
                highlight_issues: row[21],
                eta: row[17] ? (typeof row[17] === 'number' ? XLSX.SSF.format('YYYY-MM-DD', row[17]) : row[17]) : '待定'
            };
            projects.push(project);
        }
    }

    console.log('--- Extracted Projects (JSON) ---');
    console.log(JSON.stringify(projects.slice(0, 5), null, 2));
} catch (error) {
    console.error('Error reading Excel file:', error.message);
}
