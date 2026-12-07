export const PERMISSIONS = {
  CATALOG_READ: "catalog.read",
  CATALOG_WRITE: "catalog.write",
  PRICE_READ: "price.read",
  PRICE_WRITE: "price.write",
  INVENTORY_READ: "inventory.read",
  INVENTORY_WRITE: "inventory.write",
  FINANCE_READ: "finance.read",
  FINANCE_WRITE: "finance.write",
  USER_MANAGE: "user.manage",
  ROLE_MANAGE: "role.manage",
  AUDIT_READ: "audit.read",
  EXCEL_IMPORT: "excel.import",
  EXCEL_EXPORT: "excel.export",
  SETTINGS_MANAGE: "settings.manage",
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const PERMISSION_DEFINITIONS: Array<{
  key: PermissionKey;
  name: string;
  description: string;
}> = [
  { key: PERMISSIONS.CATALOG_READ, name: "查看商品", description: "查看系列和商品资料" },
  { key: PERMISSIONS.CATALOG_WRITE, name: "管理商品", description: "新增、编辑、归档系列和商品" },
  { key: PERMISSIONS.PRICE_READ, name: "查看价格", description: "查看进货价、批发价和建议零售价" },
  { key: PERMISSIONS.PRICE_WRITE, name: "管理价格", description: "修改三档价格和价格规则" },
  { key: PERMISSIONS.INVENTORY_READ, name: "查看库存", description: "查看准确库存和库存流水" },
  { key: PERMISSIONS.INVENTORY_WRITE, name: "管理库存", description: "入库、出库、盘点、调整和冲销" },
  { key: PERMISSIONS.FINANCE_READ, name: "查看财务", description: "查看营收、成本和利润" },
  { key: PERMISSIONS.FINANCE_WRITE, name: "财务记账", description: "新增和删除手工成本" },
  { key: PERMISSIONS.USER_MANAGE, name: "管理账号", description: "新增、停用和重置管理员账号" },
  { key: PERMISSIONS.ROLE_MANAGE, name: "管理角色", description: "配置角色及权限" },
  { key: PERMISSIONS.AUDIT_READ, name: "查看审计", description: "查看系统操作记录" },
  { key: PERMISSIONS.EXCEL_IMPORT, name: "导入 Excel", description: "批量导入系列和商品" },
  { key: PERMISSIONS.EXCEL_EXPORT, name: "导出 Excel", description: "按系列导出完整价格表" },
  { key: PERMISSIONS.SETTINGS_MANAGE, name: "系统设置", description: "配置价格建议等系统规则" },
];
