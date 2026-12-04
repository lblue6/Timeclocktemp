import bcrypt from 'bcryptjs';
import { Branch as PrismaBranch, Employee as PrismaEmployee, Prisma } from '@prisma/client';
import { prisma } from '../config/database';
import {
  Employee,
  EmployeePublic,
  CreateEmployeeDTO,
  UpdateEmployeeDTO,
} from '../types';
import { SSEService } from './sseService';

type EmployeeWithBranch = PrismaEmployee & { homeBranch?: PrismaBranch | null };

/**
 * Service handling Employee business logic, validation, and PostgreSQL persistence via Prisma.
 */
export class EmployeeService {
  /**
   * Maps a Prisma Employee record into a sanitized EmployeePublic domain object (omitting pinHash).
   */
  private static toPublic(row: EmployeeWithBranch): EmployeePublic {
    return {
      id: row.id,
      badgeNumber: row.badgeNumber,
      firstName: row.firstName,
      lastName: row.lastName,
      department: row.department,
      industry: row.industry,
      role: row.role,
      workArea: row.workArea || 'General',
      homeBranchId: row.homeBranchId ?? null,
      homeBranchCode: row.homeBranch?.code ?? null,
      homeBranchName: row.homeBranch?.name ?? null,
      isActive: row.isActive,
      email: row.email,
      phone: row.phone,
      address: row.address ?? null,
      avatarUrl: row.avatarUrl ?? null,
      hourlyRate: row.hourlyRate !== null ? Number(row.hourlyRate) : null,
      overtimeRate: row.overtimeRate !== null ? Number(row.overtimeRate) : null,
      hireDate: row.hireDate ? row.hireDate.toISOString().split('T')[0] : null,
      emergencyContact: row.emergencyContact,
      lastLoginAt: row.lastLoginAt ? row.lastLoginAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  /**
   * Maps a Prisma Employee record into the full internal Employee object (including pinHash).
   */
  private static toDomain(row: EmployeeWithBranch): Employee {
    return {
      ...EmployeeService.toPublic(row),
      pinHash: row.pinHash,
    };
  }

  /**
   * Retrieves all employees with optional case-insensitive search, active status, and branch filtering.
   */
  public static async getAll(
    search?: string,
    activeOnly: boolean = false,
    branchId?: number
  ): Promise<EmployeePublic[]> {
    const where: Prisma.EmployeeWhereInput = {};

    if (activeOnly) {
      where.isActive = true;
    }

    if (branchId) {
      where.homeBranchId = branchId;
    }

    if (search && search.trim().length > 0) {
      const term = search.trim();
      where.OR = [
        { firstName: { contains: term, mode: 'insensitive' } },
        { lastName: { contains: term, mode: 'insensitive' } },
        { badgeNumber: { contains: term, mode: 'insensitive' } },
        { department: { contains: term, mode: 'insensitive' } },
        { industry: { contains: term, mode: 'insensitive' } },
        { workArea: { contains: term, mode: 'insensitive' } },
      ];
    }

    const rows = await prisma.employee.findMany({
      where,
      include: { homeBranch: true },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
    });

    return rows.map(EmployeeService.toPublic);
  }

  /**
   * Retrieves a single employee by database ID.
   */
  public static async getById(id: number): Promise<EmployeePublic | null> {
    const row = await prisma.employee.findUnique({
      where: { id },
      include: { homeBranch: true },
    });
    return row ? EmployeeService.toPublic(row) : null;
  }

  /**
   * Retrieves raw employee record (including pinHash) by badge number.
   */
  public static async getRawByBadge(badgeNumber: string): Promise<Employee | null> {
    const row = await prisma.employee.findUnique({
      where: { badgeNumber: badgeNumber.trim() },
      include: { homeBranch: true },
    });
    return row ? EmployeeService.toDomain(row) : null;
  }

  /**
   * Creates a new employee with a securely hashed PIN.
   */
  public static async create(dto: CreateEmployeeDTO): Promise<EmployeePublic> {
    const trimmedBadge = dto.badgeNumber.trim();
    const existing = await EmployeeService.getRawByBadge(trimmedBadge);
    if (existing) {
      throw new Error(`Badge number "${trimmedBadge}" is already registered.`);
    }

    const pinHash = await bcrypt.hash(dto.pin.trim(), 10);

    const createdRow = await prisma.employee.create({
      data: {
        badgeNumber: trimmedBadge,
        pinHash,
        firstName: dto.firstName.trim(),
        lastName: dto.lastName.trim(),
        department: dto.department?.trim() || 'FDS Packaging',
        industry: dto.industry?.trim() || 'General',
        role: dto.role?.trim() || 'Employee',
        workArea: dto.workArea?.trim() || 'General',
        homeBranchId: dto.homeBranchId ?? null,
        isActive: dto.isActive !== undefined ? dto.isActive : true,
        email: dto.email?.trim() || null,
        phone: dto.phone?.trim() || null,
        address: dto.address?.trim() || null,
        avatarUrl: dto.avatarUrl?.trim() || null,
        hourlyRate: dto.hourlyRate !== undefined ? dto.hourlyRate : null,
        overtimeRate: dto.overtimeRate !== undefined ? dto.overtimeRate : null,
        hireDate: dto.hireDate ? new Date(dto.hireDate) : null,
        emergencyContact: dto.emergencyContact?.trim() || null,
      },
      include: { homeBranch: true },
    });

    const created = EmployeeService.toPublic(createdRow);
    SSEService.broadcast('EMPLOYEE_UPDATED', { action: 'create', employee: created });
    return created;
  }

  /**
   * Updates an existing employee's details.
   */
  public static async update(id: number, dto: UpdateEmployeeDTO): Promise<EmployeePublic> {
    const current = await EmployeeService.getById(id);
    if (!current) {
      throw new Error(`Employee with ID ${id} not found.`);
    }

    if (dto.badgeNumber && dto.badgeNumber.trim() !== current.badgeNumber) {
      const existingBadge = await EmployeeService.getRawByBadge(dto.badgeNumber);
      if (existingBadge && existingBadge.id !== id) {
        throw new Error(`Badge number "${dto.badgeNumber}" is already in use.`);
      }
    }

    const data: Prisma.EmployeeUncheckedUpdateInput = {
      badgeNumber: dto.badgeNumber ? dto.badgeNumber.trim() : current.badgeNumber,
      firstName: dto.firstName ? dto.firstName.trim() : current.firstName,
      lastName: dto.lastName ? dto.lastName.trim() : current.lastName,
      department: dto.department !== undefined ? dto.department.trim() : current.department,
      industry: dto.industry !== undefined ? dto.industry.trim() : current.industry,
      role: dto.role ? dto.role.trim() : current.role,
      workArea: dto.workArea !== undefined ? dto.workArea.trim() || 'General' : current.workArea,
      homeBranchId: dto.homeBranchId !== undefined ? dto.homeBranchId : current.homeBranchId,
      isActive: dto.isActive !== undefined ? dto.isActive : current.isActive,
    };

    if (dto.email !== undefined) data.email = dto.email ? dto.email.trim() : null;
    if (dto.phone !== undefined) data.phone = dto.phone ? dto.phone.trim() : null;
    if (dto.address !== undefined) data.address = dto.address ? dto.address.trim() : null;
    if (dto.avatarUrl !== undefined) data.avatarUrl = dto.avatarUrl ? dto.avatarUrl.trim() : null;
    if (dto.hourlyRate !== undefined) data.hourlyRate = dto.hourlyRate;
    if (dto.overtimeRate !== undefined) data.overtimeRate = dto.overtimeRate;
    if (dto.hireDate !== undefined) data.hireDate = dto.hireDate ? new Date(dto.hireDate) : null;
    if (dto.emergencyContact !== undefined) {
      data.emergencyContact = dto.emergencyContact ? dto.emergencyContact.trim() : null;
    }

    if (dto.pin && dto.pin.trim().length > 0) {
      data.pinHash = await bcrypt.hash(dto.pin.trim(), 10);
    }

    const updatedRow = await prisma.employee.update({
      where: { id },
      data,
      include: { homeBranch: true },
    });

    const updated = EmployeeService.toPublic(updatedRow);
    SSEService.broadcast('EMPLOYEE_UPDATED', { action: 'update', employee: updated });
    return updated;
  }

  /**
   * Deletes an employee by ID.
   */
  public static async delete(id: number): Promise<boolean> {
    try {
      await prisma.employee.delete({ where: { id } });
      SSEService.broadcast('EMPLOYEE_UPDATED', { action: 'delete', employeeId: id });
      return true;
    } catch (err: any) {
      if (err?.code === 'P2025') {
        return false;
      }
      throw err;
    }
  }

  /**
   * Allows an employee to change their own PIN after verifying their current PIN.
   */
  public static async changePin(badgeNumber: string, currentPin: string, newPin: string): Promise<boolean> {
    const employee = await EmployeeService.getRawByBadge(badgeNumber);
    if (!employee) {
      throw new Error('Invalid Badge Number.');
    }

    if (!employee.isActive) {
      throw new Error('Employee account is inactive.');
    }

    const isMatch = await bcrypt.compare(currentPin.trim(), employee.pinHash);
    if (!isMatch) {
      throw new Error('Current PIN is incorrect.');
    }

    if (newPin.trim().length < 4) {
      throw new Error('New PIN must be at least 4 digits.');
    }

    const newHash = await bcrypt.hash(newPin.trim(), 10);
    await prisma.employee.update({
      where: { id: employee.id },
      data: { pinHash: newHash },
    });

    SSEService.broadcast('EMPLOYEE_UPDATED', { action: 'changePin', badgeNumber });
    return true;
  }

  /**
   * Admin-level PIN reset without requiring the old PIN.
   */
  public static async adminResetPin(employeeId: number, newPin: string): Promise<boolean> {
    if (newPin.trim().length < 4) {
      throw new Error('New PIN must be at least 4 digits.');
    }

    const newHash = await bcrypt.hash(newPin.trim(), 10);
    try {
      await prisma.employee.update({
        where: { id: employeeId },
        data: { pinHash: newHash },
      });
      SSEService.broadcast('EMPLOYEE_UPDATED', { action: 'adminResetPin', employeeId });
      return true;
    } catch (err: any) {
      if (err?.code === 'P2025') {
        return false;
      }
      throw err;
    }
  }

  /**
   * Verifies employee credentials (Badge + PIN) with multi-language error messages.
   */
  public static async verifyCredentials(
    badgeNumber: string,
    pin: string,
    lang: 'en' | 'es' | 'fr' = 'en'
  ): Promise<Employee> {
    const employee = await EmployeeService.getRawByBadge(badgeNumber);
    if (!employee) {
      if (lang === 'es') throw new Error('Número de Tarjeta incorrecto.');
      if (lang === 'fr') throw new Error('Numéro de badge incorrect.');
      throw new Error('Invalid Badge Number.');
    }

    if (!employee.isActive) {
      if (lang === 'es') throw new Error('La cuenta de empleado está inactiva. Comuníquese con su supervisor.');
      if (lang === 'fr') throw new Error('Le compte employé est inactif. Veuillez contacter votre responsable.');
      throw new Error('Employee account is currently inactive. Please contact your manager.');
    }

    const isMatch = await bcrypt.compare(pin.trim(), employee.pinHash);
    if (!isMatch) {
      if (lang === 'es') throw new Error('Número de PIN incorrecto.');
      if (lang === 'fr') throw new Error('Code PIN incorrect.');
      throw new Error('Invalid PIN Number.');
    }

    return employee;
  }
}
