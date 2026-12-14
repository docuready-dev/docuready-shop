import logoBlackUrl from '../../assets/logo-black.webp';
import { PaymentMilestone, WorkspaceLead } from '../types';

export interface PrintableDoc6Statement {
  document_title: string;
  month: string;
  generated_at_ist: string;
  caller: {
    id: string;
    name: string;
    mobile_number: string;
    payout_cycle: string;
    payout_destination_masked: string;
    daily_quota: number;
  };
  attendance_metrics: {
    working_days_in_month: number;
    working_days_elapsed: number;
    days_logged: number;
    full_present_days: number;
    attendance_pct: number;
    total_dials: number;
    total_reveals: number;
    avg_daily_dials: number;
    daily_dial_target: number;
    verified_handoffs: number;
  };
  compensation: {
    base_salary_slab: number;
    base_tier_label: string;
    total_cleared_revenue: number;
    total_earned_commission: number;
    prior_settled_commission_deducted: number;
    unpaid_commission_due: number;
    net_total_payable: number;
    is_fifth_of_month?: boolean;
  };
  milestones: (PaymentMilestone & {
    reference_code: string;
    business_name: string;
    deal_value: number;
  })[];
}

export type Doc6StatementType =
  | 'WEEKLY'
  | 'MONTHLY'
  | 'SALARY_ONLY'
  | 'SALARY_PLUS_COMMISSION';

export interface Doc6PrintOptions {
  statementType?: Doc6StatementType;
  selectedMilestoneIds?: string[];
}

function esc(str: unknown): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtInr(amount: number): string {
  const n = Math.round(Number(amount) || 0);
  const sign = n < 0 ? '-' : '';
  return `${sign}₹${Math.abs(n).toLocaleString('en-IN')}`;
}

