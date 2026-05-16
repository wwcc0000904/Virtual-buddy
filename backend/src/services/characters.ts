/**
 * P4 进阶版 — 角色配置中心
 *
 * 兼容层：保留旧的函数签名，内部从 DB 读取
 * ws/index.ts 等模块通过 getCharacter(id) 获取角色
 */

import {
  getCharacterById,
  getAllCharacters as dbGetAll,
  getDefaultCharacterDetail,
} from './characterDb.js';

export { initCharacterDB } from './characterDb.js';

// 旧接口（保持兼容，供 ws/index.ts 使用）
export interface Character {
  id: string;
  name: string;
  avatar: string;
  description: string;
  systemPrompt: string;
  greeting: string;
}

/** 获取所有角色（不包含 systemPrompt，给前端用） */
export function getAllCharacters() {
  return dbGetAll();
}

/** 根据 ID 获取完整角色信息（含 systemPrompt，后端用） */
export function getCharacter(id: string): Character | undefined {
  const detail = getCharacterById(id);
  if (!detail) return undefined;
  return {
    id: detail.id,
    name: detail.name,
    avatar: detail.avatar,
    description: detail.description,
    systemPrompt: detail.system_prompt,
    greeting: detail.greeting,
  };
}

/** 获取默认角色 */
export function getDefaultCharacter(): Character {
  const detail = getDefaultCharacterDetail();
  return {
    id: detail.id,
    name: detail.name,
    avatar: detail.avatar,
    description: detail.description,
    systemPrompt: detail.system_prompt,
    greeting: detail.greeting,
  };
}
