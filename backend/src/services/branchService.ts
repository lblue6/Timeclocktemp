import { Branch as PrismaBranch, Prisma } from '@prisma/client';
import { prisma } from '../config/database';
import { Branch, BranchType, CreateBranchDTO, UpdateBranchDTO } from '../types';
import { SSEService } from './sseService';

/**
 * Service managing SURESTAFF corporate branches and onsite client programs.
 * Provides CRUD operations with code uniqueness enforcement and real-time SSE updates.
 */
export class BranchService {
  /**
   * Maps a Prisma Branch record into the domain Branch DTO.
   */
  private static toDomain(row: PrismaBranch): Branch {
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      type: row.type as BranchType,
      city: row.city,
      state: row.state,
      address: row.address,
      isActive: row.isActive,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  /**
   * Retrieves all branches ordered by type priority and name.
   */
  public static async getAll(activeOnly: boolean = false): Promise<Branch[]> {
    const where: Prisma.BranchWhereInput = activeOnly ? { isActive: true } : {};

    const rows = await prisma.branch.findMany({
      where,
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    });

    return rows.map(BranchService.toDomain);
  }

  /**
   * Retrieves a single branch by its database ID.
   */
  public static async getById(id: number): Promise<Branch | null> {
    const row = await prisma.branch.findUnique({ where: { id } });
    return row ? BranchService.toDomain(row) : null;
  }

  /**
   * Creates a new corporate branch or onsite program.
   */
  public static async create(dto: CreateBranchDTO): Promise<Branch> {
    const normalizedCode = dto.code.trim().toUpperCase();
    const trimmedName = dto.name.trim();

    if (!normalizedCode || !trimmedName) {
      throw new Error('Branch code and name are required.');
    }

    const existing = await prisma.branch.findUnique({ where: { code: normalizedCode } });
    if (existing) {
      throw new Error(`Branch code "${normalizedCode}" already exists.`);
    }

    const created = await prisma.branch.create({
      data: {
        code: normalizedCode,
        name: trimmedName,
        type: dto.type || 'BRANCH',
        city: dto.city?.trim() || null,
        state: dto.state?.trim().toUpperCase() || 'IL',
        address: dto.address?.trim() || null,
        isActive: dto.isActive !== undefined ? dto.isActive : true,
      },
    });

    const branch = BranchService.toDomain(created);
    SSEService.broadcast('BRANCH_UPDATED', { action: 'create', branch });
    return branch;
  }

  /**
   * Updates an existing branch's metadata or active status.
   */
  public static async update(id: number, dto: UpdateBranchDTO): Promise<Branch> {
    const current = await BranchService.getById(id);
    if (!current) {
      throw new Error(`Branch #${id} not found.`);
    }

    const nextCode = dto.code ? dto.code.trim().toUpperCase() : current.code;
    if (nextCode !== current.code) {
      const duplicate = await prisma.branch.findUnique({ where: { code: nextCode } });
      if (duplicate && duplicate.id !== id) {
        throw new Error(`Branch code "${nextCode}" is already in use.`);
      }
    }

    const updated = await prisma.branch.update({
      where: { id },
      data: {
        code: nextCode,
        name: dto.name !== undefined ? dto.name.trim() : current.name,
        type: dto.type ?? current.type,
        city: dto.city !== undefined ? (dto.city ? dto.city.trim() : null) : current.city,
        state: dto.state !== undefined ? (dto.state ? dto.state.trim().toUpperCase() : null) : current.state,
        address: dto.address !== undefined ? (dto.address ? dto.address.trim() : null) : current.address,
        isActive: dto.isActive !== undefined ? dto.isActive : current.isActive,
      },
    });

    const branch = BranchService.toDomain(updated);
    SSEService.broadcast('BRANCH_UPDATED', { action: 'update', branch });
    return branch;
  }

  /**
   * Deletes a branch by ID (associated employees/punches preserve history with null branchId).
   */
  public static async delete(id: number): Promise<boolean> {
    try {
      await prisma.branch.delete({ where: { id } });
      SSEService.broadcast('BRANCH_UPDATED', { action: 'delete', branchId: id });
      return true;
    } catch (err: any) {
      if (err?.code === 'P2025') {
        return false;
      }
      throw err;
    }
  }
}
