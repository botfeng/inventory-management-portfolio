# 商用冷柜库存管理系统

[English](README.md) · 简体中文

面向商用制冷设备区域代理商的全栈库存管理系统，已交付并用于实际经营。本仓库候选是独立、去品牌化的可运行快照，演示数据均为虚构。

[工程案例](docs/PORTFOLIO_CN.md) · [系统架构](docs/ARCHITECTURE.md) · [本地运行](docs/BUILD_GUIDE.md) · [实机截图](media/README.md)

## 项目负责人及工程贡献

**独立开发者兼技术负责人（Independent Developer & Technical Lead）。** 我独立主导业务需求梳理、系统与数据库设计、功能开发、测试、云端部署及交付，并负责上线判断和后续维护。开发中使用 AI 辅助，功能取舍、验证与交付由我负责。

- **库存业务数字化。** 用库存单据记录入库、出库、盘点与调整，将库存余额、操作审计和冲销关联放入事务流程。
- **打通库存与财务。** 销售出库保存实际成交单价与当时进货价，使历史毛利可以独立于后续商品改价计算。
- **保留 Excel 工作习惯。** 支持层级目录导入校验、按系列导出、按需选择金额与库存列，以及计划任务生成库存表。
- **集成带人工确认的 AI 助手。** 通过 DeepSeek 兼容接口接入受控数据工具。涉及库存变化时先形成草案，由操作员确认并由服务端重新校验。

## 真实业务应用

原系统服务于国内一家商用制冷设备区域代理商，用于日常商品维护、库存查询、出入库、财务记录和数据交换。项目由代理商实际使用，归属代理商业务系统。

## 核心功能

| 模块 | 能力 |
| --- | --- |
| 商品目录 | 系列、子系列、类别、型号、共用图片、价格历史和目录转移 |
| 库存作业 | 入库、出库、盘点、调整、库存校验及整单冲销 |
| 记账财务 | 销售价与进货价快照、按周期汇总、手工成本及软删除 |
| Excel | 导入校验、按系列导出与定时库存快照 |
| 权限及审计 | 密码登录、数据库会话、角色权限和操作记录 |
| AI 应用 | 管理侧查询与操作草案、独立开关控制的顾客推荐 |

## 系统架构与技术栈

Next.js App Router、React 和 TypeScript 构成全栈应用，Zod 用于输入校验，Prisma 连接本地 SQLite 或容器部署的 PostgreSQL。ExcelJS 处理工作簿，Sharp 处理图片，Vitest 和 Playwright 用于验证。原部署采用 Docker Compose 与 Nginx。详见 [架构](docs/ARCHITECTURE.md)、[数据库](docs/DATABASE.md) 和 [部署](docs/DEPLOYMENT.md)。

## 实机截图

![使用虚构数据的本地库存总览](media/screenshots/dashboard.png)

[完整截图](media/README.md) 覆盖顾客目录、库存总览、商品管理、分类、销售出库、流水、Excel 和财务。

## 源码导航

| 内容 | 文件 |
| --- | --- |
| 库存过账和冲销 | [inventory.ts](src/lib/inventory.ts)、[schemas.ts](src/lib/schemas.ts) |
| 财务统计 | [finance.ts](src/lib/finance.ts)、[finance-calculations.ts](src/lib/finance-calculations.ts) |
| 目录与导入导出 | [catalog.ts](src/lib/catalog.ts)、[catalog-move.ts](src/lib/catalog-move.ts)、[excel.ts](src/lib/excel.ts) |
| 会话与权限 | [auth.ts](src/lib/auth.ts)、[permissions.ts](src/lib/permissions.ts) |
| AI 工具与控制 | [service.ts](src/lib/ai/service.ts) |
| 接口 | [API 指南](docs/API.md) |

## 本地开发与部署

按 [本地运行指南](docs/BUILD_GUIDE.md) 安装依赖，用新建的 SQLite 数据库和虚构种子启动。另有 [PostgreSQL 容器示例](docs/DEPLOYMENT.md)。

## 安全与隐私

演示账号由本地运行者设置，AI 默认关闭。原库、运营资料、企业素材和生产凭据保留在私有工程。[安全与授权审计](docs/SECURITY.md) · [发布前检查](docs/RELEASE_REVIEW.md)
