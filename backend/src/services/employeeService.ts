import bcrypt from 'bcryptjs';
import { db } from '../config/database';
import {
  Employee,
  EmployeePublic,
  CreateEmployeeDTO,
  UpdateEmployeeDTO,
} from '../types';
import { SSEService } from './sseService';

/**
 * Service handling Employee business logic, validation, and data persistence.
 */
export class EmployeeService {
  /**
   * Formats raw SQLite database record into clean EmployeePublic domain object.
   */
  private static toPublic(row: any): EmployeePublic {
    return {
      id: row.id,
      badgeNumber: row.badge_number,
      firstName: row.first_name,
      lastName: row.last_name,
      department: row.department,
      role: row.role,
      isActive: Boolean(row.is_active),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  /**
   * Retrieves all employees with optional search query and active status filtering.
   */
  public static getAll(search?: string, activeOnly: boolean = false): EmployeePublic[] {
    let query = `
      SELECT id, badge_number, first_name, last_name, department, role, is_active, created_at, updated_at
      FROM employees
      WHERE 1=1
    `;
    const params: any[] = [];

    if (activeOnly) {
      query += ' AND is_active = 1';
    }

    if (search && search.trim().length > 0) {
      const searchTerm = `%${search.trim()}%`;
      query += ' AND (first_name LIKE ? OR last_name LIKE ? OR badge_number LIKE ? OR department LIKE ?)';
      params.push(searchTerm, searchTerm, searchTerm, searchTerm);
    }

    query += ' ORDER BY first_name ASC, last_name ASC';

    const rows = db.prepare(query).all(...params);
    return rows.map(EmployeeService.toPublic);
  }

  /**
   * Retrieves a single employee by database ID.
   */
  public static getById(id: number): EmployeePublic | null {
    const row = db.prepare(`
      SELECT id, badge_number, first_name, last_name, department, role, is_active, created_at, updated_at
      FROM employees
      WHERE id = ?
    `).get(id);

    return row ? EmployeeService.toPublic(row) : null;
  }

  /**
   * Retrieves raw employee record (including pin_hash) by badge number.
   */
  public static getRawByBadge(badgeNumber: string): Employee | null {
    const row = db.prepare(`
      SELECT id, badge_number, pin_hash, first_name, last_name, department, role, is_active, created_at, updated_at
      FROM employees
      WHERE badge_number = ?
    `).get(badgeNumber.trim()) as any;

    if (!row) return null;

    return {
      id: row.id,
      badgeNumber: row.badge_number,
      pinHash: row.pin_hash,
      firstName: row.first_name,
      lastName: row.last_name,
      department: row.department,
      role: row.role,
      isActive: Boolean(row.is_active),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  /**
   * Creates a new employee with a securely hashed PIN.
   */
  public static create(dto: CreateEmployeeDTO): EmployeePublic {
    // Validate uniqueness of badge number
    const existing = EmployeeService.getRawByBadge(dto.badgeNumber);
    if (existing) {
      throw new Error(`Badge number "${dto.badgeNumber}" is already registered.`);
    }

    const saltRounds = 10;
    const pinHash = bcrypt.hashSync(dto.pin.trim(), saltRounds);

    const stmt = db.prepare(`
      INSERT INTO employees (badge_number, pin_hash, first_name, last_name, department, role, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const result = stmt.run(
      dto.badgeNumber.trim(),
      pinHash,
      dto.firstName.trim(),
      dto.lastName.trim(),
      dto.department?.trim() || 'General',
      dto.role?.trim() || 'Employee',
      dto.isActive !== undefined ? (dto.isActive ? 1 : 0) : 1
    );

    const created = EmployeeService.getById(Number(result.lastInsertRowid));
    if (!created) throw new Error('Failed to retrieve newly created employee.');
    SSEService.broadcast('EMPLOYEE_UPDATED', { action: 'create', employee: created });
    return created;
  }

  /**
   * Updates an existing employee's details.
   */
  public static update(id: number, dto: UpdateEmployeeDTO): EmployeePublic {
    const current = EmployeeService.getById(id);
    if (!current) {
      throw new Error(`Employee with ID ${id} not found.`);
    }

    // If badge is being changed, ensure it's not taken by someone else
    if (dto.badgeNumber && dto.badgeNumber.trim() !== current.badgeNumber) {
      const existingBadge = EmployeeService.getRawByBadge(dto.badgeNumber);
      if (existingBadge && existingBadge.id !== id) {
        throw new Error(`Badge number "${dto.badgeNumber}" is already in use.`);
      }
    }

    let pinHashClause = '';
    const params: any[] = [
      dto.badgeNumber ? dto.badgeNumber.trim() : current.badgeNumber,
      dto.firstName ? dto.firstName.trim() : current.firstName,
      dto.lastName ? dto.lastName.trim() : current.lastName,
      dto.department ? dto.department.trim() : current.department,
      dto.role ? dto.role.trim() : current.role,
      dto.isActive !== undefined ? (dto.isActive ? 1 : 0) : (current.isActive ? 1 : 0),
    ];

    if (dto.pin && dto.pin.trim().length > 0) {
      const pinHash = bcrypt.hashSync(dto.pin.trim(), 10);
      pinHashClause = ', pin_hash = ?';
      params.push(pinHash);
    }

    params.push(new Date().toISOString());
    params.push(id);

    const query = `
      UPDATE employees
      SET badge_number = ?,
          first_name = ?,
          last_name = ?,
          department = ?,
          role = ?,
          is_active = ?
          ${pinHashClause},
          updated_at = ?
      WHERE id = ?
    `;

    db.prepare(query).run(...params);

    const updated = EmployeeService.getById(id);
    if (!updated) throw new Error('Failed to retrieve updated employee.');
    SSEService.broadcast('EMPLOYEE_UPDATED', { action: 'update', employee: updated });
    return updated;
  }

  /**
   * Deletes an employee by ID.
   */
  public static delete(id: number): boolean {
    const result = db.prepare('DELETE FROM employees WHERE id = ?').run(id);
    const success = result.changes > 0;
    if (success) {
      SSEService.broadcast('EMPLOYEE_UPDATED', { action: 'delete', employeeId: id });
    }
    return success;
  }

  /**
   * Allows an employee to change their own PIN after verifying their current PIN.
   */
  public static changePin(badgeNumber: string, currentPin: string, newPin: string): boolean {
    const employee = EmployeeService.getRawByBadge(badgeNumber);
    if (!employee) {
      throw new Error('Invalid Badge Number.');
    }

    if (!employee.isActive) {
      throw new Error('Employee account is inactive.');
    }

    const isMatch = bcrypt.compareSync(currentPin.trim(), employee.pinHash);
    if (!isMatch) {
      throw new Error('Current PIN is incorrect.');
    }

    if (newPin.trim().length < 4) {
      throw new Error('New PIN must be at least 4 digits.');
    }

    const newHash = bcrypt.hashSync(newPin.trim(), 10);
    const result = db.prepare(`
      UPDATE employees
      SET pin_hash = ?, updated_at = ?
      WHERE id = ?
    `).run(newHash, new Date().toISOString(), employee.id);

    const success = result.changes > 0;
    if (success) {
      SSEService.broadcast('EMPLOYEE_UPDATED', { action: 'changePin', badgeNumber });
    }
    return success;
  }

  /**
   * Admin-level PIN reset without requiring the old PIN.
   */
  public static adminResetPin(employeeId: number, newPin: string): boolean {
    if (newPin.trim().length < 4) {
      throw new Error('New PIN must be at least 4 digits.');
    }

    const newHash = bcrypt.hashSync(newPin.trim(), 10);
    const result = db.prepare(`
      UPDATE employees
      SET pin_hash = ?, updated_at = ?
      WHERE id = ?
    `).run(newHash, new Date().toISOString(), employeeId);

    const success = result.changes > 0;
    if (success) {
      SSEService.broadcast('EMPLOYEE_UPDATED', { action: 'adminResetPin', employeeId });
    }
    return success;
  }

  /**
   * Verifies employee credentials (Badge + PIN) with multi-language error messages.
   */
  public static verifyCredentials(badgeNumber: string, pin: string, lang: 'en' | 'es' | 'fr' = 'en'): Employee {
    const employee = EmployeeService.getRawByBadge(badgeNumber);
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

    const isMatch = bcrypt.compareSync(pin.trim(), employee.pinHash);
    if (!isMatch) {
      if (lang === 'es') throw new Error('Número de PIN incorrecto.');
      if (lang === 'fr') throw new Error('Code PIN incorrect.');
      throw new Error('Invalid PIN Number.');
    }

    return employee;
  }
}
