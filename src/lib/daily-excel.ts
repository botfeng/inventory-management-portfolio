import "server-only";

import { mkdir, readdir, readFile, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { db } from "@/lib/db";
import { exportInventoryWorkbook } from "@/lib/excel";

const SETTING_KEY = "daily_excel_config";
const FILE_PREFIX = "portfolio-daily-inventory-";

export const dailyExcelConfigSchema = z.object({
  enabled: z.boolean().default(true),
  includePurchasePrice: z.boolean().default(true),
  includeWholesalePrice: z.boolean().default(true),
  includeRetailPrice: z.boolean().default(true),
  includeInventory: z.boolean().default(true),
  retentionDays: z.union([z.literal(3), z.literal(7), z.literal(30)]).default(7),
});

export type DailyExcelConfig = z.infer<typeof dailyExcelConfigSchema>;

export type DailyExcelFile = {
  name: string;
  size: number;
  createdAt: string;
};

const defaultConfig: DailyExcelConfig = {
  enabled: true,
  includePurchasePrice: true,
  includeWholesalePrice: true,
  includeRetailPrice: true,
  includeInventory: true,
  retentionDays: 7,
};

function exportDirectory() {
  return process.env.DAILY_EXCEL_DIR || path.join(process.cwd(), "data", "daily-excel");
}

function shanghaiTimestamp(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}-${value.hour}${value.minute}${value.second}`;
}

export async function getDailyExcelConfig() {
  const setting = await db.systemSetting.findUnique({ where: { key: SETTING_KEY } });
  if (!setting) return defaultConfig;
  try {
    return dailyExcelConfigSchema.parse(JSON.parse(setting.value));
  } catch {
    return defaultConfig;
  }
}

export async function saveDailyExcelConfig(input: DailyExcelConfig) {
  const config = dailyExcelConfigSchema.parse(input);
  await db.systemSetting.upsert({
    where: { key: SETTING_KEY },
    update: { value: JSON.stringify(config) },
    create: { key: SETTING_KEY, value: JSON.stringify(config) },
  });
  await cleanupDailyExcelFiles(config.retentionDays);
  return config;
}

export async function listDailyExcelFiles(): Promise<DailyExcelFile[]> {
  const directory = exportDirectory();
  await mkdir(directory, { recursive: true });
  const names = (await readdir(directory)).filter((name) => name.startsWith(FILE_PREFIX) && name.endsWith(".xlsx"));
  const files = await Promise.all(names.map(async (name) => {
    const info = await stat(path.join(directory, name));
    return { name, size: info.size, createdAt: info.mtime.toISOString() };
  }));
  return files.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function cleanupDailyExcelFiles(retentionDays: number) {
  const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
  const files = await listDailyExcelFiles();
  await Promise.all(files.filter((file) => new Date(file.createdAt).getTime() < cutoff).map((file) =>
    unlink(path.join(exportDirectory(), file.name)),
  ));
}

export async function generateDailyExcel(config: DailyExcelConfig) {
  const buffer = await exportInventoryWorkbook({
    includePurchasePrice: config.includePurchasePrice,
    includeWholesalePrice: config.includeWholesalePrice,
    includeRetailPrice: config.includeRetailPrice,
    includeInventory: config.includeInventory,
  });
  const name = `${FILE_PREFIX}${shanghaiTimestamp(new Date())}.xlsx`;
  await mkdir(exportDirectory(), { recursive: true });
  await writeFile(path.join(exportDirectory(), name), buffer);
  await cleanupDailyExcelFiles(config.retentionDays);
  return { name, bytes: buffer.length };
}

export async function readDailyExcelFile(name: string) {
  if (!/^portfolio-daily-inventory-[0-9-]+\.xlsx$/.test(name)) throw new Error("文件名无效");
  return readFile(path.join(exportDirectory(), name));
}
