# 制造企业项目交付管理系统

毕业设计项目 —— 以项目为主线的制造企业项目交付全过程管理平台。

## 技术栈

| 层 | 选型 |
|---|---|
| 前端 | React 18.3 + Vite 5 + Ant Design 5 + React Router 6 + ECharts |
| 后端 | Node.js 22 + Express 4 + Sequelize 6 |
| 数据库 | MySQL 5.7（本地 3306，数据库 `project_delivery`，utf8mb4） |
| 鉴权 | JWT（jsonwebtoken）+ bcryptjs |
| 文件 | multer 上传，静态目录 `/uploads` |

## 快速开始

```bash
# 前端
cd client
npm install
npm run dev        # http://localhost:5173

# 后端（另开一个终端）
cd server
npm install
npm run seed       # 初始化演示数据（可加 --force 重建）
npm run dev        # http://localhost:8080
```

演示账号（密码统一 `123456`）：`admin`（系统管理员）、`zhangsan`（项目经理）、`lisi`（项目工程师）、`wangwu`（采购）、`chenjiu`（客户账号）。

前端已配置代理：`/api` 自动转发到 `http://127.0.0.1:8080`，本地不需要处理跨域。

验证后端是否正常：

```bash
curl http://127.0.0.1:8080/api/health
```

## 目录结构

```
project-delivery/
├── client/                 前端（React 18 + Vite 5 + antd 5）
│   ├── public/             静态资源
│   ├── src/
│   │   ├── api/            请求封装与接口模块
│   │   ├── assets/         图片、Logo
│   │   ├── components/     通用业务组件
│   │   ├── layout/         布局与菜单配置
│   │   ├── pages/          业务页面
│   │   ├── router/         路由表
│   │   ├── styles/         全局样式
│   │   └── utils/          工具函数
│   ├── dist/               构建产物（npm run build 生成）
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   └── .npmrc              镜像源配置
├── server/                 后端（Express 4 + Sequelize 6）
│   ├── src/
│   │   ├── config/         数据库等配置
│   │   ├── controllers/    控制器
│   │   ├── middleware/     中间件（鉴权、异常）
│   │   ├── models/         Sequelize 模型
│   │   ├── routes/         路由
│   │   └── utils/          工具
│   ├── sql/                建表脚本
│   ├── uploads/            上传文件
│   ├── .env                本地环境变量（不入库）
│   ├── .env.example        环境变量模板
│   └── package.json
├── docs/                   开发文档
└── README.md
```

## 开发文档

| 文档 | 内容 |
|---|---|
| [docs/01-项目说明.md](docs/01-项目说明.md) | 业务背景、角色、阶段、功能模块 |
| [docs/02-目录结构.md](docs/02-目录结构.md) | 每个目录放什么、怎么新增页面 |
| [docs/03-接口规范.md](docs/03-接口规范.md) | 响应格式、分页、鉴权、错误码 |
| [docs/04-数据库设计.md](docs/04-数据库设计.md) | 17 张表现状、5.7 适配说明 |
| [docs/05-开发计划.md](docs/05-开发计划.md) | 里程碑与优先级 |

## 当前进度

- [x] 工程骨架（前端布局、菜单、路由、占位页、请求封装）
- [x] 后端可运行（健康检查、项目接口）
- [x] 数据库建模与建表（前三批 17 张表，含组合外键）
- [x] Sequelize 模型与关联、演示数据（12 项目 / 60 阶段 / 60 任务 / 4 问题）
- [x] 项目列表与详情接口改为真实数据库查询
- [x] 登录鉴权（JWT + bcrypt）与 RBAC 菜单权限（角色-菜单 101 条授权，侧边栏按角色过滤，路由级 403 守卫）
- [x] 项目管理列表页（指标卡、状态 Tab、关键词/类型筛选、阶段进度、类型分布与月度统计、风险预警、新建项目、详情抽屉）
- [ ] 任务管理、物料采购等其余业务页面（在 Trae 里按设计稿开发）

## 约定

- 所有接口统一返回 `{ code, message, data }`，`code === 0` 为成功。
- 前端用 `@` 指向 `client/src`。
- 金额用 `DECIMAL(18,2)`，禁止用浮点数。
- 主键 `BIGINT UNSIGNED`，前端 id 按字符串处理。
- 数据库表名、字段名、目录名一律小写英文，不用中文。
