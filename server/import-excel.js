const XLSX = require('xlsx');
const { sequelize, models } = require('./src/models');
const { Project, SysUser: User } = models; // 这里的 User 对应 models 里的 SysUser

const filePath = 'C:\\Users\\熊嘉豪\\Desktop\\珠海交付组项目状态表-20261201 (1).xlsx';

async function importExcel() {
    try {
        await sequelize.authenticate();
        console.log('Database connected.');

        // 同步数据库结构前，先暂时禁用外键约束，同步完后再启用
        await sequelize.query('SET FOREIGN_KEY_CHECKS = 0');
        await Project.sync({ force: true }); // 强制重新创建项目表
        await sequelize.query('SET FOREIGN_KEY_CHECKS = 1');
        console.log('Database synchronized.');

        // 删除旧项目数据
        await Project.destroy({ where: {}, truncate: { cascade: true } });
        console.log('Old project data cleared.');

        const workbook = XLSX.readFile(filePath);
        const sheetsToImport = [
            { name: '在制项目', defaultStatus: '方案中' },
            { name: '结束项目', forceStatus: '已出货' }
        ];

        const projectsToInsert = [];
        const users = await User.findAll();
        const userMap = {};
        users.forEach(u => {
            userMap[u.real_name] = u.id;
        });

        for (const sheetInfo of sheetsToImport) {
            const worksheet = workbook.Sheets[sheetInfo.name];
            if (!worksheet) {
                console.warn(`Sheet "${sheetInfo.name}" not found, skipping.`);
                continue;
            }
            const data = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
            let currentProjectCode = '';
            let currentPaName = '';
            let currentPmName = '';
            let currentShippingLocation = '';
            let currentShippingCountry = '';

            for (let i = 0; i < data.length; i++) {
                const row = data[i];
                if (!row || row.length === 0) continue;

                // 跳过表头行 (如果第一列是"序号"或者第二列是"项目代号")
                if (row[0] === '序号' || row[1] === '项目代号') continue;

                if (row[1]) currentProjectCode = row[1];
                if (row[7]) currentPaName = row[7];
                if (row[8]) currentPmName = row[8];
                if (row[5]) currentShippingLocation = row[5];
                if (row[6]) currentShippingCountry = row[6];

                const planActual = row[9];
                if (planActual === '计划') {
                    const paName = row[7] || currentPaName;
                    const pmName = row[8] || currentPmName;
                    const projectName = String(row[2] || '');
                    
                    // 提取项目专案逻辑优化：
                    // 1. 优先级最高：表格中的“项目代号”列 (row[1] 或继承自合并单元格的 currentProjectCode)
                    // 2. 优先级次之：项目名称中的第一个单词
                    // 3. 对提取出的代号进行清洗：遇到 - 或 , 或空格进行截断，提取核心专案名 (如 Huashan-S -> Huashan)
                    
                    let rawCode = String(row[1] || currentProjectCode || '').trim();
                    if (!rawCode) {
                        rawCode = projectName.split(' ')[0];
                    }
                    
                    // 清洗逻辑：提取核心标识符
                    let extractedCode = rawCode.split(/[\s\n\-,]/)[0];
                    
                    // 如果清洗后太短或无效，保留原始第一段
                    if (!extractedCode || extractedCode.length < 2) {
                        extractedCode = rawCode.split(/[\s\n]/)[0];
                    }

                    const project = {
                        project_code: extractedCode || 'UNKNOWN',
                        project_name: projectName,
                        project_no: String(row[3] || ''),
                        quantity: parseInt(row[4]) || 1,
                        shipping_location: String(row[5] || currentShippingLocation || ''),
                        shipping_country: String(row[6] || currentShippingCountry || ''),
                        pa_name: paName,
                        pm_name: pmName,
                        pa_id: userMap[paName] || null,
                        project_manager_id: userMap[pmName] || null,
                        project_status: sheetInfo.forceStatus || String(row[18] || sheetInfo.defaultStatus),
                        progress_status: String(row[19] || ''),
                        risk_level: String(row[20] || '低风险'),
                        highlight_issues: String(row[21] || ''),
                        eta: row[17] ? (typeof row[17] === 'number' ? XLSX.SSF.format('YYYY-MM-DD', row[17]) : String(row[17])) : '待定',
                        created_at: new Date(),
                        updated_at: new Date()
                    };
                    projectsToInsert.push(project);
                }
            }
            console.log(`Processed sheet "${sheetInfo.name}", found ${projectsToInsert.length} projects total so far.`);
        }

        if (projectsToInsert.length > 0) {
            await Project.bulkCreate(projectsToInsert);
            console.log(`Successfully imported ${projectsToInsert.length} projects total.`);
        } else {
            console.log('No projects found to import.');
        }

        process.exit(0);
    } catch (error) {
        console.error('Error importing Excel:', error);
        process.exit(1);
    }
}

importExcel();
