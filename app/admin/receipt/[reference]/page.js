import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { requireAdmin } from '../../../../auth';
import { query } from '../../../../lib/db';
import PrintReceiptButton from './print-button';
import ReceiptTicket from './receipt-ticket';
import './receipt-print.css';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function formatReceiptDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-UG', { timeZone: 'Africa/Kampala' });
}

export default async function AdminReceiptPage({ params }) {
  if (!(await requireAdmin())) redirect('/admin');

  const { rows } = await query(
    `SELECT reference, unit_name AS "unitName", tenant_name AS "tenantName",
            tenant_email AS "tenantEmail", tenant_phone AS "tenantPhone", network,
            months, amount, status, created_at AS "createdAt", paid_at AS "paidAt"
       FROM payments
      WHERE reference = $1
      LIMIT 1`,
    [params.reference]
  );
  const payment = rows[0];
  if (!payment || payment.status !== 'successful') notFound();

  const reference = `TXN-${String(payment.reference).slice(0, 8).toUpperCase()}`;
  const months = Array.isArray(payment.months) ? payment.months.join(', ') : String(payment.months || '—');
  const receipt = {
    txId: reference,
    tenantName: payment.tenantName,
    unitName: payment.unitName,
    months,
    phone: payment.tenantPhone,
    email: payment.tenantEmail,
    network: payment.network || 'Mobile Money',
    total: payment.amount,
    date: formatReceiptDate(payment.paidAt || payment.createdAt),
  };

  return (
    <main className="admin-receipt-page">
      <nav className="admin-receipt-toolbar" aria-label="Receipt actions">
        <Link href="/admin?view=payments">Back to payments</Link>
        <PrintReceiptButton />
      </nav>
      <ReceiptTicket receipt={receipt} />
    </main>
  );
}