export function printDoc6Statement(
  statement: PrintableDoc6Statement,
  allLeads: WorkspaceLead[] = [],
  options: Doc6PrintOptions = {}
): void {
  const resolvedLogoUrl = new URL(logoBlackUrl, window.location.origin).href;
  const stmtCode = `PAY-${statement.month}-${statement.caller.id.slice(-4).toUpperCase()}`;

  const defaultType: Doc6StatementType = statement.compensation.is_fifth_of_month
    ? 'SALARY_PLUS_COMMISSION'
    : statement.caller.payout_cycle === 'WEEKLY'
    ? 'WEEKLY'
    : 'MONTHLY';
  const stmtType: Doc6StatementType = options.statementType || defaultType;

  const includeBaseSalary = stmtType === 'SALARY_ONLY' || stmtType === 'SALARY_PLUS_COMMISSION';
  const includeCommission = stmtType !== 'SALARY_ONLY';

  const selectedSet = options.selectedMilestoneIds ? new Set(options.selectedMilestoneIds) : null;
  const activeMilestones = includeCommission
    ? statement.milestones.filter((m) =>
        selectedSet ? selectedSet.has(m.id) : m.payout_status === 'UNPAID'
      )
    : [];

  const includedCommissionTotal = activeMilestones.reduce(
    (s, m) => s + Number(m.commission_amount || 0),
    0
  );
  const includedClearedRevenue = activeMilestones.reduce(
    (s, m) => s + Number(m.amount_cleared || 0),
    0
  );
  const includedSalaryAmount = includeBaseSalary ? statement.compensation.base_salary_slab : 0;
  const computedNetPayable = Math.max(0, includedSalaryAmount + includedCommissionTotal);

  const stmtHeadingMap: Record<Doc6StatementType, string> = {
    WEEKLY: 'WEEKLY COMMISSION STATEMENT',
    MONTHLY: 'MONTHLY COMMISSION STATEMENT',
    SALARY_ONLY: 'MONTHLY SALARY STATEMENT',
    SALARY_PLUS_COMMISSION: 'SALARY & COMMISSION STATEMENT',
  };
  const stmtHeading = stmtHeadingMap[stmtType];

  const pendingLeads = allLeads.filter(
    (l) =>
      l.assigned_to === statement.caller.id &&
      (l.deal_value || 0) >= 3000 &&
      (l.collected_amount || 0) < (l.deal_value || 0)
  );

  const ledgerRowsHtml = !includeCommission
    ? `<tr><td colspan="8" style="text-align:center; color:#6B7280; padding:12px;">Salary-only statement (${esc(statement.month)}). Pending commissions remain in your unpaid pool.</td></tr>`
    : activeMilestones.length === 0
    ? `<tr><td colspan="8" style="text-align:center; color:#6B7280; padding:12px;">No commissions selected from the unpaid pool for this statement.</td></tr>`
    : activeMilestones
        .map(
          (m) => `
          <tr>
            <td><strong>${esc(m.reference_code)}</strong></td>
            <td>${esc(m.business_name)}</td>
            <td class="num">${fmtInr(m.deal_value)}</td>
            <td class="mono">${esc(m.stage)}</td>
            <td class="num">${fmtInr(m.amount_cleared)}</td>
            <td class="mono">${esc(m.utr_ref || '-')}</td>
            <td>${esc(m.payout_status)}</td>
            <td class="num">${fmtInr(m.commission_amount)}</td>
          </tr>`
        )
        .join('');

  const pipelineRowsHtml =
    pendingLeads.length === 0
      ? ''
      : `
    <table>
      <thead>
        <tr>
          <th>Pending Ref</th>
          <th>Client / Business</th>
          <th class="num">Deal Value</th>
          <th class="num">Already Paid</th>
          <th class="num">Balance Due</th>
          <th class="num">Expected 20%</th>
        </tr>
      </thead>
      <tbody>
        ${pendingLeads
          .map((l) => {
            const deal = Number(l.deal_value || 0);
            const paid = Number(l.collected_amount || 0);
            const bal = Math.max(0, deal - paid);
            const exp = Math.round(bal * 0.2);
            return `
            <tr>
              <td><strong>${esc(l.reference_code)}</strong></td>
              <td>${esc(l.business_name)}</td>
              <td class="num">${fmtInr(deal)}</td>
              <td class="num">${fmtInr(paid)}</td>
              <td class="num">${fmtInr(bal)}</td>
              <td class="num">${fmtInr(exp)}</td>
            </tr>`;
          })
          .join('')}
      </tbody>
    </table>`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>&nbsp;</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Roboto+Mono:wght@500;700&display=swap" rel="stylesheet" />
  <style>
    @page { size: A4; margin: 0; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Inter', Arial, sans-serif;
      color: #111827;
      background: #FFFFFF;
      margin: 0;
      padding: 14mm;
      font-size: 9.8pt;
      line-height: 1.45;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .frame {
      border: 1.5pt solid #111827;
      padding: 18px 20px;
    }
    .top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1.5pt solid #111827;
      padding-bottom: 12px;
      margin-bottom: 14px;
    }
    .top img {
      height: 40px;
      width: auto;
      display: block;
    }
    .mono {
      font-family: 'Roboto Mono', monospace;
    }
    .grid2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin-bottom: 14px;
    }
    .box {
      border: 1px solid #9CA3AF;
      padding: 9px 11px;
    }
    .box h3 {
      font-size: 8.5pt;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      margin: 0 0 6px 0;
      border-bottom: 1px solid #D1D5DB;
      padding-bottom: 3px;
      color: #111827;
    }
    .kv {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      margin: 3.5px 0;
      font-size: 9.2pt;
    }
    .kv span:first-child {
      color: #4B5563;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 12px;
      font-size: 8.8pt;
    }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; }
    th {
      border: 1px solid #111827;
      background: #F3F4F6;
      padding: 5.5px 7px;
      text-align: left;
      font-size: 8.2pt;
      font-weight: 700;
      color: #111827;
    }
    td {
      border: 1px solid #D1D5DB;
      padding: 5.5px 7px;
      color: #1F2937;
    }
    .num {
      text-align: right;
      font-family: 'Roboto Mono', monospace;
      font-weight: 700;
      white-space: nowrap;
      color: #111827;
    }
    .net {
      border: 1.5pt solid #111827;
      background: #F9FAFB;
      padding: 10px 13px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 16px;
      page-break-inside: avoid;
    }
    .sig {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      font-size: 8.5pt;
      color: #4B5563;
      padding-top: 6px;
      page-break-inside: avoid;
    }
    .sig-line {
      border-bottom: 1px solid #111827;
      width: 175px;
      height: 24px;
      margin-left: auto;
    }
    .conf-note {
      margin-top: 10px;
      padding-top: 7px;
      border-top: 1px solid #E5E7EB;
      font-size: 7.5pt;
      color: #6B7280;
      display: flex;
      justify-content: space-between;
    }
  </style>
