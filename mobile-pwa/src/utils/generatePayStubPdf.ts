import { jsPDF } from 'jspdf';
import { EmployeePublic } from '../types';
import { ComputedPayBreakdown, formatCurrency } from './payStubCalculations';

interface GeneratePayStubPdfParams {
  employee: EmployeePublic;
  clientCompany: string;
  current: ComputedPayBreakdown;
  ytd: ComputedPayBreakdown;
}

const PAYER_COMPANY = {
  name: 'SURESTAFF, LLC.',
  addressLine1: '1750 W GOLF RD, SUITE 100',
  addressLine2: 'MOUNT PROSPECT, IL 60056',
  phone: '(847) 759-7200',
  fein: '36-3801870',
};

/**
 * Generates and downloads an official informational Pay Stub PDF modeled after
 * standard US payroll earnings statements, displaying the employee's name on the left
 * and SURESTAFF, LLC. as the paying employer on the right.
 */
export function generatePayStubPdf({
  employee,
  clientCompany,
  current,
  ytd,
}: GeneratePayStubPdfParams): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 36;
  const contentWidth = pageWidth - marginX * 2;
  let y = 32;

  // 1. Top Black Disclaimer Banner
  doc.setFillColor(0, 0, 0);
  doc.rect(marginX, y, contentWidth, 20, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(
    'THIS IS NOT A CHECK. THIS DOCUMENT IS TO BE USED FOR INFORMATIONAL PURPOSES ONLY.',
    pageWidth / 2,
    y + 13.5,
    { align: 'center' }
  );

  y += 42;
  doc.setTextColor(0, 0, 0);

  // 2. Left Column: Employee Details
  const fullName = `${employee.firstName} ${employee.lastName}`.trim().toUpperCase();
  const leftX = marginX;
  const rightColX = pageWidth / 2 + 12;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(fullName, leftX, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`EMPLOYEE ID: ${employee.badgeNumber}`, leftX, y + 18);
  doc.text(`CLIENT COMPANY: ${clientCompany.toUpperCase()}`, leftX, y + 34);
  doc.text(`ROLE: ${(employee.role || 'Production Worker').toUpperCase()}`, leftX, y + 50);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('FITWH    S', leftX, y + 78);
  doc.text('IL           S', leftX, y + 91);
  doc.text('FITWH - Exemptions: 0;  IL - Exemptions: 0', leftX, y + 105);

  // 3. Right Column: Payer Company (SURESTAFF, LLC.) & Period Metadata
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(PAYER_COMPANY.name, rightColX, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(PAYER_COMPANY.addressLine1, rightColX, y + 14);
  doc.text(PAYER_COMPANY.addressLine2, rightColX, y + 27);
  doc.text(PAYER_COMPANY.phone, rightColX, y + 40);
  doc.text(`FEIN: ${PAYER_COMPANY.fein}`, rightColX, y + 60);

  const metaValX = rightColX + 88;
  doc.text('Pay Period', rightColX, y + 80);
  doc.text(current.periodFormatted, metaValX, y + 80);

  doc.text('Pay Date', rightColX, y + 94);
  doc.text(current.payDateShort, metaValX, y + 94);

  doc.text('DD RECEIPT:', rightColX, y + 108);
  doc.text(current.receiptNumber, metaValX, y + 108);

  // 4. Earnings Table
  y += 136;
  const colRate = marginX + 210;
  const colHours = marginX + 320;
  const colCurrent = marginX + 465;
  const colYtdHours = marginX + 590;
  const colYtd = marginX + contentWidth;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Earnings', marginX, y);
  doc.setFontSize(9);
  doc.text('RATE', colRate, y, { align: 'right' });
  doc.text('HOUR/UNIT', colHours, y, { align: 'right' });
  doc.text('CURRENT', colCurrent, y, { align: 'right' });
  doc.text('YTD HOUR/UNIT', colYtdHours, y, { align: 'right' });
  doc.text('YTD', colYtd, y, { align: 'right' });

  y += 5;
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(1.2);
  doc.line(marginX, y, marginX + contentWidth, y);

  const drawEarningsRow = (
    label: string,
    rate: string,
    hrs: string,
    curr: string,
    ytdHrs: string,
    ytdVal: string,
    bold = false
  ) => {
    y += 16;
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(9.5);
    doc.text(label, marginX, y);
    if (rate) doc.text(rate, colRate, y, { align: 'right' });
    if (hrs) doc.text(hrs, colHours, y, { align: 'right' });
    if (curr) doc.text(curr, colCurrent, y, { align: 'right' });
    if (ytdHrs) doc.text(ytdHrs, colYtdHours, y, { align: 'right' });
    if (ytdVal) doc.text(ytdVal, colYtd, y, { align: 'right' });
  };

  drawEarningsRow(
    'Hourly',
    current.hourlyRate.toFixed(4),
    current.regularHours.toFixed(2),
    current.regularPay.toFixed(2),
    ytd.regularHours.toLocaleString('en-US', { minimumFractionDigits: 2 }),
    ytd.regularPay.toLocaleString('en-US', { minimumFractionDigits: 2 })
  );
  drawEarningsRow(
    'OT',
    current.overtimeRate.toFixed(4),
    current.overtimeHours.toFixed(2),
    current.overtimePay.toFixed(2),
    ytd.overtimeHours.toLocaleString('en-US', { minimumFractionDigits: 2 }),
    ytd.overtimePay.toLocaleString('en-US', { minimumFractionDigits: 2 })
  );

  y += 7;
  doc.setLineWidth(0.9);
  doc.line(marginX, y, marginX + contentWidth, y);

  drawEarningsRow(
    'Total Gross Earnings',
    '',
    '',
    formatCurrency(current.grossPay),
    '',
    formatCurrency(ytd.grossPay),
    true
  );
  drawEarningsRow(
    'Total Hours/Unit',
    '',
    current.totalHours.toFixed(2),
    '',
    ytd.totalHours.toLocaleString('en-US', { minimumFractionDigits: 2 }),
    '',
    true
  );
  drawEarningsRow(
    'Total Hours Worked',
    '',
    current.totalHours.toFixed(2),
    '',
    ytd.totalHours.toLocaleString('en-US', { minimumFractionDigits: 2 }),
    '',
    true
  );

  // 5. Right-aligned Taxes & Net Pay Section
  y += 30;
  const taxLeftX = rightColX + 12;
  const taxCurrentX = colYtdHours - 10;
  const taxYtdX = colYtd;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Taxes', taxLeftX, y);
  doc.setFontSize(9);
  doc.text('CURRENT', taxCurrentX, y, { align: 'right' });
  doc.text('YTD', taxYtdX, y, { align: 'right' });

  y += 5;
  doc.setLineWidth(0.9);
  doc.line(taxLeftX, y, taxYtdX, y);

  const drawTaxRow = (label: string, curr: string, ytdVal: string, bold = false) => {
    y += 15;
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(9.5);
    doc.text(label, taxLeftX, y);
    doc.text(curr, taxCurrentX, y, { align: 'right' });
    doc.text(ytdVal, taxYtdX, y, { align: 'right' });
  };

  drawTaxRow('FITWH', current.taxes.fitwh.toFixed(2), ytd.taxes.fitwh.toLocaleString('en-US', { minimumFractionDigits: 2 }));
  drawTaxRow('MED', current.taxes.med.toFixed(2), ytd.taxes.med.toLocaleString('en-US', { minimumFractionDigits: 2 }));
  drawTaxRow('SOC', current.taxes.soc.toFixed(2), ytd.taxes.soc.toLocaleString('en-US', { minimumFractionDigits: 2 }));
  drawTaxRow('IL', current.taxes.il.toFixed(2), ytd.taxes.il.toLocaleString('en-US', { minimumFractionDigits: 2 }));

  y += 6;
  doc.line(taxLeftX, y, taxYtdX, y);
  drawTaxRow('Total', formatCurrency(current.taxes.total), formatCurrency(ytd.taxes.total), true);

  if (current.deductions > 0 || ytd.deductions > 0) {
    drawTaxRow('Deductions', formatCurrency(current.deductions), formatCurrency(ytd.deductions), false);
  }

  // Net Direct Deposit line
  y += 22;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('Net Direct Deposit   XXXXXX7966', taxLeftX, y);
  doc.setFont('helvetica', 'bold');
  doc.text(formatCurrency(current.netPay), taxCurrentX, y, { align: 'right' });

  // Net Pay Final Summary
  y += 20;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Net Pay', taxLeftX, y);
  doc.setFontSize(9);
  doc.text('CURRENT', taxCurrentX, y, { align: 'right' });
  doc.text('YTD', taxYtdX, y, { align: 'right' });

  y += 5;
  doc.setLineWidth(1.1);
  doc.line(taxLeftX, y, taxYtdX, y);

  y += 16;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(formatCurrency(current.netPay), taxCurrentX, y, { align: 'right' });
  doc.text(formatCurrency(ytd.netPay), taxYtdX, y, { align: 'right' });

  const safePeriod = current.payDateShort.replace(/\//g, '-');
  doc.save(`SureStaff_PayStub_${employee.badgeNumber}_${safePeriod}.pdf`);
}