</head>
<body>
  <div class="frame">
    <div class="top">
      <img src="${esc(resolvedLogoUrl)}" alt="DocuReady Dev" />
      <div style="text-align:right;">
        <div style="font-size:12.5pt; font-weight:700; letter-spacing:0.02em;">${esc(stmtHeading)}</div>
        <div class="mono" style="font-size:8.6pt; color:#374151; margin-top:2px;">${esc(stmtCode)} &bull; Period: ${esc(statement.month)} &bull; ${esc(statement.generated_at_ist)}</div>
      </div>
    </div>

    <div class="grid2">
      <div class="box">
        <h3>Executive &amp; Attendance</h3>
        <div class="kv"><span>Executive:</span><strong>${esc(statement.caller.name)}</strong></div>
        <div class="kv"><span>Workspace ID:</span><span class="mono">+91 ${esc(statement.caller.mobile_number)}</span></div>
        <div class="kv"><span>Payout Cycle:</span><strong>${esc(statement.caller.payout_cycle)}</strong></div>
        <div class="kv"><span>Attendance:</span><strong>${statement.attendance_metrics.days_logged}/${statement.attendance_metrics.working_days_elapsed} days (${statement.attendance_metrics.attendance_pct}%)</strong></div>
        <div class="kv"><span>Dials &amp; Handoffs:</span><strong>${statement.attendance_metrics.avg_daily_dials}/day &bull; ${statement.attendance_metrics.verified_handoffs} Verified</strong></div>
      </div>

      <div class="box">
        <h3>Earnings &amp; Adjustments</h3>
        <div class="kv"><span>A. Qualified Base Pay (${esc(statement.compensation.base_tier_label)}):</span><span class="mono">${fmtInr(statement.compensation.base_salary_slab)} ${includeBaseSalary ? '(Included)' : '(Paid 5th Next Mo)'}</span></div>
        <div class="kv"><span>B. Selected Commission (20%):</span><span class="mono">${fmtInr(includedCommissionTotal)}</span></div>
        <div class="kv"><span>C. Prior Weekly Settled:</span><span class="mono">${fmtInr(statement.compensation.prior_settled_commission_deducted)}</span></div>
        <div class="kv"><span>D. Remaining Unpaid Pool:</span><span class="mono">${fmtInr(Math.max(0, statement.compensation.unpaid_commission_due - includedCommissionTotal))}</span></div>
        <div class="kv"><span>Destination Ref:</span><span class="mono">${esc(statement.caller.payout_destination_masked || 'On File')}</span></div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Ref</th>
          <th>Client / Business</th>
          <th class="num">Deal Value</th>
          <th>Stage</th>
          <th class="num">Cleared</th>
          <th>UTR Ref</th>
          <th>Status</th>
          <th class="num">20% Cut</th>
        </tr>
      </thead>
      <tbody>
        ${ledgerRowsHtml}
      </tbody>
    </table>

    ${pipelineRowsHtml}

    <div class="net">
      <div>
        <strong style="font-size:10pt;">NET PAYOUT TRANSFERRED (${esc(statement.caller.payout_destination_masked || statement.caller.payout_cycle)})</strong>
        <div style="font-size:8pt; color:#4B5563; margin-top:2px;">Cleared Cash Included: ${fmtInr(includedClearedRevenue)} &bull; ${includeBaseSalary ? 'Includes Base Salary' : `Base Salary (${fmtInr(statement.compensation.base_salary_slab)}) payable on 5th of next month`}</div>
      </div>
      <div class="mono" style="font-size:16pt; font-weight:700;">${fmtInr(computedNetPayable)}</div>
    </div>

    <div class="sig">
      <div>
        <strong style="color:#111827;">ATTESTED BY DOCUREADY DEV</strong><br/>
        +91 90048 04043 &bull; desk@docuready.space &bull; docuready.space
      </div>
      <div style="text-align:right;">
        <div class="sig-line"></div>
        <div style="margin-top:3px;"><strong style="color:#111827;">Ashley Ajoy Ghose</strong> &bull; Founder, DocuReady Dev</div>
      </div>
    </div>

    <div class="conf-note">
      <span>Confidential: Reserved exclusively for DocuReady Dev internal payout records.</span>
    </div>
  </div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    iframe.remove();
    window.print();
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  let printed = false;
  const triggerPrint = () => {
    if (printed) return;
    printed = true;
    const win = iframe.contentWindow;
    if (win) {
      win.focus();
      win.print();
    }
    setTimeout(() => {
      iframe.remove();
    }, 60000);
  };

  iframe.onload = () => {
    const fontsReady = iframe.contentDocument?.fonts?.ready;
    if (fontsReady) {
      Promise.race([fontsReady, new Promise((r) => setTimeout(r, 700))]).then(() => {
        setTimeout(triggerPrint, 120);
      });
    } else {
      setTimeout(triggerPrint, 350);
    }
  };

  setTimeout(triggerPrint, 1200);
}
